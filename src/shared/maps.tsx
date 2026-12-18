import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useMemo } from 'react';
import {
  artUrl, CITY_LABELS, fitProjector, geo, hasArt, useGeoContext, hasBadge, hm, lineColor, linePath, nearestStop, smoothPath, trip,
  type LatLon, type Place, type Route, type Leg, type ExStop,
} from '../lib/data';
import { trainPosition } from '../lib/live';
import { ICON_PATHS } from './Icon';
import { StreetMap } from './street';

type Pt = [number, number];
interface Box { x: number; y: number; w: number; h: number }
const textW = (s: string, size = 13) => s.length * size * 0.62 + 8;

export function densify(pts: Pt[], step = 7): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[i + 1]; const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / step));
    for (let k = 0; k < n; k++) out.push([x1 + ((x2 - x1) * k) / n, y1 + ((y2 - y1) * k) / n]);
  }
  if (pts.length) out.push(pts[pts.length - 1]);
  return out;
}

export function makePlacer(obstacles: Pt[], w: number, h: number, inset: [number, number, number, number] = [0, 0, 0, 0]) {
  const boxes: Box[] = [];
  const ptHits = (b: Box) => { let n = 0; for (const [x, y] of obstacles) if (x > b.x - 4 && x < b.x + b.w + 4 && y > b.y - 4 && y < b.y + b.h + 4) n++; return n; };
  const boxHits = (b: Box) => boxes.reduce((n, o) => n + (b.x < o.x + o.w + 3 && b.x + b.w + 3 > o.x && b.y < o.y + o.h + 3 && b.y + b.h + 3 > o.y ? 1 : 0), 0);
  const outside = (b: Box) => (b.x < 8 + inset[3] * 0.85 || b.y < 6 + inset[0] * 0.85 || b.x + b.w > w - 10 - inset[1] * 0.85 || b.y + b.h > h - 6 - inset[2] * 0.85 ? 1 : 0);
  return {
    reserve(b: Box) { boxes.push(b); },
    fits(b: Box) { return boxHits(b) === 0 && !outside(b); },
    score(b: Box) { return ptHits(b) * 4 + boxHits(b) * 30 + outside(b) * 200; },
    place(x: number, y: number, bw: number, bh: number, gap = 12, optional = false): Box | null {
      const c: Pt[] = [];
      for (const r of [gap, gap * 2.2, gap * 3.6, gap * 5.2]) c.push([x + r, y - bh / 2], [x - r - bw, y - bh / 2], [x - bw / 2, y - r - bh], [x - bw / 2, y + r], [x + r * 0.7, y - r * 0.7 - bh], [x - r * 0.7 - bw, y - r * 0.7 - bh], [x + r * 0.7, y + r * 0.7], [x - r * 0.7 - bw, y + r * 0.7]);
      let best: Box = { x: c[0][0], y: c[0][1], w: bw, h: bh }, score = Infinity;
      c.forEach(([cx, cy], i) => { const b = { x: cx, y: cy, w: bw, h: bh }; const s = ptHits(b) * 4 + boxHits(b) * 90 + outside(b) * 200 + i * 0.35; if (s < score) { score = s; best = b; } });
      if (optional && score >= 90) return null;
      boxes.push(best); return best;
    },
  };
}

function Label({ b, text, className = 'map-label', size = 13 }: { b: Box; text: string; className?: string; size?: number }) {
  return <text x={b.x + 3} y={b.y + b.h / 2 + size * 0.36} className={className}>{text}</text>;
}
function Chip({ b, text, className = '' }: { b: Box; text: string; className?: string }) {
  return (
    <g className={'chip-g ' + className}>
      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={b.h / 2} className="map-chip" />
      <text x={b.x + b.w / 2} y={b.y + b.h / 2 + 4.3} textAnchor="middle" className="map-chip-text">{text}</text>
    </g>
  );
}

function matchesPlace(name: string, p?: Place) {
  if (!p) return false;
  const lo = name.toLowerCase();
  return (p.name && lo.includes(p.name.split(',')[0].toLowerCase())) || (p.address && lo.includes(p.address.split(',')[0].toLowerCase()));
}

function endpoint(name: string) {
  const { hotel, office, airport } = trip.trip.places;
  if (matchesPlace(name, hotel) || /\bhotel\b/i.test(name)) return { art: hotel?.art || 'hotel', label: 'Hotel' };
  if (office && (matchesPlace(name, office) || /\boffice\b/i.test(name))) return { art: office.art || 'office', label: 'Office' };
  if (matchesPlace(name, airport) || /airport|flughafen/i.test(name)) return { art: airport?.art || 'airport', label: 'Airport' };
  return { art: null as string | null, label: name };
}

