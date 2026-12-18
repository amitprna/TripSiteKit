import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useId, useMemo, useState } from 'react';
import { hm, km, type LatLon } from '../lib/data';
import { densify, makePlacer } from './maps';

// Street-level context, built by scripts/build-streets.mjs into public/geo/<area>.json.
interface Area {
  id: string; bbox: [number, number, number, number];
  roads: { k: number; p: LatLon[]; n?: string; t?: 1; b?: 1 }[]; rivers: { k: number; p: LatLon[]; n?: string }[];
  water: LatLon[][]; parks: LatLon[][]; rail: LatLon[][];
}
let indexP: Promise<{ id: string; bbox: [number, number, number, number] }[]> | null = null;
const areaP = new Map<string, Promise<Area | null>>();
const loadArea = (id: string) => {
  if (!areaP.has(id)) areaP.set(id, fetch(`/geo/${id}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  return areaP.get(id)!;
};

/** The area file for an explicit id, or the one whose box holds the middle of the path. */
export function useArea(id: string | undefined, path: LatLon[]) {
  const [area, setArea] = useState<Area | null>(null);
  const mid = path[Math.floor(path.length / 2)];
  useEffect(() => {
    let live = true;
    (async () => {
      let use = id;
      if (!use && mid) {
        indexP ||= fetch('/geo/index.json').then((r) => r.json()).catch(() => []);
        const idx = await indexP;
        use = idx.find((a) => mid[0] > a.bbox[0] && mid[0] < a.bbox[2] && mid[1] > a.bbox[1] && mid[1] < a.bbox[3])?.id;
      }
      const a = use ? await loadArea(use) : null;
      if (live) setArea(a);
    })();
    return () => { live = false; };
  }, [id, mid?.[0], mid?.[1]]);
  return area;
}

const ROAD_M = [16, 11, 7.5, 6, 2.6]; // drawn width in metres by class: main, secondary, residential, pedestrian, path
const RIVER_M = [42, 16, 5];

export interface StreetStop { id: string; name: string; lat: number; lon: number; kind?: string; num?: number }

export interface StreetMapProps {
  path: LatLon[]; area?: string; w?: number; h?: number; className?: string;
  start?: { name: string; icon?: string }; end?: { name: string; icon?: string };
  minutes?: number; meters?: number | null; stops?: StreetStop[]; active?: string; onStop?: (id: string) => void;
  /** Smallest half-width of the view in metres, so short walks still show the neighbourhood. */
  minHalf?: number;
}

export function StreetMap({ path, area: areaId, w = 820, h = 560, className = '', start, end, minutes, meters, stops = [], active, onStop, minHalf = 380 }: StreetMapProps) {
  const reduce = useReducedMotion();
  const uid = useId().replace(/:/g, '');
  const area = useArea(areaId, path);
  const M = useMemo(() => {
    const pts = [...path, ...stops.map((s) => [s.lat, s.lon] as LatLon)];
    const lats = pts.map((p) => p[0]), lons = pts.map((p) => p[1]);
    const lat0 = (Math.min(...lats) + Math.max(...lats)) / 2, lon0 = (Math.min(...lons) + Math.max(...lons)) / 2;
    const mLat = 111320, mLon = 111320 * Math.cos((lat0 * Math.PI) / 180);
    const spanX = (Math.max(...lons) - Math.min(...lons)) * mLon, spanY = (Math.max(...lats) - Math.min(...lats)) * mLat;
    const s = Math.min((w - 120) / Math.max(spanX, minHalf * 2 * (w / h)), (h - 110) / Math.max(spanY, minHalf * 2)); // px per metre
    const p = (ll: LatLon | { lat: number; lon: number }): [number, number] => {
      const la = Array.isArray(ll) ? ll[0] : ll.lat, lo = Array.isArray(ll) ? ll[1] : ll.lon;
      return [+(w / 2 + (lo - lon0) * mLon * s).toFixed(1), +(h / 2 + (lat0 - la) * mLat * s).toFixed(1)];
    };
    const xy = path.map(p);
    // Scale bar: a round distance about 110 px long.
    const nice = [50, 100, 200, 250, 500, 1000, 2000].find((m) => m * s > 90) || 2000;
    return { s, p, xy, nice };
  }, [path, stops, w, h, minHalf]);

  const line = (pts: LatLon[]) => pts.map((q, i) => { const [x, y] = M.p(q); return `${i ? 'L' : 'M'}${x},${y}`; }).join('');
  const ctx = useMemo(() => {
    if (!area) return null;
    const byK: string[][] = [[], [], [], [], []];
    const tunnels: string[] = [];
    for (const r of area.roads) (r.t ? tunnels : byK[Math.min(r.k, 4)]).push(line(r.p));
    // Street names along the longer named pieces; a name can repeat when far apart.
    const pxLen = (pp: LatLon[]) => { let t = 0; for (let i = 1; i < pp.length; i++) { const a = M.p(pp[i - 1]), b = M.p(pp[i]); t += Math.hypot(b[0] - a[0], b[1] - a[1]); } return t; };
    const labels: { id: string; d: string; n: string }[] = []; const mids: { n: string; xy: [number, number] }[] = [];
    area.roads.filter((r) => r.n && r.k <= 3 && !r.t).map((r) => ({ n: r.n!, pp: r.p, len: pxLen(r.p) }))
      .filter((x) => x.len > x.n.length * 6.2 + 12).sort((a, b) => a.n.length - b.n.length || b.len - a.len).sort((a, b) => b.len - a.len)
      .forEach(({ n, pp }, i) => {
        if (labels.length >= 22) return;
        let xy = pp.map(M.p); if (xy[xy.length - 1][0] < xy[0][0]) xy = xy.reverse();
        const mid = xy[Math.floor(xy.length / 2)];
        if (mid[0] < 40 || mid[0] > w - 40 || mid[1] < 24 || mid[1] > h - 24) return;
        if (mids.some((m) => Math.hypot(m.xy[0] - mid[0], m.xy[1] - mid[1]) < (m.n === n ? 260 : 64))) return;
        if (M.xy.some(([x, y]) => Math.hypot(x - mid[0], y - mid[1]) < 22)) return; // keep names off the walk itself
        mids.push({ n, xy: mid }); labels.push({ id: `${uid}s${i}`, d: xy.map((q, j) => `${j ? 'L' : 'M'}${q[0]},${q[1]}`).join(''), n });
      });
    return {
      roads: byK.map((a) => a.join('')), tunnels: tunnels.join(''),
      rivers: area.rivers.map((r) => ({ d: line(r.p), k: r.k, n: r.n })), water: area.water.map((r) => line(r) + 'Z'),
      parks: area.parks.map((r) => line(r) + 'Z'), rail: area.rail.map(line).join(''), labels,
    };
  }, [area, M]);

  const walkD = M.xy.map((q, i) => `${i ? 'L' : 'M'}${q[0]},${q[1]}`).join('');
  const L = useMemo(() => {
    // the walking line is an obstacle, so names and the time chip sit beside it, not on it
    const placer = makePlacer(densify(M.xy as [number, number][], 6), w, h);
    const S = M.xy[0], E = M.xy[M.xy.length - 1];
    const pins = stops.map((st, i) => { const xy = M.p(st); placer.reserve({ x: xy[0] - 13, y: xy[1] - 13, w: 26, h: 26 }); return { st, i, xy }; });
    placer.reserve({ x: S[0] - 10, y: S[1] - 10, w: 20, h: 20 }); placer.reserve({ x: E[0] - 10, y: E[1] - 10, w: 20, h: 20 });
    const tw = (t: string, size = 13) => t.length * size * 0.6 + 14;
    const sLab = start ? placer.place(S[0], S[1], tw(start.name, 14) + 18, 28, 12) : null;
    const eLab = end ? placer.place(E[0], E[1], tw(end.name, 14) + 18, 28, 12) : null;
    const mid = M.xy[Math.floor(M.xy.length / 2)];
    const chipText = [meters ? km(meters) : null, minutes ? `${hm(minutes)} walk` : null].filter(Boolean).join(' · ');
    const chip = chipText ? placer.place(mid[0], mid[1], tw(chipText, 12.5) + 20, 28, 18) : null;
    const labs = pins.map((x) => ({ ...x, b: placer.place(x.xy[0], x.xy[1], tw(x.st.name, 13.5), 22, 14) }));
    return { S, E, sLab, eLab, chip, chipText, labs };
  }, [M, stops, start, end, minutes, meters, w, h]);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={'street-map ' + className} role="img" aria-label={`Walking map${L.chipText ? ', ' + L.chipText : ''}`}>
      <defs>
        <mask id={uid + 'm'}><motion.path d={walkD} stroke="#fff" strokeWidth={24} fill="none" strokeLinecap="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.6, ease: 'easeInOut', delay: 0.2 }} /></mask>
        {ctx?.labels.map((l) => <path key={l.id} id={l.id} d={l.d} />)}
      </defs>
      <rect width={w} height={h} className="sm-land" />
      {ctx && (
        <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}>
          {ctx.parks.map((d, i) => <path key={'p' + i} d={d} className="sm-park" />)}
          {ctx.water.map((d, i) => <path key={'w' + i} d={d} className="sm-water" />)}
          {ctx.rivers.map((r, i) => <path key={'r' + i} d={r.d} className="sm-river" style={{ strokeWidth: Math.max(2, RIVER_M[r.k] * M.s) }} />)}
          <path d={ctx.tunnels} className="sm-road tunnel" style={{ strokeWidth: Math.max(1, 6 * M.s) }} />
          {[4, 3, 2, 1, 0].map((k) => <path key={'c' + k} d={ctx.roads[k]} className={'sm-case k' + k} style={{ strokeWidth: Math.max(k === 4 ? 1 : 2.2, ROAD_M[k] * M.s + 1.6) }} />)}
          {[4, 3, 2, 1, 0].map((k) => <path key={'k' + k} d={ctx.roads[k]} className={'sm-road k' + k} style={{ strokeWidth: Math.max(k === 4 ? 0.8 : 1.4, ROAD_M[k] * M.s) }} />)}
          <path d={ctx.rail} className="sm-rail" />
          {ctx.labels.map((l) => <text key={l.id} className="sm-street"><textPath href={'#' + l.id} startOffset="50%" textAnchor="middle">{l.n}</textPath></text>)}
        </motion.g>
      )}
      <path d={walkD} className="sm-walk-casing" />
      <path d={walkD} className="sm-walk" mask={`url(#${uid}m)`} />
      {L.chip && (
        <g className="sm-chip">
          <rect x={L.chip.x} y={L.chip.y} width={L.chip.w} height={L.chip.h} rx={14} />
          <text x={L.chip.x + L.chip.w / 2} y={L.chip.y + 18.5} textAnchor="middle">{L.chipText}</text>
        </g>
      )}
      {L.labs.map(({ st, i, xy, b }) => (
        <g key={st.id} className={'sm-stop' + (active === st.id ? ' on' : '') + (st.kind === 'station' ? ' station' : '')} onClick={() => onStop?.(st.id)}>
          <circle cx={xy[0]} cy={xy[1]} r={st.kind === 'station' ? 8 : 12} />
          {st.kind !== 'station' && <text x={xy[0]} y={xy[1] + 4.3} textAnchor="middle" className="sm-num">{st.num ?? i}</text>}
          <text x={b.x + 4} y={b.y + 15} className="sm-name">{st.name}</text>
        </g>
      ))}
      {start && L.sLab && <g className="sm-end"><circle cx={L.S[0]} cy={L.S[1]} r={8} /><rect x={L.sLab.x} y={L.sLab.y} width={L.sLab.w} height={L.sLab.h} rx={8} /><text x={L.sLab.x + 9} y={L.sLab.y + 18.5}>{start.name}</text></g>}
      {end && L.eLab && <g className="sm-end"><circle cx={L.E[0]} cy={L.E[1]} r={8} /><rect x={L.eLab.x} y={L.eLab.y} width={L.eLab.w} height={L.eLab.h} rx={8} /><text x={L.eLab.x + 9} y={L.eLab.y + 18.5}>{end.name}</text></g>}
      <g className="sm-scale" transform={`translate(18, ${h - 22})`}>
        <path d={`M0,-6V0H${(M.nice * M.s).toFixed(1)}V-6`} />
        <text x={(M.nice * M.s) / 2} y={-10} textAnchor="middle">{M.nice >= 1000 ? `${M.nice / 1000} km` : `${M.nice} m`}</text>
      </g>
      <g className="sm-north" transform={`translate(${w - 26}, 30)`}><path d="M0,-12 L6,6 L0,2 L-6,6Z" /><text y={22} textAnchor="middle">N</text></g>
      {!area && <text x={w - 16} y={h - 14} textAnchor="end" className="sm-loading">Loading streets…</text>}
    </svg>
  );
}
