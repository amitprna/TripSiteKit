import { useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { AIRPORT_TZ, fmt, hm, tzOffsetMs, type Base, type Flight } from '../lib/data';
import { useFlightStatus, type FlightStatus } from '../lib/live';
import { Icon } from './Icon';
import { Sky } from './sky';

function clockShift(f: Flight) {
  const a = AIRPORT_TZ[f.from], b = AIRPORT_TZ[f.to]; if (!a || !b) return null;
  const at = new Date(f.date + 'T12:00:00Z');
  const diff = Math.round((tzOffsetMs(at, b) - tzOffsetMs(at, a)) / 60000);
  if (!diff) return null;
  return `clocks go ${diff < 0 ? 'back' : 'forward'} ${hm(Math.abs(diff))}`;
}

const addDay = (iso: string) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
const gapMin = (a: Flight, b: Flight) => { const [h1, m1] = a.arr.split(':').map(Number), [h2, m2] = b.dep.split(':').map(Number); return (h2 * 60 + m2 - (h1 * 60 + m1) + 1440) % 1440; };
const ago = (ms?: number) => {
  if (!ms) return '';
  const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (m < 2) return 'just now';
  if (m < 60) return m + ' min ago';
  const h = Math.floor(m / 60), d = Math.floor(h / 24);
  if (d < 1) return h + ' h ago';
  return d + (d === 1 ? ' day' : ' days') + (h % 24 ? ' ' + (h % 24) + ' h' : '') + ' ago';
};

function statusLine(s: FlightStatus | undefined, f: Flight) {
  if (!s || (!s.checkedAt && !s.error)) return { text: 'Checking the status…', kind: 'muted' };
  if (!s.checkedAt) return { text: 'Status not checked yet', kind: 'muted' };
  const st = !s.status || /unknown|expected/i.test(s.status) ? 'Scheduled' : s.status;
  const dep = s.dep?.revised && s.dep.revised !== f.dep ? ` · departs ${s.dep.revised} (planned ${f.dep})` : '';
  const arr = s.arr?.revised && s.arr.revised !== f.arr ? ` · lands ${s.arr.revised}` : '';
  const gate = s.dep?.gate ? ` · gate ${s.dep.gate}` : '';
  return { text: `${st}${dep}${arr}${gate}`, kind: dep || /cancel|delay/i.test(st) ? 'warn' : 'ok', checked: `checked ${ago(s.checkedAt)}` };
}

function Point({ code, city, time, date, term, kind }: { code: string; city: string; time: string; date: string; term?: string | null; kind: 'dep' | 'arr' }) {
  return (
    <div className={'fa-pt ' + kind}>
      <div className="fa-sky"><Sky time={time} /></div>
      <i className="fa-dot" />
      <div className="fa-time">{time}</div>
      <div className="fa-code">{code} <span>{city}</span></div>
      <div className="fa-meta">{fmt.short(date)}{term ? ` · ${term}` : ''}</div>
    </div>
  );
}

function Arc({ f, delay }: { f: Flight; delay: number }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => { const el = ref.current; if (!el) return; const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); return () => ro.disconnect(); }, []);
  const H = 64, top = -18;
  const d = `M0,${H} Q${w / 2},${top} ${w},${H}`;
  const dur = 7 + f.mins / 90;
  return (
    <div className="fa-seg" style={{ flexGrow: f.mins }}>
      <div className="fa-arc" ref={ref}>
        {w > 0 && (
          <svg viewBox={`0 0 ${w} ${H}`} width={w} height={H} aria-hidden>
            <path d={d} className="fa-curve" />
            {!reduce && (
              <g className="fa-plane">
                <path d="M-8,-2.2 L7,0 L-8,2.2 L-6,0Z M-2,-7 L1.6,0 L-2,7Z M-7.5,-3 L-5.5,0 L-7.5,3Z" />
                <animateMotion dur={`${dur}s`} begin={`${delay}s`} repeatCount="indefinite" path={d} rotate="auto" keyPoints="0;1;1" keyTimes="0;0.88;1" calcMode="spline" keySplines="0.45 0 0.55 1;0 0 1 1" />
              </g>
            )}
          </svg>
        )}
      </div>
      <div className="fa-label"><b>{f.no}</b> · {hm(f.mins)}{clockShift(f) && <small className="fa-shift">{clockShift(f)}</small>}</div>
    </div>
  );
}

const FACT_TONES: Record<string, string> = { food: 'meal', seat: 'craft', office: 'term' };

