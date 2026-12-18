// Builds regional driving map data for every weekend option with kind === "drive" in data/trip.json,
// storing each under geo.regions[option.id]. Run: npm run region
import { readFile, writeFile } from 'node:fs/promises';

const trip = JSON.parse(await readFile(new URL('../data/trip.json', import.meta.url), 'utf8'));
const geoUrl = new URL('../data/geo.json', import.meta.url);
const geo = JSON.parse(await readFile(geoUrl, 'utf8'));
const UA = { 'user-agent': 'trip-site-kit-build/1.0' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function decode(str, precision = 5) {
  let i = 0, lat = 0, lon = 0; const out = []; const f = 10 ** precision;
  while (i < str.length) {
    for (const k of [0, 1]) {
      let shift = 0, result = 0, b;
      do { b = str.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (k === 0) lat += d; else lon += d;
    }
    out.push([+(lat / f).toFixed(5), +(lon / f).toFixed(5)]);
  }
  return out;
}
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); let max = 0, idx = -1;
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i]; const dx = bx - ax, dy = by - ay;
      const t = dx || dy ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))) : 0;
      const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      if (d > max) { max = d; idx = i; }
    }
    if (max > tol) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
async function drive(points, tol) {
  const coords = points.map((p) => `${p.lon},${p.lat}`).join(';');
  const r = await fetch(`https://routing.openstreetmap.de/routed-car/route/v1/driving/${coords}?overview=full&geometries=polyline`, { headers: UA }).then((x) => x.json());
  const rt = r.routes[0];
  return { km: Math.round(rt.distance / 1000), minutes: Math.round(rt.duration / 60), path: simplify(decode(rt.geometry), tol) };
}

const hotel = trip.trip.places.hotel;
const driveOpts = (trip.weekend?.options || []).filter((o) => o.kind === 'drive');
if (!driveOpts.length) { console.log('No drive weekend options in data/trip.json.'); process.exit(0); }

geo.regions = geo.regions || {};
for (const opt of driveOpts) {
  const S = Object.fromEntries(opt.stops.map((s) => [s.id, s]));
  const baseStop = opt.stops.find((s) => s.kind === 'base') || opt.stops[0];
  const out = { drive: null, roads: [], lakes: [], cable: [] };
  if (hotel && baseStop) {
    try { out.drive = await drive([hotel, baseStop], 0.004); console.log(`${opt.id} approach: ${out.drive.km} km`); await sleep(1200); } catch (e) { console.warn(opt.id, 'approach skipped:', e.message); }
  }
  const roadLegs = opt.roads?.length ? opt.roads : [opt.stops.map((s) => s.id)];
  for (const leg of roadLegs) {
    try {
      const r = await drive(leg.map((id) => S[id]).filter(Boolean), 0.0008);
      out.roads.push({ ids: leg, km: r.km, minutes: r.minutes, path: r.path });
      console.log(`${opt.id}: ${leg.join(' → ')} (${r.km} km, ${r.minutes} min)`);
      await sleep(1200);
    } catch (e) { console.warn(opt.id, leg, 'skipped:', e.message); }
  }
  out.cable = (opt.cable || []).map((leg) => leg.map((id) => [S[id].lat, S[id].lon]));
  geo.regions[opt.id] = out;
}
await writeFile(geoUrl, JSON.stringify(geo));
console.log('Wrote drive regions to data/geo.json');