function walkEnd(name: string) {
  const ep = endpoint(name);
  return ep.art ? ep.label : name;
}

export const legLabel = (l: Leg) => (l.mode === 'walk' ? `Walk ${l.minutes} min${l.meters ? ` (${(l.meters / 1000).toFixed(1)} km)` : ''}` : `${l.line || l.mode} ${l.minutes} min`);

export interface CityMapProps {
  route: Route; highlight?: (Place & { id?: string }) | null; w?: number; h?: number; className?: string;
  focus?: number | 'eve' | null; artSize?: number; animateKey?: string; showArt?: boolean;
  live?: { approach?: string; arrival: number; label: string } | null;
  endArt?: string | null;
  inset?: [number, number, number, number];
}

export function CityMap(props: CityMapProps) {
  const { route, focus = null, w = 800, h = 560, className = '' } = props;
  const leg = typeof focus === 'number' ? route.legs[focus] : null;
  const walk = leg?.mode === 'walk' && leg.path.length > 1 ? leg : null;
  return (
    <AnimatePresence mode="wait" initial={false}>
      {walk ? (
        <motion.div key={'walk' + focus} initial={{ opacity: 0, scale: 1.02 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
          <StreetMap path={walk.path} w={w} h={h} className={className} start={{ name: walkEnd(walk.from.name) }} end={{ name: walkEnd(walk.to.name) }} minutes={walk.minutes} meters={walk.meters} />
        </motion.div>
      ) : (
        <motion.div key="route" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
          <CityRoute {...props} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function CityRoute({ route, highlight, w = 800, h = 560, className = '', focus = null, artSize = 92, animateKey, showArt = true, live, inset = [0, 0, 0, 0], endArt }: CityMapProps) {
  const reduce = useReducedMotion();
  const geoReady = useGeoContext();
  const approach = live?.approach ? geo.approach?.[live.approach] : undefined;
  const L = useMemo(() => {
    const pts: LatLon[] = route.legs.flatMap((l) => (l.path.length ? l.path : ([[l.from.lat, l.from.lon], [l.to.lat, l.to.lon]] as LatLon[])));
    if (highlight) pts.push([highlight.lat, highlight.lon]);
    const proj = fitProjector(pts, w, h, [artSize + 34 + inset[0], 80 + inset[1], 60 + inset[2], 80 + inset[3]]);
    const legs = route.legs.map((l) => {
      const xy = (l.path.length ? l.path : ([[l.from.lat, l.from.lon], [l.to.lat, l.to.lon]] as LatLon[])).map((q) => proj.p(q));
      return { leg: l, xy, d: l.mode === 'walk' ? linePath(xy) : smoothPath(xy, 0.4), color: lineColor(l.line), stops: l.stops.map((s) => ({ s, xy: proj.p(s) })) };
    });
    const appXY = approach ? approach.path.map((q) => proj.p(q)) : [];
    const obstacles: Pt[] = [...legs.flatMap((g) => densify(g.xy)), ...densify(appXY)];
    const placer = makePlacer(obstacles, w, h, inset);
    const first = route.legs[0].from, last = route.legs[route.legs.length - 1].to;
    const S = { ...endpoint(first.name), xy: proj.p(first), time: first.time }, E = { ...endpoint(last.name), xy: proj.p(last), time: last.time };
    if (endArt && !E.art) E.art = endArt;
    placer.reserve({ x: S.xy[0] - 8, y: S.xy[1] - 8, w: 16, h: 16 }); placer.reserve({ x: E.xy[0] - 8, y: E.xy[1] - 8, w: 16, h: 16 });
    const eveXY: Pt | null = highlight ? proj.p(highlight) : null;
    if (eveXY) placer.reserve({ x: eveXY[0] - 8, y: eveXY[1] - 8, w: 16, h: 16 });
    const dist = (b: Box, q: Pt) => Math.hypot(b.x + b.w / 2 - q[0], b.y + b.h / 2 - q[1]);
    const placeGroup = (pt: Pt, gw: number, gh: number, gap: number, avoid: Pt[]): Box => {
      const [px, py] = pt;
      const cands: Box[] = [];
      for (const g of [gap, gap * 2.2, gap * 4]) cands.push(
        { x: px - gw / 2, y: py + g, w: gw, h: gh }, { x: px - gw / 2, y: py - gh - g, w: gw, h: gh },
        { x: px + g, y: py - gh / 2, w: gw, h: gh }, { x: px - gw - g, y: py - gh / 2, w: gw, h: gh },
        { x: px + g * 0.7, y: py + g * 0.7, w: gw, h: gh }, { x: px - gw - g * 0.7, y: py + g * 0.7, w: gw, h: gh },
        { x: px + g * 0.7, y: py - gh - g * 0.7, w: gw, h: gh }, { x: px - gw - g * 0.7, y: py - gh - g * 0.7, w: gw, h: gh });
      let best = cands[0], bestS = Infinity;
      cands.forEach((b, i) => { const sc = placer.score(b) + (placer.fits(b) ? 0 : 1000) + i * 0.4 - avoid.reduce((a, q) => a + Math.min(dist(b, q), 400) * 0.06, 0); if (sc < bestS) { bestS = sc; best = b; } });
      placer.reserve(best); return best;
    };
    const groupSize = (label: string, hasPic: boolean) => ({ gw: Math.max(hasPic ? artSize : 0, textW(label, 15) + 4, 60), gh: (hasPic ? artSize + 4 : 0) + 36 });
    const sPic = showArt && hasArt(S.art), ePic = showArt && hasArt(E.art);
    const sz1 = groupSize(S.label, sPic), sz2 = groupSize(E.label, ePic);
    const sG = placeGroup(S.xy, sz1.gw, sz1.gh, 12, eveXY ? [eveXY] : []);
    const eG = placeGroup(E.xy, sz2.gw, sz2.gh, 12, [...(eveXY ? [eveXY] : []), [sG.x + sG.w / 2, sG.y + sG.h / 2] as Pt]);
    const unit = (g: Box, pic: boolean) => ({ g, art: pic ? { x: g.x + (g.w - artSize) / 2, y: g.y, w: artSize, h: artSize } : null, ty: g.y + (pic ? artSize + 4 : 0) });
    const sU = unit(sG, sPic), eU = unit(eG, ePic);
    const stations = legs.filter((g) => g.leg.mode !== 'walk').flatMap((g) => [
      { name: g.leg.from.name, xy: g.xy[0], color: g.color }, { name: g.leg.to.name, xy: g.xy[g.xy.length - 1], color: g.color },
    ]).filter((s) => Math.hypot(s.xy[0] - S.xy[0], s.xy[1] - S.xy[1]) > 4 && Math.hypot(s.xy[0] - E.xy[0], s.xy[1] - E.xy[1]) > 4);
    stations.forEach((s) => placer.reserve({ x: s.xy[0] - 8, y: s.xy[1] - 8, w: 16, h: 16 }));
    const stLabels = stations.map((s) => ({ ...s, b: placer.place(s.xy[0], s.xy[1], textW(s.name, 13), 18, 11)! }));
    const chips = legs.map((g) => {
      const mid = g.xy[Math.floor(g.xy.length / 2)]; const t = legLabel(g.leg);
      const walk = g.leg.mode === 'walk';
      return { t, b: placer.place(mid[0], mid[1], textW(t, 12) + 10, 24, 14, walk), walk };
    }).filter((c): c is { t: string; b: Box; walk: boolean } => !!c.b);
    let hl: null | { xy: Pt; stop: Pt; g: Box; art: Box; size: number } = null;
    if (highlight && eveXY) {
      const ride = route.legs.find((l) => l.mode !== 'walk');
      const st = ride ? nearestStop(ride, highlight) : null;
      const size = Math.round(artSize * 0.62);
      const gw = Math.max(size, textW(highlight.name.split(',')[0], 12.5) + 4), gh = size + 34;
      const g = placeGroup(eveXY, gw, gh, 26, [[sG.x + sG.w / 2, sG.y + sG.h / 2], [eG.x + eG.w / 2, eG.y + eG.h / 2]]);
      hl = { xy: eveXY, stop: st ? proj.p(st) : eveXY, g, size, art: { x: g.x + (g.w - size) / 2, y: g.y, w: size, h: size } };
    }
    const districts = CITY_LABELS.map((c) => ({ ...c, xy: proj.p(c) })).filter((c) => c.xy[0] > 30 && c.xy[0] < w - 30 && c.xy[1] > 24 && c.xy[1] < h - 24)
      .filter((c) => { const tw = textW(c.name, 11); const b = { x: c.xy[0] - tw / 2, y: c.xy[1] - 8, w: tw, h: 16 }; const ok = placer.fits(b) && !obstacles.some(([x, y]) => x > b.x - 6 && x < b.x + b.w + 6 && y > b.y - 6 && y < b.y + b.h + 6); if (ok) placer.reserve(b); return ok; });
    let vb = `0 0 ${w} ${h}`;
    const fpts = focus === 'eve' && hl ? [hl.xy, hl.stop, [hl.art.x, hl.art.y] as Pt, [hl.art.x + hl.art.w, hl.art.y + hl.art.h] as Pt] : typeof focus === 'number' ? legs[focus]?.xy : null;
    if (fpts?.length) {
      const xs = fpts.map((p) => p[0]), ys = fpts.map((p) => p[1]);
      let bw = Math.max(...xs) - Math.min(...xs) + 200, bh = Math.max(...ys) - Math.min(...ys) + 200;
      const r = w / h; if (bw / bh > r) bh = bw / r; else bw = bh * r; bw = Math.max(bw, w * 0.36); bh = bw / r;
      const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
      vb = `${(cx - bw / 2).toFixed(0)} ${(cy - bh / 2).toFixed(0)} ${bw.toFixed(0)} ${bh.toFixed(0)}`;
    }
    return { proj, legs, appXY, S, E, sU, eU, stLabels, chips, hl, districts, vb, placer };
  }, [route, highlight, w, h, artSize, focus, approach, showArt, inset.join(), endArt]);

  const k = animateKey || route.name;
  const roadsD = useMemo(() => {
    const r1: string[] = [], r2: string[] = [];
    for (const r of geo.roads || []) (r.k === 1 ? r1 : r2).push(linePath(r.p.map(L.proj.p)));
    return { r1: r1.join(''), r2: r2.join('') };
  }, [L.proj, geoReady]);

  let liveDot: null | { xy: Pt; text: string; lab?: Box } = null;
  if (live && L.appXY.length > 1) {
    const pos = trainPosition(live.approach, live.arrival);
    if (pos) {
      const pts = L.appXY; const lens = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])); const total = lens.reduce((a, b) => a + b, 0);
      let target = pos.frac * total, i = 0; while (i < lens.length - 1 && target > lens[i]) { target -= lens[i]; i++; }
      const t = lens[i] ? Math.min(1, target / lens[i]) : 0; const xy: Pt = [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t];
      const text = pos.stopsAway > 0 ? `Live · ${pos.stopsAway} ${pos.stopsAway === 1 ? 'stop' : 'stops'} away · ${live.label}` : `Live · arriving · ${live.label}`;
      const tw = textW(text, 12), th = 18;
      const cands: Box[] = [[16, -th - 6], [-tw - 16, -th - 6], [16, 8], [-tw - 16, 8], [-tw / 2, -th - 18], [-tw / 2, 16]].map(([dx, dy]) => ({ x: xy[0] + dx, y: xy[1] + dy, w: tw, h: th }));
      liveDot = { xy, text, lab: cands.find((b) => L.placer.fits(b)) || cands.find((b) => b.x > 10 && b.x + b.w < w - 10) || cands[1] };
    }
  }
  const art = (key: string | null | undefined) => (showArt && hasArt(key) ? artUrl(key) : null);
  const appLine = approach?.line || 'S2';
  const rivers = geo.rivers || geo.isar || [];

  return (
    <motion.svg viewBox={`0 0 ${w} ${h}`} animate={{ viewBox: L.vb }} transition={{ type: 'spring', damping: 30, stiffness: 140 }} className={'city-map ' + className} role="img" aria-label={`Route from ${L.S.label} to ${L.E.label}`}>
      <rect x={-w} y={-h} width={w * 3} height={h * 3} className="map-land" />
      <g className="map-context">
        {(geo.parks || []).map((p) => <path key={p.name} className="map-park" d={linePath(p.ring.map(L.proj.p)) + 'Z'} />)}
        <path d={roadsD.r2} className="map-road minor" /><path d={roadsD.r1} className="map-road major" />
        {rivers.map((l, i) => <path key={i} className="map-water-line" d={smoothPath(l.map(L.proj.p), 0.3)} />)}
        {L.districts.map((c) => <text key={c.name} x={c.xy[0]} y={c.xy[1] + 4} textAnchor="middle" className={'map-district ' + c.kind}>{c.name}</text>)}
      </g>
      {L.appXY.length > 1 && <path d={smoothPath(L.appXY, 0.4)} className="approach-line" style={{ stroke: lineColor(appLine) }} />}
      {L.hl && <motion.path key={k + 'hl'} className="map-detour" d={linePath([L.hl.stop, L.hl.xy])} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: reduce ? 0 : 1.6, duration: 0.6 }} />}
      {L.legs.map((g, i) => (
        <g key={k + i} className={'leg ' + (g.leg.mode === 'walk' ? 'leg-walk' : 'leg-ride') + (typeof focus === 'number' && focus !== i ? ' dim' : '') + (focus === i ? ' on' : '')}>
          <path d={g.d} className="leg-casing" />
          <motion.path d={g.d} className="leg-line" style={{ stroke: g.color }} initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }}
            transition={{ duration: g.leg.mode === 'walk' ? 0.6 : 1.3, delay: reduce ? 0 : i * 0.55, ease: 'easeInOut' }} />
          {g.leg.line?.startsWith('S8') && <motion.path d={g.d} className="leg-core" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.3, delay: reduce ? 0 : i * 0.55 }} />}
          {g.stops.map(({ s, xy }) => <circle key={s.name} cx={xy[0]} cy={xy[1]} r={3} className="stop" style={{ stroke: g.color }} />)}
        </g>
      ))}
      {L.stLabels.map((s) => (
        <g key={s.name + s.xy[0]}><circle cx={s.xy[0]} cy={s.xy[1]} r={6.5} className="station" style={{ stroke: s.color }} /><Label b={s.b} text={s.name} /></g>
      ))}
      {L.chips.map((c, i) => <Chip key={'c' + i} b={c.b} text={c.t} className={c.walk ? 'walk' : 'ride'} />)}
      {liveDot && (
        <g className="live-train">
          <circle cx={liveDot.xy[0]} cy={liveDot.xy[1]} r={12} className="live-ring" />
          <circle cx={liveDot.xy[0]} cy={liveDot.xy[1]} r={6} className="live-core" style={{ fill: lineColor(appLine) }} />
          <text x={liveDot.lab!.x + 3} y={liveDot.lab!.y + 13} className="map-label live-text">{liveDot.text}</text>
        </g>
      )}
      {[{ p: L.S, u: L.sU }, { p: L.E, u: L.eU }].map(({ p, u }, i) => {
        const cx = u.g.x + u.g.w / 2;
        const near: Pt = [Math.min(Math.max(p.xy[0], u.g.x), u.g.x + u.g.w), Math.min(Math.max(p.xy[1], u.g.y), u.g.y + u.g.h)];
        return (
          <g key={'ep' + i} className="endpoint">
            {Math.hypot(near[0] - p.xy[0], near[1] - p.xy[1]) > 14 && <path d={linePath([p.xy, near])} className="ep-tie" />}
            {u.art && art(p.art) && <image href={art(p.art)!} x={u.art.x} y={u.art.y} width={u.art.w} height={u.art.h} className="map-art" />}
            <circle cx={p.xy[0]} cy={p.xy[1]} r={7} className="pin-dot" />
            <text x={cx} y={u.ty + 15} textAnchor="middle" className="map-label strong">{p.label}</text>
            <text x={cx} y={u.ty + 31} textAnchor="middle" className="map-label sub">{p.time}</text>
          </g>
        );
      })}
      {L.hl && highlight && (
        <motion.g className="suggestion" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduce ? 0 : 1.9 }}>
          <path d={linePath([L.hl.xy, [Math.min(Math.max(L.hl.xy[0], L.hl.g.x), L.hl.g.x + L.hl.g.w), Math.min(Math.max(L.hl.xy[1], L.hl.g.y), L.hl.g.y + L.hl.g.h)]])} className="leader" />
          <circle cx={L.hl.xy[0]} cy={L.hl.xy[1]} r={5} className="hl-dot" />
          {art(highlight.art) && <image href={art(highlight.art)!} x={L.hl.art.x} y={L.hl.art.y} width={L.hl.art.w} height={L.hl.art.h} className="map-art faint" />}
          <text x={L.hl.g.x + L.hl.g.w / 2} y={L.hl.g.y + L.hl.size + 14} textAnchor="middle" className="map-label hl-label">{highlight.name.split(',')[0]}</text>
          <text x={L.hl.g.x + L.hl.g.w / 2} y={L.hl.g.y + L.hl.size + 28} textAnchor="middle" className="map-label sub">Evening idea</text>
        </motion.g>
      )}
    </motion.svg>
  );
}

