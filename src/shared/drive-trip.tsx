import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useMemo, useState, type KeyboardEvent } from 'react';
import { fitProjector, geo, linePath, smoothPath, useGeoContext, type LatLon, type WeekendOption } from '../lib/data';
import { useWide } from './common';
import { Icon } from './Icon';
import { densify, makePlacer } from './maps';
import { Md, Rich } from './rich';
import { Reveal, Timeline } from './widgets';

type Stop = { id: string; name: string; lat: number; lon: number; kind?: string; from?: string; time?: string; note?: string; cost?: string; webcam?: string; photo?: string; zoom?: boolean; short?: string };
type Region = { drive: { km: number; minutes: number; path: LatLon[] } | null; roads: { ids: string[]; path: LatLon[] }[]; lakes: { name: string; rings: LatLon[][] }[]; cable: LatLon[][] };
type Pt = [number, number];
const shortName = (st: Stop) => st.short || st.name.split(',')[0].replace(' (optional)', '');

function RegionMap({ o, active, onStop, w, h }: { o: WeekendOption; active?: string; onStop: (id: string) => void; w: number; h: number }) {
  const reduce = useReducedMotion();
  useGeoContext();
  const region = geo.regions?.[o.id] as Region | undefined;
  const peaksList = o.peaks || [];
  const lakeLabels = o.lakeLabels || {};
  const stops = o.stops as Stop[];
  const L = useMemo(() => {
    const roadPaths = region?.roads || [];
    const lakePaths = region?.lakes || [];
    const cablePaths = region?.cable || [];
    const pts: LatLon[] = [...stops.map((s) => [s.lat, s.lon] as LatLon), ...lakePaths.flatMap((l) => l.rings.flat()), ...peaksList.map((p) => p.ll)];
    if (!pts.length) return null;
    const proj = fitProjector(pts, w, h, [46, 70, 40, 70]);
    const roads = roadPaths.length ? roadPaths.map((r) => r.path.map((q) => proj.p(q))) : [stops.map((s) => proj.p(s))];
    const cable = cablePaths.map((c) => c.map((q) => proj.p(q)));
    const placer = makePlacer([...roads.flatMap((r) => densify(r, 8)), ...cable.flatMap((c) => densify(c, 8))], w, h);
    let n = 0;
    const marks = stops.map((s) => ({ s, xy: proj.p(s), num: s.kind ? null : ++n }));
    const zoomed = marks.filter((m) => m.s.zoom);
    const iw = Math.min(270, w * 0.36), ih = 176, ix = 14, iy = h - ih - 14;
    let inset: null | { x: number; y: number; w: number; h: number; from: Pt; line: Pt[]; items: { m: (typeof marks)[number]; xy: Pt }[] } = null;
    if (zoomed.length > 1) {
      const ip = fitProjector(zoomed.map((m) => [m.s.lat, m.s.lon] as LatLon), iw, ih, [44, 110, 26, 34]);
      const at = (ll: LatLon | Stop): Pt => { const q = ip.p(ll as any); return [q[0] + ix, q[1] + iy]; };
      const cx = zoomed.reduce((a, m) => a + m.xy[0], 0) / zoomed.length, cy = zoomed.reduce((a, m) => a + m.xy[1], 0) / zoomed.length;
      inset = { x: ix, y: iy, w: iw, h: ih, from: [cx, cy], line: (cablePaths[0] || []).map((q) => at(q)), items: zoomed.map((m) => ({ m, xy: at(m.s) })) };
      placer.reserve({ x: ix, y: iy, w: iw, h: ih });
      placer.reserve({ x: cx - 22, y: cy - 22, w: 44, h: 44 });
    }
    marks.forEach((m) => placer.reserve({ x: m.xy[0] - 13, y: m.xy[1] - 13, w: 26, h: 26 }));
    const tw = (t: string, size: number) => t.length * size * 0.6 + 8;
    const labels = marks.filter((m) => !inset || !m.s.zoom).map((m) => { const t = shortName(m.s); return { ...m, t, b: placer.place(m.xy[0], m.xy[1], tw(t, 13), 20, 14)! }; });
    const peaks = peaksList.map((p) => ({ ...p, xy: proj.p(p.ll) })).filter((p) => !inset || !(p.xy[0] < inset.x + inset.w + 10 && p.xy[1] > inset.y - 10));
    const lakes = lakePaths.map((l) => ({ name: lakeLabels[l.name]?.name || l.name, d: l.rings.map((r) => linePath(r.map((q) => proj.p(q))) + 'Z').join(''), at: lakeLabels[l.name]?.ll ? proj.p(lakeLabels[l.name].ll) : null }));
    return { roads, cable, labels, peaks, inset, lakes };
  }, [region, stops, peaksList, w, h]);
  if (!L) return null;
  const dot = (m: { s: Stop; num: number | null }, xy: Pt) => (
    <>
      <circle cx={xy[0]} cy={xy[1]} r={active === m.s.id ? 13 : 11} className="rm-dot" />
      {m.num ? <text x={xy[0]} y={xy[1] + 4.5} textAnchor="middle" className="rm-num">{m.num}</text>
        : <svg x={xy[0] - 7} y={xy[1] - 7} width={14} height={14} viewBox="0 0 24 24" className="rm-ic" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d={m.s.kind === 'base' ? 'M3 18V7m0 7h18v4M3 11h7a2 2 0 0 1 2 2v1m0-3h6a3 3 0 0 1 3 3' : 'M12 5v14M5 12h14'} /></svg>}
    </>
  );
  const stopProps = (m: { s: Stop }) => ({
    className: 'rm-stop' + (m.s.kind ? ' ' + m.s.kind : '') + (active === m.s.id ? ' on' : ''), onClick: () => onStop(m.s.id), role: 'button', tabIndex: 0,
    'aria-label': m.s.name, onKeyDown: (e: KeyboardEvent<SVGGElement>) => { if (e.key === 'Enter') onStop(m.s.id); },
  });
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="region-map" role="img" aria-label={`Map of stops for ${o.name}`}>
      <rect width={w} height={h} className="map-land" />
      {L.lakes.map((l) => <g key={l.name}><path d={l.d} className="map-lake" />{l.at && <text x={l.at[0]} y={l.at[1]} textAnchor="middle" className="rm-lake">{l.name}</text>}</g>)}
      {L.peaks.map((p) => (
        <g key={p.n} className="rm-peak"><path d={`M${p.xy[0] - 9},${p.xy[1] + 6} L${p.xy[0]},${p.xy[1] - 9} L${p.xy[0] + 9},${p.xy[1] + 6}Z`} /><path d={`M${p.xy[0] - 3.4},${p.xy[1] - 3.4} L${p.xy[0]},${p.xy[1] - 9} L${p.xy[0] + 3.4},${p.xy[1] - 3.4}Z`} className="snow" /><text x={p.xy[0]} y={p.xy[1] + 19} textAnchor="middle">{p.n} <tspan>{p.m}</tspan></text></g>
      ))}
      {L.roads.map((r, i) => (
        <g key={i}><path d={smoothPath(r, 0.3)} className="rm-road-casing" /><motion.path d={smoothPath(r, 0.3)} className="rm-road" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, delay: reduce ? 0 : i * 0.25, ease: 'easeInOut' }} /></g>
      ))}
      {!L.inset && L.cable.map((c, i) => <path key={'c' + i} d={linePath(c)} className="rm-cable" />)}
      {L.inset && <><circle cx={L.inset.from[0]} cy={L.inset.from[1]} r={19} className="rm-zoom-ring" /><path d={linePath([[L.inset.from[0] - 15, L.inset.from[1] + 12], [L.inset.x + L.inset.w, L.inset.y + 22]])} className="rm-zoom-tie" /></>}
      {L.labels.map((m) => (
        <g key={m.s.id} {...stopProps(m)}>{dot(m, m.xy)}<text x={m.b.x + 3} y={m.b.y + 14.5} className="rm-label">{m.t}</text></g>
      ))}
      {L.inset && (
        <g className="rm-inset">
          <rect x={L.inset.x} y={L.inset.y} width={L.inset.w} height={L.inset.h} rx={12} />
          <text x={L.inset.x + 12} y={L.inset.y + 20} className="rm-inset-t">{o.insetLabel || 'Close-up'}</text>
          <path d={linePath(L.inset.line)} className="rm-cable" />
          {L.inset.items.map(({ m, xy }) => <g key={m.s.id} {...stopProps(m)}>{dot(m, xy)}<text x={xy[0] + 17} y={xy[1] + 4.5} className="rm-label">{shortName(m.s)}</text></g>)}
        </g>
      )}
      <g className="rm-key" transform={`translate(${w - (L.cable.length ? 196 : 96)} 22)`}>
        <path d="M0 0h26" className="rm-road" /><text x="32" y="4">Road</text>
        {L.cable.length > 0 && <><path d="M78 0h26" className="rm-cable" /><text x="110" y="4">Cable car</text></>}
      </g>
    </svg>
  );
}

