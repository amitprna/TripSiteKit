import { AnimatePresence, motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { artUrl, fmt, hasArt, placeById, trip, tripDayIndex, type Day, type Market } from '../lib/data';
import { useApp } from '../lib/store';
import { Icon } from './Icon';
import { CityStay, WeekendPicker } from './sections';
import { useDay } from './widgets';
import { Rich } from './rich';

const KIND_IC: Record<string, string> = { beer: 'beer', food: 'food', sight: 'pin', market: 'gift', walk: 'walk', shop: 'cart', coffee: 'coffee', nature: 'mountain', bath: 'spark' };

export function AroundBlock({ limit = 6, office = true }: { limit?: number; office?: boolean }) {
  const m = useDay();
  const groups = [trip.nearby?.hotel, ...(office && m.day.kind === 'office' && trip.nearby?.office ? [trip.nearby.office] : [])].filter(Boolean);
  if (!groups.length) return null;
  return (
    <div className="around card pad lift">
      {groups.map((g) => (
        <div key={g.title} className="around-g">
          <div className="sec-title first"><Icon name="pin" size={16} /> {g.title}</div>
          <ul>
            {g.items.slice(0, limit).map((it) => (
              <li key={it.name}>
                <span className={'around-ic k-' + it.kind}><Icon name={KIND_IC[it.kind] || 'pin'} size={15} /></span>
                <span className="around-txt"><b>{it.name}</b><small><Rich>{it.note}</Rich></small></span>
                <span className="around-walk">{it.walk} min</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function PhraseCard() {
  const { date } = useApp();
  const list = trip.phrases || [];
  if (!list.length) return null;
  const [word, en, say] = list[tripDayIndex(date) % list.length];
  return (
    <div className="phrase card pad lift">
      <div className="kicker"><Icon name="speech" size={14} /> {trip.trip.language ? `${trip.trip.language} for today` : 'Local phrase'}</div>
      <div className="phrase-de">{word}</div>
      {say && <div className="phrase-say">Say it: <b>{say}</b></div>}
      <div className="phrase-en">{en}</div>
    </div>
  );
}

export function TipCard() {
  const { date } = useApp();
  const list = trip.tips || [];
  if (!list.length) return null;
  const tip = list[tripDayIndex(date) % list.length];
  return (
    <div className="tip card pad lift">
      <span className="tip-ic"><Icon name="bulb" size={18} /></span>
      <div><div className="kicker">Good to know</div><p><Rich>{tip}</Rich></p></div>
    </div>
  );
}

const mkRange = (mk: Market) => (mk.from ? `${fmt.dm(mk.from)} – ${fmt.dm(mk.to)}` : `${trip.trip.seasonLabel || 'Season'} – ${fmt.dm(mk.to)}`);

function MkDetails({ mk }: { mk: Market }) {
  return (
    <dl className="mk-det">
      {mk.area && <div><dt><Icon name="pin" size={13} /></dt><dd>{mk.area}</dd></div>}
      <div><dt><Icon name="calendar" size={13} /></dt><dd>{mkRange(mk)}{!mk.checked && <span className="muted"> (dates not confirmed yet)</span>}</dd></div>
      <div><dt><Icon name="clock" size={13} /></dt><dd>{mk.hours}</dd></div>
      <div><dt><Icon name="train" size={13} /></dt><dd><Rich>{mk.stop}</Rich></dd></div>
    </dl>
  );
}
const Drop = ({ open, children }: { open: boolean; children: ReactNode }) => (
  <AnimatePresence initial={false}>{open && <motion.div className="mk-drop" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22 }}>{children}</motion.div>}</AnimatePresence>
);
type MkProps = { list: Market[]; tag: (m: Market) => boolean };
const Tag = () => <span className="mk-tag">Tonight's idea</span>;

function MkChips({ list, tag }: MkProps) {
  const [cur, setCur] = useState(list[0].name);
  const mk = list.find((m) => m.name === cur) || list[0];
  return (
    <div className="mk-chips">
      <div className="mk-chiprow">{list.map((m) => <button key={m.name} className={'chip' + (m.name === cur ? ' strong' : '')} onClick={() => setCur(m.name)}>{m.name.split(',')[0]}</button>)}</div>
      <div className={'mk-eve-c' + (mk.photo ? ' has-photo' : '')}>
        {mk.photo && <img key={mk.photo} src={mk.photo} alt="" className="mk-photo" loading="lazy" decoding="async" referrerPolicy="no-referrer" />}
        <div className="mk-text">
          {mk.area && <div className="kicker">{mk.area}</div>}
          <div className="ec-name">{mk.name}{tag(mk) && <Tag />}</div>
          {mk.what && <div className="ec-blurb">{mk.what}</div>}
          <MkDetails mk={mk} />
        </div>
      </div>
    </div>
  );
}

type Feature = { f: any; eve: ReturnType<typeof placeById>; merged: boolean; tag: (m: Market) => boolean };
export function useFeature(): Feature | null {
  const m = useDay();
  const f = (trip.features || []).find((x) => x.dates?.includes(m.day.date));
  if (!f) return null;
  const eve = placeById(trip, m.day.evening);
  const tag = (mk: { lat: number; lon: number }) => !!eve && Math.hypot(mk.lat - eve.lat, (mk.lon - eve.lon) * 0.67) < 0.003;
  return { f, eve, merged: !!eve && f.place === eve.id, tag };
}

type Detail = { id: string; label: string; icon: string; body: ReactNode };
function detailsOf({ f, eve, merged, tag }: Feature): Detail[] {
  const d: Detail[] = [];
  if (merged && eve?.blurb) d.push({ id: 'tonight', label: 'Tonight', icon: 'moon', body: <p className="ft-p"><Rich>{eve.blurb}</Rich></p> });
  if (f.kind === 'markets' && trip.markets?.length) d.push({ id: 'markets', label: f.marketsLabel || `The ${trip.markets.length} spots`, icon: 'gift', body: <>{f.separate && <p className="ft-p muted">{f.separate}</p>}<MkChips list={trip.markets} tag={tag} /></> });
  if (f.items) d.push({ id: 'items', label: f.itemsLabel || 'What to try', icon: 'food', body: <ul className="ft-items">{f.items.map((it: any) => <li key={it.name}><b><Rich>{it.name}</Rich></b><span><Rich>{it.what}</Rich></span></li>)}</ul> });
  if (f.terms) d.push({ id: 'words', label: "Words you'll see", icon: 'speech', body: <dl className="mk-terms">{(f.terms as [string, string][]).map(([w, en]) => <div key={w}><dt>{w}</dt><dd>{en}</dd></div>)}</dl> });
  return d;
}

const Kicker = ({ ft }: { ft: Feature }) => (
  <div className="kicker">{ft.merged ? <><Icon name="moon" size={14} /> This evening · {ft.f.kicker}</> : <><Icon name={ft.f.icon || 'spark'} size={14} /> {ft.f.kicker}</>}</div>
);
const StopLine = ({ ft }: { ft: Feature }) => (ft.merged && ft.eve?.stop ? <div className="ec-stop"><Icon name="train" size={14} /> {ft.eve.stop}</div> : null);

function MoreTabs({ list }: { list: Detail[] }) {
  const [cur, setCur] = useState<string | null>(null);
  if (!list.length) return null;
  const d = list.find((x) => x.id === cur);
  return (
    <div className="ft-tabs-wrap">
      <div className="ft-tabs">{list.map((x) => <button key={x.id} className={'chip' + (x.id === cur ? ' strong' : '')} aria-expanded={x.id === cur} onClick={() => setCur(x.id === cur ? null : x.id)}><Icon name={x.icon} size={14} /> {x.label}</button>)}</div>
      <Drop open={!!d}>{d && <div className="ft-details one">{d.body}</div>}</Drop>
    </div>
  );
}

const FeatureArt = ({ f, className }: { f: any; className: string }) =>
  f.art && hasArt(f.art) ? <img src={artUrl(f.art)!} alt="" className={className} /> : <span className={className + ' ic-art'}><Icon name={f.icon || 'spark'} size={44} /></span>;

export function FeatureCard() {
  const ft = useFeature();
  if (!ft) return null;
  const list = detailsOf(ft);
  return (
    <div className="markets feature card lift ft-card">
      <FeatureArt f={ft.f} className="mk-art" />
      <div className="mk-body">
        <Kicker ft={ft} />
        <div className="ft-title">{ft.f.title}</div>
        <p className="mk-intro"><Rich>{ft.f.text}</Rich></p>
        <StopLine ft={ft} />
        <MoreTabs list={list} />
      </div>
    </div>
  );
}

export function PricesCard() {
  if (!trip.prices?.length) return null;
  return (
    <div className="prices card pad lift">
      <div className="sec-title first"><Icon name="cash" size={16} /> What things cost</div>
      <dl>{trip.prices.map((p) => <div key={p.item}><dt>{p.item}</dt><dd>{p.price}</dd></div>)}</dl>
    </div>
  );
}

export function WeekendDay() {
  return (
    <>
      {trip.weekend && <WeekendPicker />}
      {trip.stayInCity && (
        <>
          <h2 className="sec-title">{trip.stayInCity.heading || `🏙️ Staying in ${trip.trip.city} instead?`}</h2>
          <CityStay />
        </>
      )}
    </>
  );
}

export const isLongWeekend = (d: Day) => !!d.weekend;
