import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { trip, type Day } from '../lib/data';
import { api, useApp, type ChatMsg } from '../lib/store';
import { Icon } from './Icon';
import { Md } from './rich';
import { DayNotes, FeedbackDialog, Portal, useDay } from './widgets';

const SUGGESTIONS = trip.chat?.suggestions || [
  'We have 2 hours free, what is nearby?',
  'Best local food near the hotel?',
  'How do we get from the airport to the hotel?',
  'What should we pack for the weather?',
];

type Status = 'thinking' | 'searching' | 'writing';
const STATUS: Record<Status, { word: string; icon: string }> = {
  thinking: { word: 'Thinking…', icon: 'spark' },
  searching: { word: 'Searching Google…', icon: 'compass' },
  writing: { word: 'Writing the answer…', icon: 'note' },
};

function useChat(day?: string) {
  const { me, updateMe, user, date } = useApp();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>('thinking');
  const [live, setLive] = useState<{ q: string; text: string } | null>(null);
  const [err, setErr] = useState<{ msg: string; text: string } | null>(null);
  const scopeKey = day || 'general';
  const clearedAt = me.chatCleared?.[scopeKey] || 0;

  const ask = async (text: string) => {
    text = text.trim(); if (!text || busy) return;
    setBusy(true); setErr(null); setStatus('thinking'); setLive({ q: text, text: '' });
    try {
      const r = await api('/chat', user, { method: 'POST', body: JSON.stringify({ message: text, date: day || date, scope: day ? 'day' : 'general', stream: true }), signal: AbortSignal.timeout(90000) });
      if (!r.ok || !r.body) { const j = await r.json().catch(() => ({})); throw new Error(j.error || 'unavailable'); }
      const reader = r.body.getReader(); const dec = new TextDecoder(); let buf = ''; let got = '';
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i); buf = buf.slice(i + 1); if (!line.trim()) continue;
          const ev = JSON.parse(line);
          if (ev.type === 'status') setStatus(ev.status);
          else if (ev.type === 'text') { got += ev.text; setLive({ q: text, text: got }); }
          else if (ev.type === 'done') updateMe((p) => ({ ...p, chat: [...p.chat, ...ev.messages] }));
          else if (ev.type === 'error') throw new Error(ev.error);
        }
      }
    } catch (e: any) {
      const m = String(e?.message || '');
      setErr({
        text,
        msg: /credit/i.test(m) ? 'The assistant is offline for now (no AI credit left).'
          : /limit/i.test(m) ? m
          : /fetch|network|timeout|abort/i.test(m) || e?.name === 'TypeError' || e?.name === 'TimeoutError' ? "Couldn't reach the assistant. Check your connection and try again."
          : 'The assistant could not answer just now. Try again in a moment.',
      });
    } finally { setBusy(false); setLive(null); }
  };
  const clear = () => updateMe((p) => ({ ...p, chatCleared: { ...(p.chatCleared || {}), [scopeKey]: Date.now() } }));
  const chat = me.chat.filter((m) => (day ? m.day === day : !m.day) && m.at > clearedAt);
  return { chat, busy, status, live, err, ask, clear, retry: () => err && ask(err.text) };
}
type Chat = ReturnType<typeof useChat>;

function pairs(chat: ChatMsg[]) {
  const out: { q: ChatMsg; a?: ChatMsg }[] = [];
  chat.forEach((m) => { if (m.role === 'user') out.push({ q: m }); else if (out.length && !out[out.length - 1].a) out[out.length - 1].a = m; });
  return out;
}
function ErrorLine({ c }: { c: Chat }) {
  if (!c.err) return null;
  return <div className="ai-err"><span>{c.err.msg}</span><button onClick={c.retry}><Icon name="undo" size={14} /> Try again</button></div>;
}
function LiveAnswer({ c }: { c: Chat }) {
  const s = STATUS[c.status];
  return (
    <div className="ai-live">
      <AnimatePresence mode="wait">
        <motion.span key={c.status} className="ai-status" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}>
          <Icon name={s.icon} size={14} /> {s.word}
        </motion.span>
      </AnimatePresence>
      {c.live?.text && <Md text={c.live.text} />}
    </div>
  );
}

function Input({ c, placeholder = 'Ask about today, a place, a ticket…', value, setValue }: { c: Chat; placeholder?: string; value?: string; setValue?: (v: string) => void }) {
  const [own, setOwn] = useState('');
  const q = value ?? own, setQ = setValue ?? setOwn;
  return (
    <form className="ai-input" onSubmit={(e) => { e.preventDefault(); c.ask(q); setQ(''); }}>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label="Ask the assistant" />
      <button type="submit" disabled={!q.trim() || c.busy} aria-label="Send"><Icon name="send" /></button>
    </form>
  );
}

type Panel = 'chat' | 'notes' | null;
function usePanel(): [Panel, (p: Panel) => void] {
  const [p, setP] = useState<Panel>(null);
  useEffect(() => { const on = (e: Event) => setP((e as CustomEvent<Panel>).detail); window.addEventListener('tp-panel', on); return () => window.removeEventListener('tp-panel', on); }, []);
  return [p, (next) => window.dispatchEvent(new CustomEvent<Panel>('tp-panel', { detail: next }))];
}

