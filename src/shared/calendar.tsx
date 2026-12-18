import { motion } from 'motion/react';
import { artUrl, fmt, hasArt, isWeekend, KIND_EMOJI, KIND_ICON, KIND_LABEL, trip, type Day } from '../lib/data';
import { useWeather, weatherKind } from '../lib/live';
import { useApp } from '../lib/store';
import { Icon } from './Icon';
import { dayArt } from './widgets';

const byDate = new Map(trip.days.map((d) => [d.date, d]));
const label = (d: Day) => (d.weekend ? 'Trip' : d.date === trip.trip.start ? 'Arrival' : d.date === trip.trip.end ? 'Fly home' : (KIND_LABEL[d.kind] || d.kind));

function KindMark({ d }: { d: Day }) {
  const { iconMode } = useApp();
  const k = d.weekend ? 'weekend' : d.kind;
  return iconMode === 'emoji' ? <span className="cal-emoji" aria-hidden>{KIND_EMOJI[k] || '🧭'}</span> : <Icon name={KIND_ICON[k] || 'compass'} size={13} className="cal-ic" />;
}

/** Build a Monday-first calendar grid spanning from the Monday of trip.start's week to the Sunday of trip.end's week. */
function calendarCells(startIso: string, endIso: string): string[] {
  const s = new Date(startIso + 'T12:00:00Z');
  const e = new Date(endIso + 'T12:00:00Z');
  const sDow = (s.getUTCDay() + 6) % 7; // Mon=0 .. Sun=6
  const eDow = (e.getUTCDay() + 6) % 7;
  const gridStart = new Date(s.getTime() - sDow * 86400000);
  const gridEnd = new Date(e.getTime() + (6 - eDow) * 86400000);
  const total = Math.round((gridEnd.getTime() - gridStart.getTime()) / 86400000) + 1;
  return Array.from({ length: total }, (_, i) => new Date(gridStart.getTime() + i * 86400000).toISOString().slice(0, 10));
}

export function TripCalendar({ mode = 'grid', className = '' }: { mode?: 'grid' | 'postcard'; className?: string }) {
  const { route, go, today, base } = useApp();
  const selected = route.view === 'day' ? route.date : null;
  const cells = calendarCells(trip.trip.start, trip.trip.end);
  return (
    <div className={'trip-cal cal-' + mode + ' ' + className} role="grid" aria-label="Trip calendar">
      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w, i) => <span key={w} className={'cal-wd' + (i > 4 ? ' we' : '')}>{w}</span>)}
      {cells.map((c) => {
        const d = byDate.get(c);
        const we = isWeekend(c);
        if (!d) return <span key={c} className={'cal-cell off' + (we ? ' we' : '')}><span className="cal-n">{fmt.dayNum(c)}</span></span>;
        const on = selected === c;
        return (
          <motion.button key={c} whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }} className={`cal-cell k-${d.weekend ? 'weekend' : d.kind}${we ? ' we' : ''}${on ? ' on' : ''}${c === today ? ' today' : ''}`} onClick={() => go({ view: 'day', date: c })} aria-label={`${fmt.long(c)}: ${label(d)}`}>
            {mode === 'postcard' && hasArt(dayArt(d, base.id)) && <img src={artUrl(dayArt(d, base.id))!} alt="" className="cal-art" />}
            <span className="cal-top"><span className="cal-n">{fmt.dayNum(c)}</span><KindMark d={d} /></span>
            <span className="cal-k">{label(d)}</span>
          </motion.button>
        );
      })}
    </div>
  );
}

function StripDay({ d }: { d: Day }) {
  const { route, go, today } = useApp();
  const w = useWeather(d.date);
  const on = route.view === 'day' && route.date === d.date;
  return (
    <button className={`strip-day k-${d.weekend ? 'weekend' : d.kind}${isWeekend(d.date) ? ' we' : ''}${on ? ' on' : ''}${d.date === today ? ' today' : ''}`} onClick={() => go({ view: 'day', date: d.date })}>
      <span className="sd-w">{fmt.dow(d.date)}</span>
      <span className="sd-n">{fmt.dayNum(d.date)}</span>
      <KindMark d={d} />
      <span className="sd-t"><Icon name={weatherKind(w.code)} size={12} /> {w.max}°</span>
    </button>
  );
}

export function DayStrip({ className = '' }: { className?: string }) {
  return <div className={'day-strip ' + className}>{trip.days.map((d) => <StripDay key={d.date} d={d} />)}</div>;
}