// ---------- region / options map ----------
export interface MapOption { id: string; name: string; lat: number; lon: number; art?: string | null; travel: string; mins?: number; mode?: string; country?: string }
export const HUB = trip.trip.hub;
const MODE_ICON: Record<string, string> = { car: 'car', bus: 'bus', train: 'train', night: 'moon', 'train-bus': 'bus', 'train-ferry': 'ship', 'sbahn-bus': 'train' };
const shortTime = (o: MapOption) => (o.mins ? hm(o.mins) : o.travel);

function SvgIcon({ name, x, y, size = 13, className = '' }: { name: string; x: number; y: number; size?: number; className?: string }) {
  return <svg x={x} y={y} width={size} height={size} viewBox="0 0 24 24" className={'svg-ic ' + className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d={ICON_PATHS[name] || ICON_PATHS.pin} /></svg>;
}

export function OptionsMap({ options, pick, selected, onSelect, w = 820, h = 600, className = '', badge = 62, region = 'weekend' }:
  { options: MapOption[]; pick?: string; selected?: string; onSelect?: (id: string) => void; w?: number; h?: number; className?: string; badge?: number; region?: 'weekend' | 'daytrips' }) {
  const reduce = useReducedMotion();
  const geoReady = useGeoContext();
  const sel = selected || pick;
  const homeCountry = trip.map?.homeCountry || trip.trip.country;
  const L = useMemo(() => {
    const pts: LatLon[] = [[HUB.lat, HUB.lon], ...options.map((o) => [o.lat, o.lon] as LatLon)];
    const proj = fitProjector(pts, w, h, [badge + 40, 110, 50, 110]);
    const H = proj.p(HUB);
    const items = options.map((o) => {
      const P = proj.p(o); const dx = P[0] - H[0], dy = P[1] - H[1]; const len = Math.hypot(dx, dy) || 1;
      const bend = Math.min(30, len * 0.15);
      const c: Pt = [(H[0] + P[0]) / 2 - (dy / len) * bend, (H[1] + P[1]) / 2 + (dx / len) * bend];
      const at = (t: number): Pt => [(1 - t) ** 2 * H[0] + 2 * (1 - t) * t * c[0] + t * t * P[0], (1 - t) ** 2 * H[1] + 2 * (1 - t) * t * c[1] + t * t * P[1]];
      return { o, P, len, at, curve: `M${H[0]},${H[1]}Q${c[0]},${c[1]} ${P[0]},${P[1]}`, curvePts: Array.from({ length: 30 }, (_, i) => at(i / 29)) };
    });
    const placer = makePlacer(items.flatMap((it) => it.curvePts), w, h);
    placer.reserve({ x: H[0] - 12, y: H[1] - 12, w: 24, h: 24 });
    placer.reserve({ x: w - 60, y: 16, w: 44, h: 52 });
    const shapes = (geo.countries || []).map((c) => c.rings.map((r) => r.map((q) => proj.p(q))));
    const inRings = (pt: Pt, rings: Pt[][]) => rings.some((r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c; } return c; });
    const countryAt = (pt: Pt) => shapes.find((rings) => inRings(pt, rings)) || null;
    items.forEach((it) => placer.reserve({ x: it.P[0] - 9, y: it.P[1] - 9, w: 18, h: 18 }));
    const hubLab = placer.place(H[0], H[1], textW(HUB.name, 15), 22, 8)!;
    const countryCores = trip.map?.countryCores || {};
    const placed = items.map((it) => {
      const size = it.o.id === sel ? Math.round(badge * 1.25) : badge;
      const has = hasBadge(it.o.art);
      const [px, py] = it.P, g = 13;
      const cands: Box[] = [
        { x: px - size / 2, y: py - size - g, w: size, h: size }, { x: px - size / 2, y: py + g, w: size, h: size },
        { x: px + g, y: py - size / 2, w: size, h: size }, { x: px - size - g, y: py - size / 2, w: size, h: size },
        { x: px + g * 0.6, y: py - size - g * 0.6, w: size, h: size }, { x: px - size - g * 0.6, y: py - size - g * 0.6, w: size, h: size },
        { x: px + g * 0.6, y: py + g * 0.6, w: size, h: size }, { x: px - size - g * 0.6, y: py + g * 0.6, w: size, h: size },
      ];
      const named = it.o.country ? (geo.countries || []).findIndex((c) => c.name === it.o.country) : -1;
      const home = named >= 0 ? shapes[named] : countryAt(it.P);
      const inside = (b: Box) => !home || [[0.5, 0.5], [0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85], [0.5, 0.1], [0.5, 0.9], [0.1, 0.5], [0.9, 0.5]].every(([fx, fy]) => inRings([b.x + b.w * fx, b.y + b.h * fy], home));
      const core = it.o.country && countryCores[it.o.country] ? proj.p(countryCores[it.o.country]) : null;
      if (core) cands.sort((a, b) => Math.hypot(a.x + a.w / 2 - core[0], a.y + a.h / 2 - core[1]) - Math.hypot(b.x + b.w / 2 - core[0], b.y + b.h / 2 - core[1]));
      let art: Box | null = null; let leader = false;
      if (has) {
        const far = cands.map((b) => ({ ...b, x: b.x + Math.sign(b.x + b.w / 2 - px) * g * 1.6, y: b.y + Math.sign(b.y + b.h / 2 - py) * g * 1.6 }));
        const centreIn = (b: Box) => !home || inRings([b.x + b.w / 2, b.y + b.h / 2], home);
        const ok = cands.find((b) => placer.fits(b) && inside(b)) || far.find((b) => placer.fits(b) && inside(b))
          || [...cands, ...far].find((b) => placer.fits(b) && centreIn(b)) || cands.find((b) => placer.fits(b));
        if (ok) { placer.reserve(ok); art = ok; } else { art = placer.place(it.P[0], it.P[1], size, size, 8); leader = true; }
      }
      return { ...it, art, size, leader };
    });
    const labels = placed.map((it) => {
      const tw = textW(it.o.name, 12.5);
      const under: Box = { x: it.P[0] - tw / 2, y: it.P[1] + 11, w: tw, h: 17 };
      if (placer.fits(under)) { placer.reserve(under); return { id: it.o.id, b: under }; }
      return { id: it.o.id, b: placer.place(it.P[0], it.P[1], tw, 17, 10)! };
    });
    const chips = placed.map((it) => {
      const t = shortTime(it.o); const cw = textW(t, 10.5) + 18;
      for (const f of [0.55, 0.45, 0.65, 0.35]) {
        const m = it.at(f); const b = { x: m[0] - cw / 2, y: m[1] - 10, w: cw, h: 20 };
        if (it.len > cw + 50 && placer.fits(b)) { placer.reserve(b); return { id: it.o.id, b, t, icon: MODE_ICON[it.o.mode || ''] || 'train' }; }
      }
      return null;
    });
    const countries = (geo.countries || []).map((c) => ({ name: c.name, d: c.rings.map((r) => linePath(r.map(proj.p)) + 'Z').join('') }));
    const dtReg = trip.map?.dayTripRegion;
    const isDayTrips = region === 'daytrips';
    const spotsHere: Record<string, LatLon> = (isDayTrips ? dtReg?.spots : trip.map?.countrySpots) || {};
    const cLabels = Object.entries(spotsHere).map(([n, ll]) => ({ n, xy: proj.p(ll) })).filter((c) => c.xy[0] > 60 && c.xy[0] < w - 60 && c.xy[1] > 30 && c.xy[1] < h - 20)
      .filter((c) => { const tw = textW(c.n, 11) * 1.3; const b = { x: c.xy[0] - tw / 2, y: c.xy[1] - 9, w: tw, h: 16 }; if (!isDayTrips && !placer.fits(b)) return false; placer.reserve(b); return true; });
    const towns = isDayTrips && dtReg?.towns ? dtReg.towns.map((t) => ({ n: t.n, xy: proj.p(t.ll) })).filter((t) => t.xy[0] > 20 && t.xy[0] < w - 80 && t.xy[1] > 20 && t.xy[1] < h - 20)
      .filter((t) => { const b = { x: t.xy[0] + 6, y: t.xy[1] - 8, w: textW(t.n, 11), h: 15 }; if (!placer.fits(b)) return false; placer.reserve(b); return true; }) : [];
    const peaks = isDayTrips && dtReg?.peaks ? dtReg.peaks.map((ll) => proj.p(ll)).filter(([x, y]) => x > 10 && x < w - 10 && y > 10 && y < h - 10) : [];
    const peaksLabel = peaks.length > 2 ? peaks[Math.floor(peaks.length / 2)] : null;
    return { proj, H, placed, labels, chips, countries, cLabels, hubLab, towns, peaks, peaksLabel, peaksText: dtReg?.peaksLabel || '' };
  }, [options, w, h, pick, sel, badge, geoReady, region]);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={'options-map ' + className} role="img" aria-label={`Trip options from ${HUB.name}`}>
      <rect width={w} height={h} className="map-sea" />
      <g className="map-context">
        {L.countries.map((c) => <path key={'f' + c.name} d={c.d} className={'country-fill' + (c.name === homeCountry ? ' home' : '')} />)}
        {L.countries.map((c) => <path key={c.name} d={c.d} className="country-line" />)}
        {(geo.lakes || []).map((l) => l.rings.map((r, i) => <path key={l.name + i} d={linePath(r.map(L.proj.p))} className="map-lake" />))}
        {L.cLabels.map((c) => <text key={c.n} x={c.xy[0]} y={c.xy[1]} textAnchor="middle" className="map-country">{c.n}</text>)}
        {L.peaks.map(([x, y], i) => <path key={'a' + i} d={`M${x - 9},${y + 6} L${x},${y - 8} L${x + 9},${y + 6}Z`} className="map-peak" />)}
        {L.peaksLabel && L.peaksText && <text x={L.peaksLabel[0]} y={L.peaksLabel[1] + 24} textAnchor="middle" className="map-country alps">{L.peaksText}</text>}
        {L.towns.map((t) => <g key={t.n} className="map-town"><circle cx={t.xy[0]} cy={t.xy[1]} r={2.6} /><text x={t.xy[0] + 6} y={t.xy[1] + 4}>{t.n}</text></g>)}
      </g>
      <g className="compass" transform={`translate(${w - 38},44)`}>
        <circle r={16} className="compass-ring" /><path d="M0,-11 L4,0 L0,11 L-4,0Z" className="compass-needle" /><path d="M0,-11 L4,0 L-4,0Z" className="compass-north" />
      </g>
      {L.placed.map((it, i) => (
        <g key={it.o.id} className={'opt' + (it.o.id === sel ? ' on' : '')} onClick={() => onSelect?.(it.o.id)} style={{ cursor: onSelect ? 'pointer' : 'default' }}>
          <path d={it.curve} className="spoke-hit" />
          <motion.path d={it.curve} className="spoke-line" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, delay: reduce ? 0 : 0.1 + i * 0.08 }} />
        </g>
      ))}
      {L.chips.map((c) => c && (
        <g key={'t' + c.id} className={'time-chip' + (c.id === sel ? ' on' : '')} onClick={() => onSelect?.(c.id)}>
          <rect x={c.b.x} y={c.b.y} width={c.b.w} height={c.b.h} rx={10} />
          <SvgIcon name={c.icon} x={c.b.x + 6} y={c.b.y + 3.5} size={13} />
          <text x={c.b.x + 22} y={c.b.y + 14}>{c.t}</text>
        </g>
      ))}
      {L.placed.map((it) => {
        const on = it.o.id === sel;
        return (
          <g key={'b' + it.o.id} className={'opt-badge' + (on ? ' on' : '')} onClick={() => onSelect?.(it.o.id)} style={{ cursor: onSelect ? 'pointer' : 'default' }}>
            {it.art && it.leader && <path d={linePath([it.P, [it.art.x + it.art.w / 2, it.art.y + it.art.h / 2]])} className="leader" />}
            {it.art && <image href={artUrl(it.o.art, 'badge')!} x={it.art.x} y={it.art.y} width={it.art.w} height={it.art.h} className="badge-img" />}
            <circle cx={it.P[0]} cy={it.P[1]} r={on ? 8 : 6} className="opt-dot" />
          </g>
        );
      })}
      {L.labels.map((l) => {
        const it = L.placed.find((x) => x.o.id === l.id)!;
        const noChip = !L.chips.find((c) => c?.id === l.id);
        return (
          <text key={'l' + l.id} x={l.b.x + l.b.w / 2} y={l.b.y + 13} textAnchor="middle" className={'opt-name' + (l.id === sel ? ' on' : '')} onClick={() => onSelect?.(l.id)}>
            {it.o.name}{noChip && <tspan x={l.b.x + l.b.w / 2} dy={15} className="opt-time">{shortTime(it.o)}</tspan>}
          </text>
        );
      })}
      <g className="hub">
        <circle cx={L.H[0]} cy={L.H[1]} r={8} className="hub-dot" />
        <text x={L.hubLab.x + 3} y={L.hubLab.y + 16} className="map-label hub-label">{HUB.name}</text>
      </g>
    </svg>
  );
}

export function WalkMap({ stops, walkKey, w = 900, h = 600, className = '', active, onStop }: { stops: ExStop[]; walkKey: string; w?: number; h?: number; className?: string; active?: string; onStop?: (id: string) => void }) {
  useGeoContext();
  const walk = geo.walks?.[walkKey];
  const path: LatLon[] = walk?.path?.length ? walk.path : stops.map((s) => [s.lat, s.lon]);
  let n = 0;
  const numbered = stops.map((s) => ({ ...s, num: s.kind === 'station' ? undefined : ++n }));
  return <StreetMap path={path} area={walkKey} w={w} h={h} className={'walk-map ' + className} stops={numbered} active={active} onStop={onStop} minutes={walk?.minutes} meters={walk?.meters} minHalf={300} />;
}
