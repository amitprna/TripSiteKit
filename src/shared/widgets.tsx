import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  AIRPORT_TZ, artUrl, hasArt, hm, localHour, placeById, routeFor, trip,
  type Day, type Route,
} from '../lib/data';
import { BOARDS, catchable, clock, minsUntil, sunset, useDepartures, useNow, useWeather, weatherKind, weatherWord, type Board } from '../lib/live';
import { api, uid, useApp, type Personal } from '../lib/store';
import { Icon } from './Icon';
import { legLabel } from './maps';
import { Md, Rich } from './rich';

export function useDay(date?: string) {
  const { date: cur, base } = useApp();
  const dt = date || cur;
  return useMemo(() => {
    const day = trip.days.find((d) => d.date === dt) || trip.days[0];
    const route = routeFor(day, base);
    const board = day.map === 'commute' ? BOARDS.toOffice : day.map === 'arrival' ? BOARDS.fromAirport : day.map === 'departure' ? BOARDS.toAirport : null;
    return {
      day, base, route,
      evening: placeById(trip, day.evening),
      flights: base.flights.filter((f) => f.date === day.date),
      layover: base.layovers.find((l) => l.date === day.date) || null,
      board: board || null,
    };
  }, [dt, base]);
}

export function dayArt(d: Day, _baseId?: string) {
  if (d.art && hasArt(d.art)) return d.art;
  if (d.kind === 'office' && hasArt('office')) return 'office';
  if (d.weekend) {
    const a = trip.weekend?.options.find((o) => o.id === trip.weekend?.pick)?.art;
    if (hasArt(a)) return a!;
  }
  if (d.kind === 'travel' && hasArt('airport')) return 'airport';
  return trip.trip.heroArt || 'hero';
}

export function TimeTag({ t, className = '' }: { t: string; date?: string; tz?: string; className?: string }) {
  return <span className={'time-tag ' + className}>{t}</span>;
}
export function TzNote() {
  return <span className="tz-note"><Icon name="clock" size={13} /> {trip.trip.city} time</span>;
}

export function useNextTrain(b: Board | null) {
  const s = useDepartures(b);
  const now = useNow(15000).getTime();
  if (!b) return null;
  return { ...s, next: catchable(s.list, b.walk, now), now, board: b };
}

