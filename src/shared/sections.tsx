import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { artUrl, baseById, fmt, hasArt, hm, trip, type ExStop, type WeekendOption } from '../lib/data';
import { api, useApp } from '../lib/store';
import { FlightJourney } from './flights';
import { Icon } from './Icon';
import { OptionsMap, WalkMap } from './maps';
import { Checklist, Countdown, Reveal, Timeline } from './widgets';
import { GettingAround } from './transport';
import { HotelCard, SimSection } from './prep-extra';
import { DriveTrip, WebcamLink } from './drive-trip';
import { BaseTabs, useWide } from './common';
import { Rich } from './rich';

export function BackButton({ label = 'Back' }: { label?: string }) {
  const { back } = useApp();
  return <button className="back-btn" onClick={back}><Icon name="chevL" size={17} /> {label}</button>;
}

function Art({ k, className = '', fallback = 'pin' }: { k?: string | null; className?: string; fallback?: string }) {
  return hasArt(k) ? <img src={artUrl(k)!} alt="" className={className} /> : <span className={'art-fallback ' + className}><Icon name={fallback} size={30} /></span>;
}

export function PrepView() {
  const { base: own } = useApp();
  const [viewId, setViewId] = useState(own.id);
  useEffect(() => setViewId(own.id), [own.id]);
  const base = baseById(viewId);
  const [simOpen, setSimOpen] = useState(false);
  const outFlights = base.flights.filter((f) => f.date === trip.trip.start);
  const backFlights = base.flights.filter((f) => f.date !== trip.trip.start);
  return (
    <section className="page prep">
      <Reveal className="page-head">
        <div className="kicker">🧳 Before you go</div>
        <h1 className="page-title">{trip.trip.title}, {fmt.short(trip.trip.start)} – {fmt.short(trip.trip.end)}</h1>
        <Countdown />
      </Reveal>
      <Reveal><h2 className="sec-title">✈️ {base.id === own.id ? 'Your flights' : 'Flights'} · from {base.name}</h2></Reveal>
      <BaseTabs value={viewId} onChange={setViewId} />
      {base.pending ? <div className="card pad muted">Flight details for {base.name} are coming.</div> : (
        <>
          <Reveal className="card pad lift"><FlightJourney key={base.id + 'out'} flights={outFlights} base={base} /></Reveal>
          {backFlights.length > 0 && <Reveal className="card pad lift" delay={0.05}><FlightJourney key={base.id + 'back'} flights={backFlights} base={base} /></Reveal>}
        </>
      )}
      {trip.trip.places?.hotel?.checkIn && (
        <>
          <Reveal><h2 className="sec-title">🏨 Your base</h2></Reveal>
          <Reveal><HotelCard /></Reveal>
        </>
      )}
      {trip.gettingAround && (
        <>
          <Reveal><h2 className="sec-title">🚇 Getting around {trip.trip.city}</h2></Reveal>
          <Reveal><GettingAround /></Reveal>
        </>
      )}
      {trip.sim && (
        <>
          <Reveal>
            <h2 className="sec-title">
              <button className="sec-toggle" aria-expanded={simOpen} onClick={() => setSimOpen((o) => !o)}>
                📶 SIM and mobile data <Icon name="chevD" size={18} className="tr-chev" />
              </button>
            </h2>
          </Reveal>
          <AnimatePresence initial={false}>
            {simOpen && (
              <motion.div className="tr-panel" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }}>
                <SimSection />
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
      <Reveal><h2 className="sec-title">✅ Checklist</h2></Reveal>
      <Reveal><Checklist /></Reveal>
    </section>
  );
}

function Logistics({ o }: { o: WeekendOption }) {
  const goLabel = trip.weekend?.goLabel || 'Go';
  const backLabel = trip.weekend?.backLabel || 'Back';
  const rows: [string, string, string, string][] = [
    ['go', o.mode === 'car' ? 'car' : 'train', goLabel, o.go],
    ['go', 'undo', backLabel, o.back],
    ['stay', 'bed2', 'Stay', o.stay],
    ['eat', 'food', 'Eat', o.eat],
    ['pass', 'ticket', 'Pass', o.pass],
  ];
  return (
    <dl className="od-logistics">
      {rows.map(([tone, ic, label, text]) => (
        <div key={label} className={'lg-' + tone}><dt><i><Icon name={ic} size={15} /></i> {label}</dt><dd><Rich>{text}</Rich></dd></div>
      ))}
    </dl>
  );
}

function weekendPlan(o: WeekendOption) {
  if (o.plan) return o.plan;
  return [
    { day: 'Day 1', icon: o.mode === 'bus' ? 'bus' : o.mode === 'car' ? 'car' : o.mode === 'night' ? 'moon' : 'train', text: o.go },
    { day: 'Day 2', icon: 'pin', text: o.see.slice(0, 2).join(' · ') },
    { day: 'Day 3', icon: 'pin', text: o.see.slice(2).join(' · ') || 'Slow morning and final walk' },
    { day: 'Return', icon: 'undo', text: o.back },
  ];
}

export function WeekendPlan({ o }: { o: WeekendOption }) {
  return (
    <div className="card pad lift wk-plan">
      <div className="sec-title first"><Icon name="route" size={16} /> {o.name}, day by day</div>
      <dl className="od-logistics wkp">{weekendPlan(o).map((p, k) => <div key={k} className={p.icon === 'pin' ? 'lg-see' : 'lg-go'}><dt><i><Icon name={p.icon} size={15} /></i> {p.day}</dt><dd><Rich>{p.text}</Rich></dd></div>)}</dl>
      <div className="wk-cost"><Icon name="cash" size={15} /> About <b>{o.cost}</b> per person · {o.travel}</div>
    </div>
  );
}

export function OptionDetail({ o, compact = false }: { o: WeekendOption; compact?: boolean }) {
  const { go } = useApp();
  const isPick = o.id === trip.weekend?.pick;
  return (
    <motion.div key={o.id} className="option-detail card lift" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
      <div className="od-head">
        <Art k={o.art} className="od-art" fallback="mountain" />
        <div>
          <div className="kicker">{o.country}{isPick ? ' · suggested' : ''}</div>
          <h3 className="od-title">{o.name}</h3>
          <div className="od-chips"><span className="chip"><Icon name={o.mode === 'bus' ? 'bus' : o.mode === 'night' ? 'moon' : o.mode === 'car' ? 'car' : 'train'} size={14} /> {o.travel}</span><span className="chip strong"><Icon name="cash" size={14} /> {o.cost} per person</span>{o.webcam && <WebcamLink url={o.webcam} />}</div>
          {isPick && trip.weekend?.why && <p className="od-why"><Rich>{trip.weekend.why}</Rich></p>}
        </div>
      </div>
      <div className="od-grid">
        <div className="od-col"><div className="od-h">👍 Why go</div><ul>{o.pros.map((p) => <li key={p}><Rich>{p}</Rich></li>)}</ul></div>
        <div className="od-col"><div className="od-h">👎 Watch out</div><ul>{o.cons.map((p) => <li key={p}><Rich>{p}</Rich></li>)}</ul></div>
        <div className="od-col"><div className="od-h">📍 See</div><ul>{o.see.map((p) => <li key={p}><Rich>{p}</Rich></li>)}</ul></div>
      </div>
      <Logistics o={o} />
      {!compact && <button className="link-btn" onClick={() => go({ view: 'weekend', id: o.id })}>{o.kind === 'drive' ? 'Map, hour-by-hour plan and costs' : 'Walking route and full page'} <Icon name="arrow" size={15} /></button>}
    </motion.div>
  );
}

export function WeekendPicker() {
  const wide = useWide(800);
  const wk = trip.weekend;
  const [sel, setSel] = useState(wk?.pick || wk?.options[0]?.id || '');
  if (!wk?.options.length) return null;
  const o = wk.options.find((x) => x.id === sel) || wk.options[0];
  return (
    <div className="weekend-picker">
      <p className="wk-plan"><Rich>{wk.plan}</Rich></p>
      <div className="trip-split">
        <div className="trip-map">
          <div className="card map-card lift"><OptionsMap options={wk.options} pick={wk.pick} selected={sel} onSelect={setSel} w={wide ? 980 : 620} h={wide ? 760 : 700} badge={wide ? 70 : 66} /></div>
          <div className="wk-tabs" role="tablist">{wk.options.map((x) => <button key={x.id} role="tab" aria-selected={sel === x.id} className={sel === x.id ? 'on' : ''} onClick={() => setSel(x.id)}>{x.name}<small>{hm(x.mins)} · {x.cost}</small></button>)}</div>
        </div>
        <div className="trip-detail"><AnimatePresence mode="wait"><OptionDetail key={o.id} o={o} /></AnimatePresence><p className="muted small">{wk.note}</p></div>
      </div>
    </div>
  );
}

export function WeekendPage({ id }: { id?: string }) {
  const wk = trip.weekend;
  if (!wk?.options.length) return <section className="page weekend-page"><BackButton /><div className="card pad muted">No weekend options configured.</div></section>;
  const o = wk.options.find((x) => x.id === id) || wk.options[0];
  const [active, setActive] = useState<string>();
  const wide = useWide(800);
  if (o.kind === 'drive') return (
    <section className="page weekend-page">
      <BackButton />
      <OptionDetail o={o} compact />
      <Reveal><WeekendPlan o={o} /></Reveal>
      <DriveTrip o={o} />
    </section>
  );
  return (
    <section className="page weekend-page">
      <BackButton />
      <OptionDetail o={o} compact />
      <Reveal><WeekendPlan o={o} /></Reveal>
      <Reveal><h2 className="sec-title">🚶 A walk through {o.name.split(' &')[0]}</h2></Reveal>
      {o.walkWhy && <p className="walk-why"><Rich>{o.walkWhy}</Rich></p>}
      <div className="walk-wrap">
        <Reveal className="card map-card lift"><WalkMap stops={o.stops} walkKey={'wk-' + o.id} active={active} onStop={setActive} w={wide ? 960 : 640} h={wide ? 680 : 760} /></Reveal>
        <StopList stops={o.stops} active={active} setActive={setActive} />
      </div>
      <MoreToSee place={o.name.split(' &')[0]} items={o.more} />
    </section>
  );
}

function MoreToSee({ place, items }: { place: string; items?: { name: string; what: string; how: string; cost: string; photo?: string }[] }) {
  if (!items?.length) return null;
  return (
    <>
      <Reveal><h2 className="sec-title">➕ More to see in {place}</h2></Reveal>
      <p className="walk-why">The walk covers the centre. These are a little further out, if you have the time.</p>
      <div className="optional-grid">
        {items.map((it) => (
          <Reveal key={it.name} className="optional card pad lift">
            {it.photo && <figure className="opt-photo"><img src={it.photo} alt={it.name} loading="lazy" decoding="async" referrerPolicy="no-referrer" /></figure>}
            <div className="ft-title">{it.name}</div>
            <p><Rich>{it.what}</Rich></p>
            <div className="opt-time"><Icon name="walk" size={14} /><span><Rich>{it.how}</Rich></span></div>
            <div className="opt-cost"><Icon name="cash" size={14} /><span><Rich>{it.cost}</Rich></span></div>
          </Reveal>
        ))}
      </div>
    </>
  );
}

function StopList({ stops, active, setActive }: { stops: ExStop[]; active?: string; setActive: (id: string) => void }) {
  let n = 0;
  return (
    <ol className="stop-list card">
      {stops.map((st) => {
        const num = st.kind === 'station' ? null : ++n; const on = active === st.id;
        return (
          <li key={st.id} className={on ? 'on' : ''}>
            <button onClick={() => setActive(st.id)} aria-expanded={on}>
              <span className={'sl-num' + (num ? '' : ' station')}>{num ?? <Icon name="train" size={13} />}</span>
              <span className="sl-name">{st.name}</span>
              {st.mins ? <span className="sl-mins">{hm(st.mins)}</span> : null}
            </button>
            <AnimatePresence initial={false}>
              {on && st.note && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="sl-more">
                  {st.photo ? <img src={st.photo} alt={st.name} className="sl-photo" loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : hasArt(st.art) && <img src={artUrl(st.art)!} alt={st.name} className="sl-art" />}
                  <p className="sl-note"><Rich>{st.note}</Rich></p>
                </motion.div>
              )}
            </AnimatePresence>
          </li>
        );
      })}
    </ol>
  );
}

export function CityStay() {
  const st = trip.stayInCity;
  if (!st) return null;
  return (
    <div className="city-stay">
      <p className="mk-intro"><Rich>{st.text}</Rich> {st.webcam && <WebcamLink url={st.webcam} name={st.webcamLabel || `Live webcams of ${trip.trip.city}`} />}</p>
      <div className="optional-grid">
        {st.items.map((it) => (
          <div key={it.name} className="optional card pad lift">
            {it.photo && <figure className="opt-photo"><img src={it.photo} alt={it.name} loading="lazy" decoding="async" referrerPolicy="no-referrer" /></figure>}
            <div className="ft-title"><Rich>{it.name}</Rich></div>
            <p><Rich>{it.what}</Rich></p>
            {it.from && <div className="opt-time hl"><Icon name="walk" size={14} /><span><b>{it.from}</b> from the hotel{it.how ? <> <span className="muted">({it.how})</span></> : null}{it.needs ? ` · allow ${it.needs}` : ''}</span></div>}
            <div className="opt-cost"><Icon name="clock" size={14} /><span><Rich>{it.when}</Rich></span></div>
          </div>
        ))}
      </div>
    </div>
  );
}

function OptionalPlaces() {
  const list = trip.optional;
  if (!list?.length) return null;
  return (
    <div className="optional-grid">
      {list.map((o) => (
        <Reveal key={o.name} className="optional card pad lift">
          {o.photo && <figure className="opt-photo"><img src={o.photo} alt={o.name} loading="lazy" decoding="async" referrerPolicy="no-referrer" /></figure>}
          <div className="ft-title">{o.name}</div>
          <div className="muted small"><Icon name="pin" size={13} /> <Rich>{o.where}</Rich></div>
          <p><Rich>{o.why}</Rich></p>
          {o.from && <div className="opt-time hl"><Icon name="clock" size={14} /><span><b>{o.from}</b> from base{o.needs ? ` · ${o.needs}` : ''}</span></div>}
          <div className="opt-cost"><Icon name="cash" size={14} /><span><Rich>{o.cost}</Rich></span></div>
          <div className="opt-foot"><span className="muted small">Fits: {o.fits}</span>{o.webcam && <WebcamLink url={o.webcam} />}</div>
        </Reveal>
      ))}
    </div>
  );
}

export function DayTripsBlock() {
  const { go } = useApp();
  const wide = useWide(800);
  const [sel, setSel] = useState<string>(trip.dayTrips[0]?.id || '');
  if (!trip.dayTrips?.length) return null;
  const t = trip.dayTrips.find((x) => x.id === sel) || trip.dayTrips[0];
  const ex = trip.excursions.find((e) => e.dayTrip === sel);
  return (
    <div className="daytrips trip-split">
      <div className="trip-map">
        <div className="card map-card lift"><OptionsMap options={trip.dayTrips} selected={sel} onSelect={setSel} w={wide ? 980 : 620} h={wide ? 820 : 760} badge={wide ? 60 : 54} region="daytrips" /></div>
        <div className="wk-tabs" role="tablist">{trip.dayTrips.map((x) => <button key={x.id} role="tab" aria-selected={sel === x.id} className={sel === x.id ? 'on' : ''} onClick={() => setSel(x.id)}>{x.name}<small>{hm(x.mins)}</small></button>)}</div>
      </div>
      <div className="trip-detail">
        <motion.div key={sel} className="option-detail card lift" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <div className="od-head">
            <Art k={t.art} className="od-art" fallback="mountain" />
            <div>
              <div className="kicker">Day trip · {hm(t.mins)} each way</div>
              <h3 className="od-title">{t.name}</h3>
              <p><Rich>{t.why}</Rich></p>
              <div className="od-chips"><span className="chip"><Icon name="ticket" size={14} /> {t.ticket}</span>{t.cost && <span className="chip strong"><Icon name="cash" size={14} /> {t.cost}</span>}{t.webcam && <WebcamLink url={t.webcam} />}</div>
            </div>
          </div>
          {t.photos && (
            <div className="photo-strip" aria-label={`Photos of ${t.name}`}>
              {t.photos.map((ph) => <figure key={ph.src}><img src={ph.src} alt={ph.cap} loading="lazy" decoding="async" referrerPolicy="no-referrer" /><figcaption>{ph.cap}</figcaption></figure>)}
            </div>
          )}
          {t.take && <p className="od-take"><Icon name="spark" size={15} /> <span><b>Our take:</b> <Rich>{t.take}</Rich></span></p>}
          <div className="od-grid">
            {t.see && <div className="od-col"><div className="od-h">📍 See</div><ul>{t.see.map((p) => <li key={p}><Rich>{p}</Rich></li>)}</ul></div>}
            {t.pros && <div className="od-col"><div className="od-h">👍 Why go</div><ul>{t.pros.map((p) => <li key={p}><Rich>{p}</Rich></li>)}</ul></div>}
            {t.cons && <div className="od-col"><div className="od-h">👎 Watch out</div><ul>{t.cons.map((p) => <li key={p}><Rich>{p}</Rich></li>)}</ul></div>}
          </div>
          <dl className="od-logistics">
            {t.go && <div><dt><Icon name={t.mode === 'car' ? 'car' : 'train'} size={15} /> Go</dt><dd><Rich>{t.go}</Rich></dd></div>}
            {t.back && <div><dt><Icon name="undo" size={15} /> Back</dt><dd><Rich>{t.back}</Rich></dd></div>}
            {t.stay && <div><dt><Icon name="clock" size={15} /> Time</dt><dd><Rich>{t.stay}</Rich></dd></div>}
            <div><dt><Icon name="spark" size={15} /> Season</dt><dd><Rich>{t.season}</Rich></dd></div>
          </dl>
          {t.know && <div className="od-know"><div className="od-h">Good to know</div><ul>{t.know.map((k) => <li key={k}><Rich>{k}</Rich></li>)}</ul></div>}
          {ex && <button className="link-btn" onClick={() => go({ view: 'trip', id: ex.id })}>Full day plan with walking map <Icon name="arrow" size={15} /></button>}
        </motion.div>
      </div>
    </div>
  );
}

export function TripsPage() {
  return (
    <section className="page trips">
      <Reveal className="page-head"><div className="kicker">🧭 Trips</div><h1 className="page-title">{trip.weekend ? 'Multi-day and day trips' : `Day trips from ${trip.trip.city}`}</h1></Reveal>
      {trip.weekend && (
        <>
          <Reveal><h2 className="sec-title">{trip.weekend.heading || `🧳 ${trip.weekend.title} · ${fmt.short(trip.weekend.from)} – ${fmt.short(trip.weekend.to)}`}</h2></Reveal>
          <WeekendPicker />
        </>
      )}
      {trip.dayTrips?.length > 0 && (
        <>
          <Reveal><h2 className="sec-title">🧭 Day trips from {trip.trip.city}</h2></Reveal>
          <DayTripsBlock />
        </>
      )}
      {trip.optional && trip.optional.length > 0 && (
        <>
          <Reveal><h2 className="sec-title">🗺️ Optional, if you have time</h2></Reveal>
          <OptionalPlaces />
        </>
      )}
      {trip.stayInCity && (
        <>
          <Reveal><h2 className="sec-title">{trip.stayInCity.sectionTitle || `🏙️ Staying in ${trip.trip.city}`}</h2></Reveal>
          <Reveal><CityStay /></Reveal>
        </>
      )}
    </section>
  );
}

export function DayTripPage({ id }: { id: string }) {
  const ex = trip.excursions.find((e) => e.id === id) || trip.excursions[0];
  if (!ex) return <section className="page excursion"><BackButton /><div className="card pad muted">No excursion details found.</div></section>;
  const dt = trip.dayTrips.find((t) => t.id === ex.dayTrip);
  const total = ex.getThere.legs.reduce((a, l) => a + l.minutes, 0);
  const [active, setActive] = useState<string>();
  const wide = useWide(800);
  const orderedStops = ex.walkOrder.map((i) => ex.stops.find((s) => s.id === i)!).filter(Boolean);
  return (
    <section className="page excursion">
      <BackButton />
      <header className="ex-head">
        <Art k={dt?.art} className="ex-art" />
        <div>
          <div className="kicker">Day trip · {ex.country}</div>
          <h1 className="ex-title">{ex.title}</h1>
          <p className="ex-sum"><Rich>{ex.summary}</Rich></p>
          <div className="od-chips"><span className="chip"><Icon name={dt?.mode === 'car' ? 'car' : 'train'} size={15} /> {hm(total)} each way</span>{dt && <span className="chip"><Icon name="ticket" size={15} /> {dt.ticket}</span>}{dt?.webcam && <WebcamLink url={dt.webcam} />}</div>
        </div>
      </header>
      <Reveal className="card pad lift">
        <div className="sec-title first">Getting there</div>
        <ol className="gt-legs">
          <li className="gt-stop">{ex.getThere.from}</li>
          {ex.getThere.legs.map((l) => <li key={l.line + l.to}><span className="gt-ride"><b>{l.line}</b> {hm(l.minutes)}</span><span className="gt-stop">{l.to}</span></li>)}
        </ol>
        <p className="muted small"><Rich>{ex.back}</Rich></p>
      </Reveal>
      <div className="ex-body">
        <div className="walk-col">
          {ex.walkWhy && <p className="walk-why"><Rich>{ex.walkWhy}</Rich></p>}
          <Reveal className="card map-card lift"><WalkMap stops={orderedStops} walkKey={ex.id} active={active} onStop={setActive} w={wide ? 900 : 640} h={wide ? 720 : 760} /></Reveal>
          <StopList stops={orderedStops} active={active} setActive={setActive} />
        </div>
        <Reveal className="card pad lift"><div className="sec-title first">The day</div><Timeline items={ex.plan} /><ul className="tips">{ex.tips.map((t) => <li key={t}><Rich>{t}</Rich></li>)}</ul></Reveal>
      </div>
      <MoreToSee place={ex.title} items={ex.more} />
    </section>
  );
}

const STATUS_WORD: Record<string, string> = { new: 'Received', approved: 'Approved', rejected: 'Not planned', done: 'Done' };
export function FeedbackPage() {
  const { user, isOwner } = useApp();
  const [data, setData] = useState<{ owner: boolean; items: any[] } | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const load = () => api('/feedback', user).then((r) => r.json()).then(setData).catch(() => setData({ owner: false, items: [] }));
  useEffect(() => { load(); }, []);
  const review = async (id: string, status: string) => { await api('/feedback/' + id, user, { method: 'PATCH', body: JSON.stringify({ status, note: notes[id] ?? undefined }) }); load(); };
  return (
    <section className="page feedback-page">
      <BackButton />
      <Reveal className="page-head"><div className="kicker">💬 Feedback</div><h1 className="page-title">Feedback inbox</h1>
        <p className="muted">Approve with a note on what to change. Approved items go into the next update.</p></Reveal>
      {!isOwner && <div className="card pad muted">Only the organiser sees this page.</div>}
      {isOwner && data && !data.items.length && <div className="card pad muted">Nothing yet.</div>}
      <div className="fb-list">
        {isOwner && data?.items.map((f) => (
          <Reveal key={f.id} className={'fb-item card lift st-' + f.status}>
            <div className="fb-top"><span className={'fb-status st-' + f.status}>{STATUS_WORD[f.status]}</span><span className="muted small">{new Date(f.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {f.kind}{f.context?.date ? ` · ${fmt.short(f.context.date)}` : ''}</span></div>
            <div className="fb-title">{f.title}</div>
            <p className="fb-text">{f.text}</p>
            {f.suggestion && <p className="fb-sugg"><Icon name="spark" size={14} /> {f.suggestion}</p>}
            {f.note && <p className="fb-note"><b>Organiser:</b> {f.note}</p>}
            {data.owner && (
              <div className="fb-actions">
                <input placeholder="Note: what should change (optional)" value={notes[f.id] ?? f.note ?? ''} onChange={(e) => setNotes({ ...notes, [f.id]: e.target.value })} />
                <button className="btn-primary" onClick={() => review(f.id, 'approved')}>Approve</button>
                <button className="btn-quiet" onClick={() => review(f.id, 'rejected')}>Reject</button>
                {f.status === 'approved' && <button className="btn-quiet" onClick={() => review(f.id, 'done')}>Mark done</button>}
              </div>
            )}
          </Reveal>
        ))}
      </div>
    </section>
  );
}
