import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import { useApp } from '../lib/store';
import { baseById, geo, trip, type Place } from '../lib/data';
import { FlightJourney } from './flights';
import { useFeature } from './content';
import { Icon } from './Icon';
import { CityMap } from './maps';
import { StreetMap } from './street';
import { DayTripPage, FeedbackPage, PrepView, TripsPage, WeekendPage, WeekendPicker } from './sections';
import { DayNotes, EveningCard, LayoverCard, LegButtons, MapFacts, Reveal, Timeline, TrainSwitch, dayTimeline, useDay, useLiveForMap } from './widgets';
import { FoodPage } from './food';

export function useWide(px = 1100) {
  const q = `(min-width: ${px}px)`;
  const [w, setW] = useState(() => matchMedia(q).matches);
  useEffect(() => { const m = matchMedia(q); const on = () => setW(m.matches); m.addEventListener('change', on); return () => m.removeEventListener('change', on); }, [q]);
  return w;
}

export function ThemeButton({ className = '' }: { className?: string }) {
  const { isDark, toggleTheme } = useApp();
  return <button className={'theme-btn ' + className} onClick={toggleTheme} aria-label={isDark ? 'Light mode' : 'Dark mode'} title={isDark ? 'Light mode' : 'Dark mode'}><Icon name={isDark ? 'sun' : 'moon'} /></button>;
}

export function AccountButton() {
  const { hint, base, isOwner, signOut } = useApp();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (!(e.target as Element).closest?.('.acct')) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <span className="acct">
      <button className="acct-btn" aria-label="Your account" aria-expanded={open} title="Your account" onClick={() => setOpen((o) => !o)}><Icon name="user" size={18} /></button>
      <AnimatePresence>
        {open && (
          <motion.div className="acct-menu card" role="dialog" aria-label="Your account" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }}>
            <div className="kicker">Signed in</div>
            <div className="acct-id">
              <span className="acct-avatar"><Icon name="user" size={18} /></span>
              <span>
                <b>{hint ? `${hint.start}${'•'.repeat(Math.max(0, Math.min(hint.length, 12) - 2))}` : 'Your passphrase'}</b>
                <small>{base.name}{base.via ? ` (${base.via})` : ''}{isOwner ? ' · organiser' : ''}</small>
              </span>
            </div>
            {!hint && <p className="acct-note">Sign in again once to see the start of your passphrase here.</p>}
            <button className="acct-out" onClick={() => { setOpen(false); signOut(); }}><Icon name="undo" size={15} /> Sign out</button>
          </motion.div>
        )}
      </AnimatePresence>
    </span>
  );
}

export function NavLinks({ className = '', icons = true }: { className?: string; icons?: boolean }) {
  const { route, go, isOwner } = useApp();
  const items: [string, string, string][] = [
    ['prep', 'Before you go', 'suitcase'],
    ...(trip.weekend || trip.dayTrips?.length ? [['trips', 'Trips', 'compass'] as [string, string, string]] : []),
    ...(trip.food ? [['food', 'Food', 'food'] as [string, string, string]] : []),
    ...(isOwner ? [['feedback', 'Inbox', 'inbox'] as [string, string, string]] : []),
  ];
  const on = (v: string) => route.view === v || (v === 'trips' && (route.view === 'trip' || route.view === 'weekend'));
  return (
    <nav className={'nav-links ' + className}>
      {items.map(([v, l, ic]) => <button key={v} className={on(v) ? 'on' : ''} onClick={() => go({ view: v } as any)}>{icons && <Icon name={ic} size={16} />} <span>{l}</span></button>)}
    </nav>
  );
}

export function Pages({ day }: { day: ReactNode }) {
  const { route } = useApp();
  const key = route.view + ('date' in route ? route.date : '') + ('id' in route ? route.id : '');
  return (
    <AnimatePresence mode="wait">
      <motion.div key={key} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.28, ease: 'easeOut' }}>
        {route.view === 'prep' ? <PrepView /> : route.view === 'trips' ? <TripsPage /> : route.view === 'trip' ? <DayTripPage id={route.id} />
          : route.view === 'weekend' ? <WeekendPage id={route.id} /> : route.view === 'feedback' ? <FeedbackPage /> : route.view === 'food' ? <FoodPage /> : day}
      </motion.div>
    </AnimatePresence>
  );
}

export function RouteBlock({ h = 560, w = 820, artSize = 92, facts = true, buttons = true, className = '' }: { h?: number; w?: number; artSize?: number; facts?: boolean; buttons?: boolean; className?: string }) {
  const m = useDay();
  const [focus, setFocus] = useState<number | 'eve' | null>(null);
  const live = useLiveForMap(m.board);
  useEffect(() => setFocus(null), [m.day.date]);
  if (!m.route) return null;
  const eve = m.evening ? geo.evenings?.[m.evening.id] : undefined;
  const showEve = focus === 'eve' && !!eve && !!m.evening;
  return (
    <div className={'route-block card lift ' + className}>
      {buttons && <LegButtons route={m.route} focus={focus} setFocus={setFocus} evening={!!eve} />}
      {showEve ? <EveningMap place={m.evening!} route={eve!} w={w} h={h} artSize={artSize} /> : (
        <CityMap route={m.route} focus={focus === 'eve' ? null : focus} w={w} h={h} artSize={artSize} animateKey={m.day.date + m.base.id} live={live} />
      )}
      {showEve ? <EveningFacts place={m.evening!} route={eve!} /> : facts && <MapFacts day={m.day} route={m.route} />}
    </div>
  );
}

