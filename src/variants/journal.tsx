import { AnimatePresence, motion, useScroll, useTransform } from 'motion/react';
import { useState } from 'react';
import { artUrl, fmt, hasArt, KIND_LABEL, trip } from '../lib/data';
import { useApp } from '../lib/store';
import { TripCalendar } from '../shared/calendar';
import { DayAsk } from '../shared/chat';
import { AccountButton, FlightsBlock, NavLinks, NotesBlock, Pages, RouteBlock, SideBlocks, StepsBlock, ThemeButton } from '../shared/common';
import { AroundBlock, FeatureCard, PhraseCard, PricesCard, TipCard, WeekendDay } from '../shared/content';
import { Icon } from '../shared/Icon';
import { Rich } from '../shared/rich';
import { dayArt, FeedbackButton, Reveal, TzNote, useDay, WeatherChip } from '../shared/widgets';

/** Mountains across the bottom of the header, drifting slightly as you scroll. */
function Horizon() {
  const { scrollY } = useScroll();
  const y1 = useTransform(scrollY, [0, 400], [0, 40]), y2 = useTransform(scrollY, [0, 400], [0, 18]);
  return (
    <svg className="j-mtn" viewBox="0 0 1200 200" preserveAspectRatio="none" aria-hidden>
      <motion.path style={{ y: y1 }} className="j-m1" d="M0 140 L120 70 L210 115 L330 40 L430 105 L560 30 L680 110 L790 60 L900 115 L1030 45 L1120 90 L1200 65 L1200 200 L0 200Z" />
      <motion.path style={{ y: y2 }} className="j-m2" d="M0 165 L90 125 L200 158 L310 100 L420 152 L520 115 L640 162 L760 112 L880 158 L990 120 L1100 162 L1200 135 L1200 200 L0 200Z" />
      <path className="j-m3" d="M0 186 L150 168 L300 182 L460 164 L620 184 L780 166 L940 182 L1080 170 L1200 180 L1200 200 L0 200Z" />
    </svg>
  );
}

function Day() {
  const m = useDay();
  if (m.day.weekend) return (
    <article className="j-day">
      <WeekendDay />
      <div className="j-cols"><div className="j-main"><Reveal><DayAsk /></Reveal></div><div className="j-side"><NotesBlock /></div></div>
    </article>
  );
  return (
    <article className="j-day">
      <div className="j-cols">
        <div className="j-main"><FlightsBlock />{m.route && <Reveal><RouteBlock /></Reveal>}</div>
        <div className="j-side"><SideBlocks /><Reveal><TipCard /></Reveal><Reveal><PhraseCard /></Reveal></div>
      </div>
      <Reveal><FeatureCard /></Reveal>
      <div className="j-cols">
        <div className="j-main"><Reveal><StepsBlock /></Reveal><Reveal><DayAsk /></Reveal></div>
        <div className="j-side"><Reveal><AroundBlock /></Reveal><Reveal><PricesCard /></Reveal><NotesBlock /></div>
      </div>
    </article>
  );
}

function Hero() {
  const { route, date } = useApp();
  const m = useDay();
  const [calOpen, setCalOpen] = useState(true);
  const isDay = route.view === 'day';
  const art = dayArt(m.day, m.base.id);
  const title = isDay ? (m.day.weekend ? (trip.weekend?.title || 'Long weekend') : m.day.title) : route.view === 'prep' ? 'Before you go' : route.view === 'feedback' ? 'Feedback' : route.view === 'food' ? 'Food to try' : 'Trips';
  const brand = trip.trip.shortTitle || trip.trip.city || trip.trip.title;
  const kicker = isDay ? `${m.day.weekend ? (trip.weekend?.title || 'Long weekend') : (KIND_LABEL[m.day.kind] || m.day.kind)} · ${fmt.long(date)}` : (trip.trip.kicker || trip.trip.title);
  return (
    <header className="j-hero">
      <div className="j-bar">
        <span className="j-brand">{brand} <small>{fmt.dm(trip.trip.start)} – {fmt.dm(trip.trip.end)}</small></span>
        <NavLinks className="j-nav" />
        <span className="j-tools"><FeedbackButton label={false} /><ThemeButton /><AccountButton /></span>
      </div>
      <div className={'j-hero-in' + (calOpen ? '' : ' cal-closed')}>
        <motion.div className="j-title" key={isDay ? date : route.view} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }}>
          {isDay && hasArt(art) && <motion.img key={art} src={artUrl(art)!} alt="" className="j-art day-art" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6 }} />}
          <div>
            <div className="kicker">{kicker}</div>
            <h1><span className="mark">{title}</span></h1>
            {isDay && <><p><Rich>{m.day.weekend && trip.weekend ? trip.weekend.plan : m.day.summary}</Rich></p><span className="j-meta"><WeatherChip date={date} /><TzNote /></span></>}
          </div>
        </motion.div>
        <div className="j-cal card">
          <button className="j-cal-toggle" onClick={() => setCalOpen((o) => !o)} aria-expanded={calOpen}>
            <Icon name="list" size={15} /> {calOpen ? 'Calendar' : `${fmt.short(date)} · show calendar`}<Icon name="chevD" size={15} className={calOpen ? 'flip' : ''} />
          </button>
          <AnimatePresence initial={false}>
            {calOpen && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}><TripCalendar /></motion.div>}
          </AnimatePresence>
        </div>
      </div>
      <Horizon />
    </header>
  );
}

export default function Journal() {
  return (
    <div className="j-shell">
      <Hero />
      <main className="j-body"><Pages day={<Day />} /></main>
    </div>
  );
}