function PlaceList({ stops, active, setActive }: { stops: Stop[]; active?: string; setActive: (id: string) => void }) {
  let n = 0;
  return (
    <ol className="stop-list place-list card">
      {stops.map((st) => {
        const num = st.kind ? null : ++n; const on = active === st.id;
        return (
          <li key={st.id} className={on ? 'on' : ''}>
            <button onClick={() => setActive(st.id)} aria-expanded={on}>
              <span className={'sl-num' + (num ? '' : ' station')}>{num ?? <Icon name={st.kind === 'base' ? 'bed2' : 'plus'} size={13} />}</span>
              <span className="sl-name">{st.name}{st.from && <small>{st.from}</small>}</span>
              {st.time ? <span className="sl-mins">{st.time}</span> : null}
            </button>
            <AnimatePresence initial={false}>
              {on && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="sl-more">
                  {st.photo && <img src={st.photo} alt={st.name} className="sl-photo" loading="lazy" decoding="async" referrerPolicy="no-referrer" />}
                  {st.note && <p className="sl-note"><Rich>{st.note}</Rich></p>}
                  <div className="pl-facts">
                    {st.cost && <span className="pl-cost"><Icon name="cash" size={13} /> <Rich>{st.cost}</Rich></span>}
                    {st.webcam && <WebcamLink url={st.webcam} />}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </li>
        );
      })}
    </ol>
  );
}

export function WebcamLink({ url, name = 'Live webcam' }: { url: string; name?: string }) {
  return <a className="webcam-link" href={url} target="_blank" rel="noopener"><span className="wc-dot" aria-hidden /> {name} <Icon name="ext" size={12} /></a>;
}

const Ticks = ({ items, icon, tone }: { items: string[]; icon: string; tone: string }) => (
  <ul className="dt-ticks">{items.map((x) => <li key={x}><span className={'tr-ic sm ' + tone}><Icon name={icon} size={13} /></span><span><Rich>{x}</Rich></span></li>)}</ul>
);

export function DriveTrip({ o }: { o: WeekendOption }) {
  const [active, setActive] = useState<string>();
  const wide = useWide(800);
  const flip = (id: string) => setActive((a) => (a === id ? undefined : id));
  return (
    <>
      <Reveal><h2 className="sec-title">{o.mapTitle || `🗺️ Stops on the ${o.name} drive`}</h2></Reveal>
      {o.walkWhy && <p className="walk-why"><Rich>{o.walkWhy}</Rich></p>}
      <div className="walk-wrap">
        <Reveal className="card map-card lift">
          <RegionMap o={o} active={active} onStop={flip} w={wide ? 960 : 640} h={wide ? 640 : 620} />
          {o.driveFacts && <div className="map-facts"><span><Icon name="car" size={14} /> {o.driveFacts}</span><span><Icon name="pin" size={14} /> Tap a number for photo and details</span></div>}
        </Reveal>
        <PlaceList stops={o.stops as Stop[]} active={active} setActive={flip} />
      </div>

      {o.days && o.days.length > 0 && (
        <>
          <Reveal><h2 className="sec-title">🕒 Hour by hour</h2></Reveal>
          <div className="dt-days">
            {o.days.map((d) => (
              <Reveal key={d.date} className="card pad lift">
                <div className="kicker">{d.date}</div>
                <div className="ft-title">{d.title}</div>
                {d.note && <p className="muted small dt-daynote">{d.note}</p>}
                <Timeline items={d.items} />
              </Reveal>
            ))}
          </div>
        </>
      )}

      {o.budget && o.budget.length > 0 && (
        <>
          <Reveal><h2 className="sec-title">💶 What it costs</h2></Reveal>
          <Reveal className="card pad lift">
            <div className="tr-sums dt-budget" role="table" aria-label="Trip cost breakdown">
              <div className="tr-sum head" role="row"><span role="columnheader" /><span role="columnheader">{o.groupLabel || 'Group'}</span><span role="columnheader">Each</span></div>
              {o.budget.map((b) => <div key={b.what} role="row" className={'tr-sum' + (b.sum ? ' total' : '')}><span role="cell">{b.what}</span><span role="cell">{b.total}</span><span role="cell">{b.each}</span></div>)}
            </div>
            {o.budgetNote && <p className="tr-why">{o.budgetNote}</p>}
          </Reveal>
        </>
      )}

      {(o.open?.length || o.closed?.length) && (
        <>
          <Reveal><h2 className="sec-title">{o.seasonTitle || '📅 Seasonal notes'}</h2></Reveal>
          <div className="dt-open">
            {o.open && <Reveal className="card pad lift"><div className="sec-title first">Open</div><Ticks items={o.open} icon="check" tone="green" /></Reveal>}
            <Reveal className="card pad lift">
              {o.closed && <><div className="sec-title first">Closed / watch out</div><Ticks items={o.closed} icon="x" tone="" /></>}
              {o.skip && o.skip.length > 0 && <><div className="sec-title first dt-skip">Skip: pricey</div><Ticks items={o.skip} icon="cash" tone="amber" /></>}
            </Reveal>
          </div>
        </>
      )}

      {o.van && o.van.length > 0 && (
        <>
          <Reveal><h2 className="sec-title">{o.vehicleTitle || '🚗 Driving and car rental'}</h2></Reveal>
          <Reveal className="card pad lift"><ul className="dt-list">{o.van.map((x) => <li key={x}><Md text={x} /></li>)}</ul></Reveal>
        </>
      )}

      {o.tips && o.tips.length > 0 && (
        <>
          <Reveal><h2 className="sec-title">💡 Keeping it smooth</h2></Reveal>
          <Reveal className="card pad lift"><ul className="tr-notes">{o.tips.map((x) => <li key={x}><span className="tr-ic yellow sm"><Icon name="bulb" size={13} /></span><span><Rich>{x}</Rich></span></li>)}</ul></Reveal>
        </>
      )}

      {o.webcams && o.webcams.length > 0 && (
        <>
          <Reveal><h2 className="sec-title">📷 Live webcams</h2></Reveal>
          <Reveal className="card pad lift">
            <p className="mk-intro">Check the weather the evening before and again in the morning before setting out.</p>
            <div className="webcam-row">{o.webcams.map((c) => <WebcamLink key={c.url} url={c.url} name={c.name} />)}</div>
          </Reveal>
        </>
      )}
    </>
  );
}