type EveRoute = NonNullable<typeof geo.evenings>[string];
function EveningMap({ place, route, w, h, artSize }: { place: Place & { id: string }; route: EveRoute; w: number; h: number; artSize: number }) {
  const walk = route.legs.length === 1 ? route.legs[0] : null;
  return (
    <motion.div key={'eve' + place.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
      {walk ? <StreetMap path={walk.path} area={'eve-' + place.id} w={w} h={h} start={{ name: 'Hotel' }} end={{ name: place.name }} minutes={walk.minutes} meters={walk.meters ?? undefined} />
        : <CityMap route={route} w={w} h={h} artSize={Math.round(artSize * 0.75)} endArt={place.art} animateKey={'eve' + place.id} />}
    </motion.div>
  );
}
function EveningFacts({ place, route }: { place: Place; route: EveRoute }) {
  const walkOnly = route.legs.length === 1;
  const total = route.legs.reduce((a, l) => a + l.minutes, 0);
  return (
    <div className="eve-facts">
      <span><Icon name="moon" size={15} /> <b>{place.name}</b></span>
      {walkOnly ? <span><Icon name="walk" size={15} /> {route.legs[0].minutes} min walk from the hotel{route.legs[0].meters ? ` (${(route.legs[0].meters / 1000).toFixed(1)} km)` : ''}</span>
        : <span><Icon name="train" size={15} /> About {total} min from the hotel: {route.legs.map((l) => (l.mode === 'walk' ? `walk ${l.minutes} min` : `${l.line || l.mode} ${l.minutes} min`)).join(' → ')}</span>}
      {route.alt && <span className="muted"><Icon name="train" size={15} /> Or {route.alt.line} from {route.alt.from} to {route.alt.to}, {route.alt.stops} stops (about {route.alt.minutes} min door to door)</span>}
    </div>
  );
}

export function BaseTabs({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { base } = useApp();
  if (trip.bases.length <= 1) return null;
  return (
    <div className="fj-bases" role="tablist" aria-label="Whose flights">
      <span className="muted small">Flights from</span>
      {trip.bases.map((x) => (
        <button key={x.id} role="tab" aria-selected={value === x.id} className={value === x.id ? 'on' : ''} onClick={() => onChange(x.id)}>
          {x.name}{x.via ? <small> ({x.via})</small> : null}{x.id === base.id ? <small> · you</small> : null}
        </button>
      ))}
    </div>
  );
}

export function FlightsBlock() {
  const m = useDay();
  const [viewId, setViewId] = useState(m.base.id);
  useEffect(() => setViewId(m.base.id), [m.base.id, m.day.date]);
  if (m.day.kind !== 'travel') return null;
  const b = baseById(viewId);
  const flights = b.flights.filter((f) => f.date === m.day.date);
  return (
    <Reveal className="card pad lift flights-card">
      <BaseTabs value={viewId} onChange={setViewId} />
      <FlightJourney key={b.id} flights={flights} base={b} />
    </Reveal>
  );
}

export function StepsBlock({ title = true }: { title?: boolean }) {
  const m = useDay();
  const items = dayTimeline(m);
  if (!items.length) return null;
  return <div className="card pad lift steps-block">{title && <div className="sec-title first"><Icon name="route" size={17} /> Door to door</div>}<Timeline items={items} /></div>;
}

export function SideBlocks() {
  const m = useDay();
  const ft = useFeature();
  return (
    <>
      {m.board && <Reveal className="card pad lift"><TrainSwitch day={m.day} /></Reveal>}
      {(m.day.kind === 'office' || m.day.kind === 'explore' || m.day.kind === 'free') && m.day.evening && !m.day.weekendStart && !ft?.merged && <Reveal><EveningCard placeId={m.day.evening} /></Reveal>}
      {m.day.weekendStart && <Reveal className="card pad lift"><div className="kicker">🧳 Tonight</div><p>The main excursion starts next. Options, maps, and costs are under Trips.</p></Reveal>}
      {m.layover && <Reveal><LayoverCard layover={m.layover} /></Reveal>}
    </>
  );
}

export function WeekendBlock() {
  const m = useDay();
  if (!m.day.weekend || !trip.weekend) return null;
  return <Reveal><WeekendPicker /></Reveal>;
}

export function NotesBlock() {
  const { date } = useApp();
  return <Reveal className="notes-block"><DayNotes date={date} /></Reveal>;
}