export function NextTrains({ board, compact = false }: { board: Board; compact?: boolean }) {
  const n = useNextTrain(board)!;
  const reach = n.now + (board.walk + 1) * 60000;
  const rest = n.list.filter((d) => d !== n.next);
  const leaveBy = n.next ? n.next.time - board.walk * 60000 - 2 * 60000 : null;
  return (
    <div className={'next-trains' + (compact ? ' compact' : '')}>
      <div className="nt-head">
        <span className="nt-station"><span className={'line-badge ' + board.line.toLowerCase()}>{board.line}</span> from <b>{board.station}</b></span>
        <span className={'live-badge' + (n.live ? ' on' : '')}><i />{n.live ? 'Live' : 'Timetable'}</span>
      </div>
      {n.next && (
        <div className="nt-hero">
          <span className="nt-mins">{minsUntil(n.next.time, n.now)}<small>min</small></span>
          <span className="nt-meta">
            <span>{clock(n.next.time)}{n.next.destination ? ` to ${n.next.destination}` : ''}{n.next.delay > 0 && <em className="late"> +{n.next.delay}</em>}</span>
            {leaveBy && <span className="nt-leave">{board.leaveWord || `Leave ${board.walkFrom}`} by {clock(leaveBy)}</span>}
          </span>
        </div>
      )}
      {!compact && (
        <ul className="nt-list">
          {rest.slice(0, 3).map((d) => (
            <li key={d.key} className={d.cancelled ? 'cancelled' : ''}>
              <span className="nt-time">{clock(d.time)}{d.delay > 0 && <em className="late"> +{d.delay}</em>}</span>
              <span className="nt-dest">{d.destination}</span>
              <span className="nt-in">{d.cancelled ? 'cancelled' : d.time < reach ? 'too soon' : `${minsUntil(d.time, n.now)} min`}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function boardsFor(day: Day) {
  if (day.map === 'commute') return [BOARDS.toOffice, BOARDS.toHotel].filter(Boolean);
  if (day.map === 'arrival') return [BOARDS.fromAirport].filter(Boolean);
  if (day.map === 'departure') return [BOARDS.toAirport].filter(Boolean);
  return [];
}
export function TrainSwitch({ day, compact }: { day: Day; compact?: boolean }) {
  const boards = boardsFor(day);
  const [i, setI] = useState(() => (boards.length > 1 && localHour() >= 13 ? 1 : 0));
  if (!boards.length) return null;
  return (
    <div className="train-switch">
      {boards.length > 1 && <div className="seg" role="tablist">{boards.map((b, k) => <button key={b.id} role="tab" aria-selected={i === k} className={i === k ? 'on' : ''} onClick={() => setI(k)}>{k === 0 ? 'Outbound' : 'Back'}</button>)}</div>}
      <NextTrains board={boards[Math.min(i, boards.length - 1)]} compact={compact} />
    </div>
  );
}

export function useLiveForMap(board: Board | null) {
  const n = useNextTrain(board);
  if (!board?.approach || !n?.next) return null;
  return { approach: board.approach, arrival: n.next.time, label: `here ${clock(n.next.time)}${n.next.delay > 0 ? ` (+${n.next.delay})` : ''}` };
}

export function LegButtons({ route, focus, setFocus, evening }: { route: Route; focus: number | 'eve' | null; setFocus: (f: number | 'eve' | null) => void; evening?: boolean }) {
  return (
    <div className="leg-buttons" role="tablist" aria-label="Focus the map">
      <button className={focus === null ? 'on' : ''} onClick={() => setFocus(null)}><Icon name="map" size={15} /> Whole route</button>
      {route.legs.map((l, i) => (
        <button key={i} className={(focus === i ? 'on' : '') + (l.mode === 'walk' ? 'walk' : 'ride ' + (l.line || '').toLowerCase())} onClick={() => setFocus(i)}>
          <Icon name={l.mode === 'walk' ? 'walk' : l.mode === 'car' ? 'car' : l.mode === 'bus' ? 'bus' : 'train'} size={15} /> {legLabel(l)}
        </button>
      ))}
      {evening && <button className={'eve' + (focus === 'eve' ? ' on' : '')} onClick={() => setFocus('eve')}><Icon name="moon" size={15} /> Evening idea</button>}
    </div>
  );
}

export function MapFacts({ day, route }: { day: Day; route: Route }) {
  const ride = route.legs.find((l) => l.mode !== 'walk');
  const meta = route.facts || trip.trip.mapFacts?.[day.map];
  const facts: [string, ReactNode][] = [];
  if (ride) {
    facts.push([ride.mode === 'car' ? 'car' : ride.mode === 'bus' ? 'bus' : 'train', <><span className={'line-badge ' + (ride.line || '').toLowerCase()}>{ride.line || ride.mode}</span>{ride.towards ? ` towards ${ride.towards}` : ''}</>]);
    if (meta?.frequency || ride.stops.length > 0) {
      facts.push(['clock', <>{meta?.frequency || `${ride.minutes} min`}{ride.stops.length > 0 ? ` · ${ride.stops.length + 1} stops` : ''}</>]);
    }
    if (ride.from.platform) facts.push(['pin', <>Platform {ride.from.platform} at {ride.from.name}</>]);
    if (meta?.zoneNote) facts.push(['ticket', <>{meta.zoneNote}</>]);
  }
  facts.push(['sunset', <>Sunset {sunset(day.date)}</>]);
  return <div className="map-facts">{facts.map(([ic, t], i) => <span key={i} className="fact"><Icon name={ic} size={14} /> {t}</span>)}</div>;
}

export function WeatherChip({ date }: { date: string }) {
  const w = useWeather(date); const k = weatherKind(w.code);
  return <span className="weather-chip" title={w.typical ? 'Typical for this time of year' : 'Forecast'}><Icon name={k} size={16} /> {w.max}° / {w.min}° <span className="muted">{w.typical ? 'typical' : weatherWord[k]}</span></span>;
}

export function routeSteps(r: Route, date: string) {
  return r.legs.map((l, i) => ({
    leg: i, time: l.from.time || '', date,
    label: l.mode === 'walk' ? `Walk to ${l.to.name}` : `${l.line || l.mode} to ${l.to.name}`,
    detail: l.mode === 'walk' ? `${l.minutes} min${l.meters ? ` · ${(l.meters / 1000).toFixed(1)} km` : ''}` : `${l.stops.length ? `${l.stops.length + 1} stops · ` : ''}${l.minutes} min${l.towards ? ` · towards ${l.towards}` : ''}${l.from.platform ? ` · platform ${l.from.platform}` : ''}`,
    mode: l.mode === 'walk' ? 'walk' : l.mode === 'car' ? 'car' : 'train', line: l.line,
  }));
}

export function dayTimeline(m: ReturnType<typeof useDay>) {
  const items: any[] = [];
  const { day, route, flights, layover } = m;
  if (day.map === 'departure' && route) items.push(...routeSteps(route, day.date));
  flights.forEach((f, i) => {
    items.push({ time: f.dep, tz: AIRPORT_TZ[f.from], date: f.date, label: `${f.no} ${f.fromCity} → ${f.toCity}`, detail: `${hm(f.mins)} · lands ${f.arr}${f.arrNextDay ? ' next day' : ''} local`, mode: 'flight' });
    if (layover && i === 0 && flights.length > 1) items.push({ time: layover.from, date: f.date, tz: AIRPORT_TZ[f.to], label: `${layover.length} layover in ${layover.city}`, detail: layover.flow[2] || layover.flow[0], mode: 'layover' });
  });
  if (day.map !== 'departure' && route) items.push(...routeSteps(route, day.date));
  return items;
}

export function Timeline({ items, onHover, className = '' }: { items: any[]; onHover?: (i: number | null) => void; className?: string }) {
  const ref = useRef<HTMLOListElement>(null);
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    const els = [...(ref.current?.querySelectorAll('li') || [])];
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setActive(+(e.target as HTMLElement).dataset.i!)), { rootMargin: '-40% 0px -45% 0px' });
    els.forEach((e) => io.observe(e)); return () => io.disconnect();
  }, [items.length]);
  return (
    <ol ref={ref} className={'timeline ' + className}>
      {items.map((it, i) => (
        <motion.li key={it.label + i} data-i={i} className={active === i ? 'in-view' : ''} initial={{ opacity: 0, x: -10 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, margin: '-30px' }} transition={{ delay: 0.04 * i }}
          onMouseEnter={() => onHover?.(it.leg ?? null)} onMouseLeave={() => onHover?.(null)}>
          <span className="tl-time">{/^\d/.test(it.time) ? <TimeTag t={it.time} date={it.date || ''} tz={it.tz} /> : ''}</span>
          <span className={'tl-dot m-' + (it.mode || 'x') + (it.line ? ' ' + it.line.toLowerCase() : '')}><Icon name={it.icon || (it.mode === 'walk' ? 'walk' : it.mode === 'flight' ? 'plane' : it.mode === 'car' ? 'car' : it.mode === 'layover' ? 'hourglass' : 'train')} size={14} /></span>
          <span className="tl-body"><span className="tl-label">{it.label}</span>{it.detail && <span className="tl-detail">{it.detail}</span>}</span>
        </motion.li>
      ))}
    </ol>
  );
}

export function Reveal({ children, className = '', delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return <motion.div className={'reveal ' + className} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ duration: 0.5, ease: 'easeOut', delay }}>{children}</motion.div>;
}

export function LayoverCard({ layover }: { layover: NonNullable<ReturnType<typeof useDay>['layover']> }) {
  return (
    <div className="layover-card card lift">
      <div className="lc-head"><span className="sec-ic">⏳</span><b>{layover.length} in {layover.city}</b> <span className="muted">{layover.from}–{layover.to} local</span></div>
      <ol className="lc-flow">{layover.flow.map((f) => <li key={f}>{f}</li>)}</ol>
      <ul className="lc-tips">{layover.tips.map((t) => <li key={t}><Rich>{t}</Rich></li>)}</ul>
    </div>
  );
}

export function EveningCard({ placeId }: { placeId: string | null | undefined }) {
  const p = placeById(trip, placeId);
  if (!p) return <div className="evening-card card lift empty"><Icon name="spark" /> Evening open. Ask the assistant for an idea.</div>;
  return (
    <div className="evening-card card lift">
      {hasArt(p.art) && <img src={artUrl(p.art)!} alt="" className="ec-art" />}
      <div>
        <div className="kicker">🌙 This evening</div>
        <div className="ec-name">{p.name}</div>
        <div className="ec-blurb">{p.blurb && <Rich>{p.blurb}</Rich>}</div>
        {p.stop && <div className="ec-stop"><Icon name="pin" size={14} /> {p.stop}</div>}
      </div>
    </div>
  );
}

const GROUP_STYLE: Record<string, { ic: string; tone: string }> = {
  Tickets: { ic: 'ticket', tone: 'blue' }, Bookings: { ic: 'ticket', tone: 'blue' },
  Documents: { ic: 'passport', tone: 'amber' }, 'Money and phone': { ic: 'wallet', tone: 'teal' }, Packing: { ic: 'shirt', tone: 'green' },
};
type ClRow = { id: string; text: string; detail?: string; own?: boolean };
type ClTile = { group: string; title: string; icon?: string; tone?: string; items: { id: string; text: string; detail?: string }[] };
const MINE = '';

function rowsOf(t: ClTile, me: Personal): ClRow[] {
  const shared = t.items.filter((it) => !(me.hidden || []).includes(it.id))
    .map((it) => (me.edits?.[it.id] ? { id: it.id, text: me.edits[it.id] } : { id: it.id, text: it.text, detail: it.detail }));
  const own = me.ownItems.filter((o) => (o.group || MINE) === t.group).map((o) => ({ id: o.id, text: o.text, own: true }));
  return [...shared, ...own];
}

function TileEditor({ t, onDone }: { t: ClTile; onDone: () => void }) {
  const { me, updateMe } = useApp();
  const [rows, setRows] = useState<ClRow[]>(() => rowsOf(t, me));
  const [draft, setDraft] = useState('');
  const changed = t.items.some((it) => me.edits?.[it.id] || (me.hidden || []).includes(it.id));
  const add = () => { if (!draft.trim()) return; setRows((r) => [...r, { id: 'own-' + uid(), text: draft.trim(), own: true }]); setDraft(''); };
  const save = () => {
    const list = draft.trim() ? [...rows, { id: 'own-' + uid(), text: draft.trim(), own: true }] : rows;
    updateMe((p) => {
      const edits = { ...(p.edits || {}) };
      const hidden = new Set(p.hidden || []);
      for (const it of t.items) {
        const r = list.find((x) => x.id === it.id);
        if (!r || !r.text.trim()) { hidden.add(it.id); delete edits[it.id]; continue; }
        hidden.delete(it.id);
        if (r.text.trim() !== it.text) edits[it.id] = r.text.trim(); else delete edits[it.id];
      }
      const own = list.filter((r) => r.own && r.text.trim()).map((r) => ({ id: r.id, text: r.text.trim(), ...(t.group ? { group: t.group } : {}) }));
      return { ...p, edits, hidden: [...hidden], ownItems: [...p.ownItems.filter((o) => (o.group || MINE) !== t.group), ...own] };
    });
    onDone();
  };
  return (
    <div className="cl-edit">
      {rows.map((r, i) => (
        <div key={r.id} className="cl-edit-row">
          <input value={r.text} aria-label="Item text" onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} onKeyDown={(e) => e.key === 'Enter' && save()} />
          <button type="button" className="cl-del" aria-label={`Remove ${r.text}`} onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}><Icon name="trash" size={15} /></button>
        </div>
      ))}
      <form className="cl-add" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={`Add to ${t.title}`} aria-label={`Add an item to ${t.title}`} />
        <button type="submit" aria-label="Add"><Icon name="plus" /></button>
      </form>
      <div className="cl-edit-foot">
        {changed && t.group !== MINE && <button type="button" className="cl-reset" onClick={() => setRows([...t.items.map((it): ClRow => ({ id: it.id, text: it.text, detail: it.detail })), ...rows.filter((r) => r.own)])}>Back to original items</button>}
        <button type="button" className="cl-cancel" onClick={onDone}>Cancel</button>
        <button type="button" className="cl-done" onClick={save}><Icon name="check" size={15} /> Save</button>
      </div>
    </div>
  );
}