export function FlightJourney({ flights, base, className = '' }: { flights: Flight[]; base: Base; className?: string }) {
  const status = useFlightStatus(base);
  if (!flights.length) return <div className={'fj-empty ' + className}><Icon name="plane" /> Flight details for {base.name} are coming.</div>;
  const parts: any[] = [];
  flights.forEach((f, i) => {
    if (i === 0) parts.push({ type: 'pt', kind: 'dep', code: f.from, city: f.fromCity, time: f.dep, date: f.date, term: f.depTerm });
    parts.push({ type: 'fl', f });
    parts.push({ type: 'pt', kind: 'arr', code: f.to, city: f.toCity, time: f.arr, date: f.arrNextDay ? addDay(f.date) : f.date, term: f.arrTerm });
    const n = flights[i + 1];
    if (n) {
      const lay = base.layovers.find((l) => l.date === f.date && l.from === f.arr);
      parts.push({ type: 'lay', mins: gapMin(f, n), city: lay?.city || f.toCity });
      parts.push({ type: 'pt', kind: 'dep', code: n.from, city: n.fromCity, time: n.dep, date: n.date, term: n.depTerm });
    }
  });
  const total = flights.reduce((a, f) => a + f.mins, 0) + flights.slice(1).reduce((a, f, i) => a + gapMin(flights[i], f), 0);
  return (
    <div className={'flight-arcs ' + className}>
      <div className="fj-head"><span><Icon name="plane" size={16} /> {flights[0].fromCity} to {flights[flights.length - 1].toCity}</span><span className="muted">{hm(total)}{flights.length > 1 ? ' including the layover' : ''} · local times</span></div>
      <div className="fa-track">
        {parts.map((p, i) => p.type === 'pt' ? <Point key={i} {...p} />
          : p.type === 'fl' ? <Arc key={i} f={p.f} delay={i * 0.4} />
            : (
              <div key={i} className="fa-lay" style={{ flexGrow: Math.max(p.mins, 120) * 0.6 }}>
                <div className="fa-lay-bar" />
                <div className="fa-label lay"><Icon name="hourglass" size={13} /> {hm(p.mins)} in {p.city}</div>
              </div>
            ))}
      </div>
      <ol className="fa-legs">
        {parts.filter((p) => p.type !== 'pt').map((p, i) => p.type === 'fl'
          ? <li key={i}><Icon name="plane" size={13} /> <b>{p.f.no}</b> {p.f.from} → {p.f.to} · {hm(p.f.mins)}{clockShift(p.f) && <span className="muted"> · {clockShift(p.f)}</span>}</li>
          : <li key={i} className="lay"><Icon name="hourglass" size={13} /> {hm(p.mins)} in {p.city}</li>)}
      </ol>
      <FlightDetails flights={flights} status={status} />
    </div>
  );
}

type Bags = NonNullable<Flight['bags']>;
const allowance = (f: Flight) => JSON.stringify([f.bags?.checked, f.bags?.cabin, f.bags?.personal]);
const sameBags = (fs: Flight[]) => fs.every((f) => f.bags) && fs.every((f) => allowance(f) === allowance(fs[0]));
const bagNotes = (fs: Flight[]) => [...new Set(fs.map((f) => f.bags?.note).filter(Boolean) as string[])]
  .map((n) => {
    const nos = fs.filter((f) => f.bags?.note === n).map((f) => f.no);
    const who = nos.join(' and ') + (nos.length > 1 ? ' are' : ' is');
    return /^Flown by/.test(n) ? n.replace(/^Flown by/, `${who} flown by`) : `${nos.join(' and ')}: ${n}`;
  }).join(' ');

function BagStrip({ bags, label }: { bags: Bags; label?: string }) {
  return (
    <div className="fd-bags" aria-label="Baggage allowance">
      {label && <div className="fd-bags-h">{label}</div>}
      <div className="fd-bags-grid">
        <span className="fact-c bag"><i><Icon name="bag" size={14} /></i><span><small>Checked</small>{bags.checked}</span></span>
        <span className="fact-c cabin"><i><Icon name="suitcase" size={14} /></i><span><small>Cabin</small>{bags.cabin}</span></span>
        <span className="fact-c term"><i><Icon name="wallet" size={14} /></i><span><small>Plus</small>{bags.personal}</span></span>
      </div>
      {bags.note && <div className="muted small">{bags.note}</div>}
    </div>
  );
}
const factsOf = (f: Flight): [string, string, string][] => [
  ['food', 'Meal', f.meal || 'No meal'], ['seat', 'Aircraft', f.aircraft], ...(f.depTerm ? [['office', 'Terminal', `${f.from} ${f.depTerm}`] as [string, string, string]] : []),
];
const Fact = ({ ic, label, text, withLabel }: { ic: string; label: string; text: string; withLabel?: boolean }) => (
  <span className={'fact-c ' + FACT_TONES[ic]}><i><Icon name={ic} size={14} /></i>{withLabel ? <span><small>{label}</small>{text}</span> : text}</span>
);
const Links = ({ f }: { f: Flight }) => (
  <span className="fj-track-links">
    <a href={`https://www.flightaware.com/live/flight/${f.no}`} target="_blank" rel="noopener">FlightAware <Icon name="ext" size={12} /></a>
    <a href={`https://www.flightradar24.com/data/flights/${f.no.toLowerCase()}`} target="_blank" rel="noopener">Flightradar24 <Icon name="ext" size={12} /></a>
  </span>
);
const Status = ({ s }: { s: ReturnType<typeof statusLine> }) => (
  <span className={'fd-status ' + s.kind}><span className="fd-st-main"><Icon name="live" size={14} /> {s.text}</span>{s.checked && <small>{s.checked}</small>}</span>
);
const Title = ({ f }: { f: Flight }) => (
  <div className="fd-title"><b>{f.no}</b> <span>{f.fromCity} → {f.toCity}</span>{f.operatedBy && <small>operated by {f.operatedBy}</small>}</div>
);

function FlightDetails({ flights, status }: { flights: Flight[]; status: Record<string, FlightStatus> }) {
  const shared = sameBags(flights);
  const sharedBags = shared ? <BagStrip bags={{ ...flights[0].bags!, note: flights.length > 1 ? bagNotes(flights) : flights[0].bags!.note }} label={flights.length > 1 ? 'Baggage · the same on both flights' : 'Baggage'} /> : null;
  const ownBags = (f: Flight) => (!shared && f.bags ? <BagStrip bags={f.bags} /> : null);
  return (
    <div className="fd fd-cols">
      {flights.map((f) => (
        <div key={f.id} className="fd-row">
          <Title f={f} />
          <div className="fd-onboard">{factsOf(f).map(([ic, l, t]) => <Fact key={ic} ic={ic} label={l} text={t} />)}</div>
          <div className="fd-right"><Status s={statusLine(status[f.id], f)} /><Links f={f} /></div>
          {ownBags(f)}
        </div>
      ))}
      {sharedBags}
    </div>
  );
}