function NotesWindow() {
  const [panel, setPanel] = usePanel();
  const { me } = useApp();
  const has = me.notes.some((x) => x.date === null && x.text.trim());
  return (
    <>
      {panel === null && <motion.button className="notes-fab" onClick={() => setPanel('notes')} aria-label="Trip notes" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}><Icon name="note" size={17} /> Notes{has && <span className="notes-dot" aria-label="has notes" />}</motion.button>}
      <AnimatePresence>
        {panel === 'notes' && (
          <motion.div key="notes" className="ai-window notes-window card" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} transition={{ duration: 0.25 }}>
            <div className="ai-head">
              <span className="ai-avatar notes-av"><Icon name="note" size={16} /></span>
              <span className="ai-title">Trip notes<small>For the whole trip. Each day also has its own notes.</small></span>
              <button className="ai-close" onClick={() => setPanel(null)} aria-label="Close"><Icon name="chevD" /></button>
            </div>
            <div className="ai-log notes-body"><DayNotes date={null} title={null} placeholder="Write anything: gifts to buy, places to try, reminders" /></div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function ChatWindow({ fb }: { fb: () => void }) {
  const c = useChat();
  const [panel, setPanel] = usePanel();
  const open = panel === 'chat';
  const setOpen = (o: boolean) => setPanel(o ? 'chat' : null);
  const [big, setBig] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { const on = (e: KeyboardEvent) => e.key === 'Escape' && setBig(false); window.addEventListener('keydown', on); return () => window.removeEventListener('keydown', on); }, []);
  useEffect(() => { if (open) end.current?.scrollIntoView({ block: 'end' }); }, [c.chat.length, c.busy, c.live?.text, open]);
  return (
    <>
      {panel === null && <motion.button className="ai-fab" onClick={() => setOpen(true)} aria-label="Ask the assistant" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}><Icon name="spark" size={19} /> Ask</motion.button>}
      <AnimatePresence>
        {open && big && <motion.div key="scrim" className="ai-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setBig(false)} />}
        {open && (
          <motion.div key="win" className={'ai-window card' + (big ? ' max' : '')} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} transition={{ duration: 0.25 }}>
            <div className="ai-head">
              <span className="ai-avatar"><Icon name="spark" size={16} /></span>
              <span className="ai-title">Trip assistant<small>Remembers your chats; knows the plan and your flights</small></span>
              {c.chat.length > 0 && <button className="ai-clear" onClick={c.clear} title="Clear the chat (the assistant still remembers it)">Clear</button>}
              <button className="ai-close" onClick={() => setBig((b) => !b)} aria-label={big ? 'Smaller window' : 'Full screen'} title={big ? 'Smaller window' : 'Full screen'}><Icon name={big ? 'shrink' : 'expand'} /></button>
              <button className="ai-close" onClick={() => { setOpen(false); setBig(false); }} aria-label="Close"><Icon name="chevD" /></button>
            </div>
            <div className="ai-log">
              {!c.chat.length && !c.busy && <div className="ai-empty"><p>Ask about places nearby, transport, food, or day trips.</p><div className="ai-sugs">{SUGGESTIONS.map((s) => <button key={s} onClick={() => c.ask(s)}>{s}</button>)}</div></div>}
              {c.chat.map((m) => <motion.div key={m.id} className={'msg ' + m.role} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>{m.role === 'ai' ? <Md text={m.text} /> : m.text}</motion.div>)}
              {c.live && <><div className="msg user">{c.live.q}</div><div className="msg ai"><LiveAnswer c={c} /></div></>}
              <ErrorLine c={c} />
              <div ref={end} />
            </div>
            <Input c={c} />
            <button className="ai-fb" onClick={() => { setOpen(false); fb(); }}><Icon name="message" size={14} /> Something wrong on the site? Send feedback</button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export function AiDock() {
  const [fb, setFb] = useState(false);
  return <Portal><NotesWindow /><ChatWindow fb={() => setFb(true)} /><FeedbackDialog open={fb} onClose={() => setFb(false)} /></Portal>;
}

function examples(d: Day): string[] {
  const custom = trip.chat?.dayExamples;
  const pick = trip.weekend?.options.find((o) => o.id === trip.weekend?.pick)?.name;
  if (d.weekend) return custom?.weekend || [pick ? `What should we not miss in ${pick}?` : 'What should we not miss on this trip?', 'Where can we eat well without spending a fortune?'];
  if (d.map === 'arrival') return custom?.arrival || ['What should I do first after landing?', 'Where can I get dinner near the hotel tonight?'];
  if (d.map === 'departure') return custom?.departure || ['How early should I leave for the airport?', 'What can I pick up as a last-minute gift?'];
  return custom?.default || ['Where should I go for a walk this evening?', 'What is the best place to stop for coffee or dinner?'];
}

export function DayAsk() {
  const m = useDay();
  const c = useChat(m.day.date);
  const [q, setQ] = useState('');
  const ex = examples(m.day);
  const list = pairs(c.chat).reverse();
  return (
    <section className="ai-inline card">
      <div className="ai-inline-head">
        <span className="ai-avatar"><Icon name="spark" size={16} /></span>
        <div><b>Ask about this day</b><small>Answers know where you'll be and what's on {m.day.weekend ? 'over the weekend' : 'that day'}</small></div>
        {list.length > 0 && <button className="ai-clear" onClick={c.clear} title="Clear (the assistant still remembers it)">Clear</button>}
      </div>
      <Input c={c} value={q} setValue={setQ} placeholder={`e.g. ${ex[0]}`} />
      {!list.length && !c.busy && <div className="ai-sugs examples"><span className="muted small">Try:</span>{ex.map((s) => <button key={s} onClick={() => setQ(s)}>{s}</button>)}</div>}
      {c.live && <div className="qa"><div className="qa-q">{c.live.q}</div><LiveAnswer c={c} /></div>}
      <ErrorLine c={c} />
      {list.filter((p) => p.a).slice(0, 4).map(({ q: qq, a }) => <article key={qq.id} className="qa"><div className="qa-q">{qq.text}</div><Md text={a!.text} /></article>)}
    </section>
  );
}