export function Checklist({ className = '' }: { className?: string }) {
  const { me, updateMe } = useApp();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const toggle = (id: string) => updateMe((p) => ({ ...p, checks: { ...p.checks, [id]: !p.checks[id] } }));
  const tiles: ClTile[] = [...trip.checklist.map((g) => ({ group: g.group, title: g.group, icon: g.icon, tone: g.tone, items: g.items })), { group: MINE, title: 'My own items', items: [] }];
  return (
    <div className={'checklist ' + className}>
      {tiles.map((t) => {
        const st = t.group === MINE ? { ic: 'list', tone: 'slate' } : (t.icon && t.tone ? { ic: t.icon, tone: t.tone } : GROUP_STYLE[t.group] || { ic: 'check', tone: 'blue' });
        const isEd = editing === t.group;
        const rows = rowsOf(t, me);
        return (
          <div key={t.group || 'mine'} className={'cl-group card lift tone-' + st.tone + (t.group === MINE ? ' cl-mine' : '')}>
            <div className="cl-title">
              <span className="cl-ic"><Icon name={st.ic} size={17} /></span> {t.title}
              {!isEd && (t.group !== MINE || rows.length > 0) && <button type="button" className="cl-pen" aria-label={`Edit ${t.title}`} title="Edit this list" onClick={() => setEditing(t.group)}><Icon name="pencil" size={15} /></button>}
            </div>
            {isEd ? <TileEditor t={t} onDone={() => setEditing(null)} /> : (
              <>
                <div className={t.group === MINE ? 'cl-own' : undefined}>
                  {rows.map((it) => (
                    <label key={it.id} className={'cl-item' + (me.checks[it.id] ? ' done' : '')}>
                      <input type="checkbox" checked={!!me.checks[it.id]} onChange={() => toggle(it.id)} />
                      <span className="cl-box"><Icon name="check" size={13} stroke={2.5} /></span>
                      <span><span className="cl-text">{it.text}</span>{it.detail && <span className="cl-detail">{it.detail}</span>}</span>
                    </label>
                  ))}
                </div>
                {t.group === MINE && (
                  <form className="cl-add" onSubmit={(e) => { e.preventDefault(); if (!draft.trim()) return; updateMe((p) => ({ ...p, ownItems: [...p.ownItems, { id: 'own-' + uid(), text: draft.trim() }] })); setDraft(''); }}>
                    <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add an item" aria-label="Add a checklist item" />
                    <button type="submit" aria-label="Add"><Icon name="plus" /></button>
                  </form>
                )}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function Countdown() {
  const { today, base } = useApp();
  const start = base.flights[0]?.date || trip.trip.start;
  const n = Math.round((new Date(start + 'T12:00:00Z').getTime() - new Date(today + 'T12:00:00Z').getTime()) / 86400000);
  if (n <= 0) return null;
  return <span className="countdown"><b>{n}</b> {n === 1 ? 'day' : 'days'} until the trip</span>;
}

const docId = (date: string | null) => 'doc-' + (date || 'trip');
export function DayNotes({ date, title = '📝 Notes', placeholder = 'e.g. Favourite spot, booking ref, or reminder' }: { date: string | null; title?: string | null; placeholder?: string }) {
  const { me, updateMe } = useApp();
  const mine = me.notes.filter((n) => n.date === date);
  const doc = mine.find((n) => n.id === docId(date));
  const saved = doc ? doc.text : mine.map((n) => `- ${n.text}`).join('\n');
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(saved);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (!editing) setText(saved); }, [saved, editing]);
  useEffect(() => { const a = area.current; if (editing && a) { a.style.height = 'auto'; a.style.height = Math.max(120, a.scrollHeight + 2) + 'px'; } }, [text, editing]);

  const save = (value: string) => updateMe((p) => {
    const rest = p.notes.filter((n) => n.date !== date);
    return { ...p, notes: value.trim() ? [...rest, { id: docId(date), date, text: value.replace(/\s+$/, ''), at: Date.now() }] : rest };
  });
  const done = () => { save(text); setEditing(false); };

  const apply = (kind: 'bold' | 'italic' | 'list' | 'head') => {
    const a = area.current; if (!a) return;
    const s = a.selectionStart, e = a.selectionEnd, v = text;
    let next = v, c0 = s, c1 = e;
    if (kind === 'bold' || kind === 'italic') {
      const m = kind === 'bold' ? '**' : '*';
      const sel = v.slice(s, e) || (kind === 'bold' ? 'bold' : 'italic');
      next = v.slice(0, s) + m + sel + m + v.slice(e); c0 = s + m.length; c1 = c0 + sel.length;
    } else {
      const ls = v.lastIndexOf('\n', s - 1) + 1, le = v.indexOf('\n', e) === -1 ? v.length : v.indexOf('\n', e);
      const marker = kind === 'list' ? /^(\s*)[-*•]\s+/ : /^#{1,3}\s+/;
      const lines = v.slice(ls, le).split('\n');
      const on = lines.every((l) => marker.test(l));
      const changed = lines.map((l) => (on ? l.replace(marker, kind === 'list' ? '$1' : '') : (kind === 'list' ? '- ' : '# ') + l)).join('\n');
      next = v.slice(0, ls) + changed + v.slice(le); c0 = ls; c1 = ls + changed.length;
    }
    setText(next);
    requestAnimationFrame(() => { a.focus(); a.setSelectionRange(c0, c1); });
  };
  const onKey = (ev: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const a = ev.currentTarget;
    if ((ev.ctrlKey || ev.metaKey) && (ev.key === 'b' || ev.key === 'i')) { ev.preventDefault(); apply(ev.key === 'b' ? 'bold' : 'italic'); return; }
    if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') { ev.preventDefault(); done(); return; }
    if (ev.key !== 'Enter' || ev.shiftKey) return;
    const s = a.selectionStart, v = a.value, ls = v.lastIndexOf('\n', s - 1) + 1, line = v.slice(ls, s);
    const m = line.match(/^(\s*)([-*•])\s+(.*)$/); if (!m) return;
    ev.preventDefault();
    if (!m[3].trim()) { const next = v.slice(0, ls) + v.slice(s); setText(next); requestAnimationFrame(() => a.setSelectionRange(ls, ls)); return; }
    const ins = '\n' + m[1] + m[2] + ' ';
    const next = v.slice(0, s) + ins + v.slice(a.selectionEnd); setText(next);
    requestAnimationFrame(() => a.setSelectionRange(s + ins.length, s + ins.length));
  };

  return (
    <div className={'day-notes nd' + (editing ? ' editing' : '')}>
      {title && <div className="dn-title">{title}</div>}
      {editing ? (
        <>
          <div className="nd-tools" role="toolbar" aria-label="Formatting">
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => apply('bold')} title="Bold (Ctrl+B)" aria-label="Bold"><b>B</b></button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => apply('italic')} title="Italic (Ctrl+I)" aria-label="Italic"><i>I</i></button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => apply('list')} title="List" aria-label="List"><Icon name="list" size={15} /></button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => apply('head')} title="Heading" aria-label="Heading">H</button>
            <span className="nd-hint">**bold** · *italic* · - list</span>
          </div>
          <textarea ref={area} value={text} autoFocus onChange={(e) => setText(e.target.value)} onKeyDown={onKey} placeholder={placeholder} aria-label="Notes" />
          <div className="nd-foot"><button type="button" className="nd-done" onClick={done}><Icon name="check" size={15} /> Done</button></div>
        </>
      ) : saved.trim() ? (
        <div className="nd-view" role="button" tabIndex={0} title="Edit" onClick={() => setEditing(true)} onKeyDown={(e) => e.key === 'Enter' && setEditing(true)}>
          <Md text={saved} />
          <span className="nd-edit"><Icon name="pencil" size={14} /> Edit</span>
        </div>
      ) : (
        <button type="button" className="nd-empty" onClick={() => setEditing(true)}><Icon name="pencil" size={15} /> {placeholder}</button>
      )}
    </div>
  );
}

const KINDS = [['wrong', 'Wrong info'], ['plan', 'Plan change'], ['bug', 'Something broken'], ['idea', 'Idea']] as const;

export function Portal({ children }: { children: ReactNode }) {
  const root = typeof document !== 'undefined' ? document.querySelector('.tp') : null;
  return root ? createPortal(children, root) : <>{children}</>;
}

export function FeedbackDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, route, base, date } = useApp();
  const [kind, setKind] = useState<string>('wrong');
  const [text, setText] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (open) { setSent(false); setErr(''); } }, [open]);
  const send = async () => {
    if (!text.trim()) return; setBusy(true); setErr('');
    try {
      const r = await api('/feedback', user, { method: 'POST', body: JSON.stringify({ text, kind, context: { page: location.hash, view: route.view, date, base: base.id } }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error); setSent(true); setText('');
    } catch { setErr('Could not send. Check the connection and try again.'); }
    setBusy(false);
  };
  return (
    <Portal>
      <AnimatePresence>
        {open && (
          <motion.div className="modal-wrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
            <motion.div className="modal card" role="dialog" aria-label="Send feedback" initial={{ y: 20, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 10, opacity: 0 }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-head"><b><Icon name="message" /> Feedback</b><button onClick={onClose} aria-label="Close"><Icon name="x" /></button></div>
              {sent ? (
                <div className="fb-sent"><Icon name="check" size={20} /> Feedback sent. Thanks!</div>
              ) : (
                <>
                  <div className="fb-kinds" role="radiogroup" aria-label="Type">{KINDS.map(([k, l]) => <button type="button" role="radio" aria-checked={kind === k} key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{l}</button>)}</div>
                  <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} placeholder="e.g. Opening hours changed or add a café stop" autoFocus />
                  {err && <p className="fb-err">{err}</p>}
                  <button className="btn-primary" disabled={!text.trim() || busy} onClick={send}>{busy ? 'Sending…' : 'Send'}</button>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Portal>
  );
}

export function FeedbackButton({ className = '', label = true }: { className?: string; label?: boolean }) {
  const [open, setOpen] = useState(false);
  return <><button className={'fb-btn ' + className} onClick={() => setOpen(true)} aria-label="Send feedback"><Icon name="message" size={15} />{label && ' Feedback'}</button><FeedbackDialog open={open} onClose={() => setOpen(false)} /></>;
}

export function BaseSwitch({ className = '' }: { className?: string }) {
  const { base, setBase } = useApp();
  return (
    <label className={'base-switch ' + className} title="Where you travel from">
      <Icon name="plane" size={14} />
      <select value={base.id} onChange={(e) => setBase(e.target.value)} aria-label="Travelling from">
        {trip.bases.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select>
    </label>
  );
}
