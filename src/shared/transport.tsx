import { AnimatePresence, motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { trip } from '../lib/data';
import { Icon } from './Icon';
import { Md, Rich } from './rich';

const PICTO: Record<string, { bg: string; round?: boolean; glyph: ReactNode }> = {
  sbahn: { bg: '#408335', round: true, glyph: <text x="12" y="17" textAnchor="middle" fontSize="15" fontWeight="700" fontFamily="Arial, sans-serif" fill="#fff">S</text> },
  ubahn: { bg: '#0065ae', glyph: <text x="12" y="17" textAnchor="middle" fontSize="15" fontWeight="700" fontFamily="Arial, sans-serif" fill="#fff">U</text> },
  metro: { bg: '#0065ae', glyph: <text x="12" y="17" textAnchor="middle" fontSize="15" fontWeight="700" fontFamily="Arial, sans-serif" fill="#fff">M</text> },
  tram: { bg: '#d6232a', glyph: <g fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M9 4.5h6M12 4.5v2" /><rect x="7" y="6.5" width="10" height="10.5" rx="2" /><path d="M7 11.5h10M9.5 17l-1.5 2.5M14.5 17l1.5 2.5" /></g> },
  train: { bg: '#3d4651', glyph: <text x="12" y="15.5" textAnchor="middle" fontSize="9.5" fontWeight="800" fontFamily="Arial, sans-serif" fill="#fff">TR</text> },
  ice: { bg: '#3d4651', glyph: <text x="12" y="15.5" textAnchor="middle" fontSize="9" fontWeight="800" fontStyle="italic" fontFamily="Arial, sans-serif" fill="#fff">ICE</text> },
  bus: { bg: '#00586a', glyph: <g fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="5" width="12" height="12" rx="2" /><path d="M6 11h12M8.5 17v2M15.5 17v2" /><path d="M9 14h.01M15 14h.01" strokeWidth="2.2" /></g> },
  car: { bg: '#2c6b9e', glyph: <g fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 13l1.5-4.5A2 2 0 0 1 8.4 7h7.2a2 2 0 0 1 1.9 1.5L19 13" /><rect x="4" y="13" width="16" height="4.5" rx="1.5" /><circle cx="7.5" cy="18" r="1" /><circle cx="16.5" cy="18" r="1" /></g> },
  ferry: { bg: '#1e6e8c', glyph: <g fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 15l2 3h12l2-3-8-2-8 2Z" /><path d="M8 13V8h8v5" /></g> },
  bike: { bg: '#2e7d32', glyph: <g fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><circle cx="7" cy="16" r="3" /><circle cx="17" cy="16" r="3" /><path d="M7 16l4-7h4l2 7M11 9l2 7" /></g> },
};

export function Logo({ id, size = 28, title }: { id: string; size?: number; title?: string }) {
  const p = PICTO[id];
  if (p) return (
    <svg className="tr-logo" width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={title || id}>
      {p.round ? <circle cx="12" cy="12" r="12" fill={p.bg} /> : <rect width="24" height="24" rx="5" fill={p.bg} />}{p.glyph}
    </svg>
  );
  return <img className="tr-logo img" src={`/logos/${id}.png`} width={size} height={size} alt={title || id} />;
}

function Line({ id }: { id: string }) {
  const k = id[0] === 'S' ? 'sbahn' : id[0] === 'T' ? 'tram' : id[0] === 'B' ? 'bus' : 'ubahn';
  return <span className={'tr-line ' + k}>{id.replace(/^[TB]/, '')}</span>;
}

function KnowBody({ modes }: { modes: any[] }) {
  return (
    <div className="tr-modes">
      {modes.map((m) => (
        <div key={m.id} className="tr-mode">
          <Logo id={m.logo || m.id} size={34} title={m.name} />
          <div>
            <b>{m.name}</b>
            <p>{m.short}</p>
            <ul>{m.points.map((x: string) => <li key={x}><Rich>{x}</Rich></li>)}</ul>
          </div>
        </div>
      ))}
    </div>
  );
}

const RINGS = [46, 68, 90, 112, 134, 156, 178];
function ZoneMap({ zones }: { zones: any }) {
  const at = (deg: number, r: number) => [Math.cos((deg * Math.PI) / 180) * r, Math.sin((deg * Math.PI) / 180) * r];
  const pins = zones.pins || [
    { label: 'Hotel', deg: 55, r: 28, anchor: 'start' },
    { label: 'Airport', deg: -50, r: 145, anchor: 'end' },
  ];
  return (
    <svg className="tr-zmap" viewBox="-190 -190 380 380" role="img" aria-label={zones.mapLabel || 'Transit zones'}>
      {RINGS.slice(1).reverse().map((r) => <circle key={r} r={r} className={'zm-ring' + (r === 156 ? ' z5' : '')} />)}
      <circle r={RINGS[0]} className="zm-m" />
      <text y="-12" className="zm-mt">{zones.centreCode || '1'}</text>
      <text y="4" className="zm-ms">{zones.centreLabel || trip.trip.city}</text>
      {RINGS.slice(1).map((r, i) => <text key={r} y={(RINGS[i] + r) / 2 + 3.5} className="zm-n">{i + 1}</text>)}
      {pins.map((p: any) => {
        const [x, y] = at(p.deg, p.r);
        return <g key={p.label} className="zm-pt"><circle cx={x} cy={y} r="6" /><text x={x + (p.anchor === 'end' ? -10 : 10)} y={y + 5} textAnchor={p.anchor || 'start'}>{p.label}</text></g>;
      })}
    </svg>
  );
}

function ZonesBody({ zones }: { zones: any }) {
  return (
    <div className="tr-zones">
      <div className="tr-zone-top">
        {zones.showRings !== false && <ZoneMap zones={zones} />}
        <div>
          <p>{zones.intro}</p>
          <ul className="tr-points">{zones.points.map((x: string) => <li key={x}><Rich>{x}</Rich></li>)}</ul>
        </div>
      </div>
      {zones.stations && (
        <div className="tr-stations">
          {zones.stations.map((s: any) => (
            <div key={s.place} className="tr-station">
              <div className="tr-st-head"><span className="tr-st-ic"><Icon name={s.icon || 'pin'} size={15} /></span><span><small>{s.place}</small><b>{s.stop}</b></span>{s.zone && <span className="tr-zone">{s.zone}</span>}</div>
              {s.lines?.length > 0 && <div className="tr-st-lines">{s.lines.map((l: string) => <Line key={l} id={l} />)}</div>}
              <p>{s.note}</p>
            </div>
          ))}
        </div>
      )}
      {zones.fine && <p className="tr-fine"><Icon name="info" size={14} /> {zones.fine}</p>}
    </div>
  );
}

function TicketCardArt({ badge, title, sub, price, per, color = '#408335' }: { badge: string; title: string; sub: string; price: string; per: string; color?: string }) {
  const cells = [1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1];
  return (
    <svg className="tr-ticket" viewBox="0 0 160 100" role="img" aria-label={title}>
      <rect x="1" y="1" width="158" height="98" rx="10" fill="#fff" stroke="#d0d7de" />
      <path d="M1 11a10 10 0 0 1 10-10h18v98H11A10 10 0 0 1 1 89Z" fill={color} />
      <text x="15" y="56" textAnchor="middle" fontSize="16" fontWeight="800" fontFamily="Arial, sans-serif" fill="#fff">{badge}</text>
      <text x="38" y="24" fontSize="10" fontWeight="700" fontFamily="Arial, sans-serif" fill="#24292f">{title}</text>
      <text x="38" y="37" fontSize="7.5" fontFamily="Arial, sans-serif" fill="#57606a">{sub}</text>
      <text x="38" y="78" fontSize="14" fontWeight="700" fontFamily="Arial, sans-serif" fill="#24292f">{price}</text>
      <text x="38" y="89" fontSize="7" fontFamily="Arial, sans-serif" fill="#57606a">{per}</text>
      <g transform="translate(112 48)">{cells.map((c, i) => c ? <rect key={i} x={(i % 5) * 7} y={Math.floor(i / 5) * 7} width="6" height="6" fill="#24292f" /> : null)}</g>
    </svg>
  );
}
const Cell = ({ v }: { v: string }) => (v === 'included' ? <span className="tr-inc"><Icon name="check" size={13} /> included</span> : <Rich>{v}</Rich>);

function TicketBody() {
  const t = trip.tickets;
  if (!t?.options?.length) return null;
  const primary = t.options.find((o: any) => o.id === t.recommend) || t.options[0];
  const secondary = t.options.find((o: any) => o.id !== primary.id);
  return (
    <div className="tr-dt">
      <div className="tr-dt-main">
        <TicketCardArt badge={primary.badge || 'P'} title={primary.name} sub={primary.sub || 'Recommended'} price={primary.price} per={primary.per || ''} color={primary.color || '#408335'} />
        <div>
          <div className="tr-pick"><span className="tr-best">{primary.tag || 'Best fit for this trip'}</span></div>
          <div className="tr-dt-price"><b>{primary.name}: {primary.price}</b> <span className="muted">· {primary.total} {primary.totalNote}</span></div>
          <ul className="tr-covers">{primary.covers.map((c: string) => <li key={c}><Icon name="check" size={14} /> {c}</li>)}</ul>
          <ul className="tr-catch">{primary.catch.map((c: string) => <li key={c}><Icon name="info" size={14} /> {c}</li>)}</ul>
        </div>
      </div>
      {t.why && <p className="tr-why"><Rich>{t.why}</Rich></p>}

      {t.sums?.length > 0 && (
        <>
          <div className="tr-sub">What each option costs, per person</div>
          <div className="tr-sums" role="table" aria-label="Ticket cost comparison">
            <div className="tr-sum head" role="row"><span role="columnheader" /><span role="columnheader">{primary.shortName || primary.name}</span><span role="columnheader">{secondary?.shortName || secondary?.name || 'Alternative'}</span></div>
            {t.sums.map((r: any) => <div key={r.what} role="row" className={'tr-sum' + (r.total ? ' total' : '')}><span role="cell">{r.what}</span><span role="cell"><Cell v={r.a ?? r.mvv} /></span><span role="cell"><Cell v={r.b ?? r.d} /></span></div>)}
            {t.extras?.length > 0 && (
              <>
                <div className="tr-sum gap" role="row"><span role="cell">Optional extras</span><span /><span /></div>
                {t.extras.map((r: any) => <div key={r.what} role="row" className="tr-sum extra"><span role="cell">{r.what}</span><span role="cell"><Cell v={r.a ?? r.mvv} /></span><span role="cell"><Cell v={r.b ?? r.d} /></span></div>)}
              </>
            )}
          </div>
          {(t.extrasNote || t.checked) && <p className="tr-why">{t.extrasNote}{t.checked ? ` Prices: ${t.checked}.` : ''}</p>}
        </>
      )}

      {t.buy?.length > 0 && (
        <>
          <div className="tr-sub">How to book or buy</div>
          <ol className="tr-buy">{t.buy.map((b: any) => <li key={b.when}><span className="tr-when">{b.when}</span><Md text={b.text} /></li>)}</ol>
        </>
      )}
      {t.notes?.length > 0 && <ul className="tr-notes">{t.notes.map((n: string) => <li key={n}><span className="tr-ic yellow sm"><Icon name="bulb" size={13} /></span><Md text={n} /></li>)}</ul>}

      {secondary && (
        <div className="tr-second">
          <TicketCardArt badge={secondary.badge || 'A'} title={secondary.name} sub={secondary.sub || 'Alternative'} price={secondary.price} per={secondary.per || ''} color={secondary.color || '#d6232a'} />
          <div>
            <div className="tr-dt-price"><span className="muted">Second choice · </span><b>{secondary.name}: {secondary.price}</b> <span className="muted">· {secondary.total} {secondary.totalNote}</span></div>
            <ul className="tr-covers">{secondary.covers.map((c: string) => <li key={c}><Icon name="check" size={14} /> {c}</li>)}</ul>
            <ul className="tr-catch">{secondary.catch.map((c: string) => <li key={c}><Icon name="info" size={14} /> {c}</li>)}</ul>
          </div>
        </div>
      )}

      {t.app && (
        <div className="tr-app">
          <Logo id={t.app.logo || 'train'} size={26} title={t.app.title} />
          <div>
            <b>{t.app.title}</b>
            <ul>{t.app.points.map((p: string) => <li key={p}><Md text={p} /></li>)}</ul>
          </div>
        </div>
      )}
    </div>
  );
}

function AirportBody({ airport }: { airport: any }) {
  return (
    <div className="tr-air">
      <p><Rich>{airport.note}</Rich></p>
      <ul>
        {airport.options.map((o: any) => (
          <li key={o.name} className={o.best ? 'best' : ''}>
            {o.logo ? <Logo id={o.logo} size={26} title={o.name} /> : <span className={'tr-ic ' + (o.tone || 'blue')}><Icon name={o.icon || 'bus'} size={15} /></span>}
            <span>{o.name}{o.best && <em className="tr-best">Best</em>}</span>
            <b><Rich>{o.price}</Rich></b>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RideBody({ ride }: { ride: any }) {
  return (
    <div className="tr-ride">
      <p>{ride.intro}</p>
      {ride.brands?.length > 0 && (
        <div className="tr-brands">
          {ride.brands.map((b: any) => (
            <div key={b.id} className="tr-brand">
              <div className="tr-brand-logo"><Logo id={b.logo || b.id} size={40} title={b.name} /></div>
              <div className="tr-brand-txt">
                <b>{b.name}</b><small>{b.what}</small>
                {(b.unlock || b.perMin) && <div className="tr-fees">{b.unlock && <span><small>{b.unlockLabel || 'Start'}</small>{b.unlock}</span>}{b.perMin && <span><small>{b.perMinLabel || 'Rate'}</small>{b.perMin}</span>}</div>}
                {b.note && <small className="tr-brand-note">{b.note}</small>}
              </div>
            </div>
          ))}
        </div>
      )}
      {ride.tip && <p className="tr-tip"><span className="tr-ic yellow"><Icon name="bulb" size={15} /></span><span><Rich>{ride.tip}</Rich></span></p>}
      {ride.rules?.length > 0 && <div className="tr-rules"><b>{ride.rulesTitle || 'Local rules'}</b><ul>{ride.rules.map((r: string) => <li key={r}><Rich>{r}</Rich></li>)}</ul></div>}
      {ride.extra?.length > 0 && <div className="tr-rules"><b>{ride.extraTitle || 'Good to know'}</b><ul>{ride.extra.map((r: string) => <li key={r}><Rich>{r}</Rich></li>)}</ul></div>}
    </div>
  );
}

type Sec = { id: string; title: string; sub: string; preview: ReactNode; body: () => ReactNode };

const RevealPanel = ({ open, children }: { open: boolean; children: ReactNode }) => (
  <AnimatePresence initial={false}>
    {open && <motion.div className="tr-panel" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }}><div className="tr-panel-in">{children}</div></motion.div>}
  </AnimatePresence>
);

export function GettingAround() {
  const ga = trip.gettingAround;
  const [open, setOpen] = useState<string[]>([]);
  if (!ga) return null;
  const flip = (id: string) => setOpen((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));
  const sections: Sec[] = [];
  if (ga.modes?.length) {
    sections.push({
      id: 'know', title: ga.modesTitle || 'Know the transport', sub: ga.modesSub || 'How to get around locally',
      preview: <span className="tr-prev">{ga.modes.slice(0, 6).map((m: any) => <Logo key={m.id} id={m.logo || m.id} size={20} />)}</span>,
      body: () => <KnowBody modes={ga.modes} />,
    });
  }
  if (ga.zones) {
    sections.push({
      id: 'zones', title: ga.zonesTitle || 'Zones and key stops', sub: ga.zonesSub || 'Areas, hubs, and passes',
      preview: <span className="tr-prev">{(ga.zones.previewLines || []).map((l: string) => <Line key={l} id={l} />)}</span>,
      body: () => <ZonesBody zones={ga.zones} />,
    });
  }
  if (trip.tickets?.options?.length) {
    sections.push({
      id: 'ticket', title: ga.ticketTitle || 'Passes and tickets', sub: ga.ticketSub || 'Best option for this trip',
      preview: <span className="tr-prev"><span className="tr-ic green sm"><Icon name="ticket" size={13} /></span></span>,
      body: () => <TicketBody />,
    });
  }
  if (ga.airport) {
    sections.push({
      id: 'airport', title: ga.airportTitle || 'Airport ↔ base', sub: ga.airportSub || 'Fastest and cheapest transfers',
      preview: <span className="tr-prev"><span className="tr-ic red sm"><Icon name="plane" size={13} /></span><Logo id={ga.airport.previewLogo || 'bus'} size={20} /></span>,
      body: () => <AirportBody airport={ga.airport} />,
    });
  }
  if (ga.ride) {
    sections.push({
      id: 'ride', title: ga.rideTitle || 'Rental cars, bikes, or scooters', sub: ga.rideSub || 'Rules, apps, and typical rates',
      preview: <span className="tr-prev">{(ga.ride.brands || []).slice(0, 4).map((b: any) => <Logo key={b.id} id={b.logo || b.id} size={20} />)}</span>,
      body: () => <RideBody ride={ga.ride} />,
    });
  }
  return (
    <div className="tr">
      <div className="tr-acc card lift">
        {sections.map((s) => (
          <div key={s.id} className={'tr-acc-row' + (open.includes(s.id) ? ' open' : '')}>
            <button className="tr-acc-btn" aria-expanded={open.includes(s.id)} onClick={() => flip(s.id)}>
              <span className="tr-head-txt"><b>{s.title}</b><small>{s.sub}</small></span>
              {s.preview}<Icon name="chevD" size={18} className="tr-chev" />
            </button>
            <RevealPanel open={open.includes(s.id)}>{s.body()}</RevealPanel>
          </div>
        ))}
      </div>
      {ga.save?.length > 0 && (
        <div className="tr-save card pad lift">
          <div className="tr-save-h"><span className="tr-ic green"><Icon name="cash" size={16} /></span> Save money</div>
          {ga.save.map((g: any) => (
            <div key={g.head} className="tr-save-g">
              <div className="tr-save-gh">{(g.logos || []).map((l: string) => <Logo key={l} id={l} size={20} />)}<b>{g.head}</b></div>
              <ul>{g.items.map((x: string) => <li key={x}><span className="tr-ic yellow sm"><Icon name="bulb" size={13} /></span><span><Rich>{x}</Rich></span></li>)}</ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
