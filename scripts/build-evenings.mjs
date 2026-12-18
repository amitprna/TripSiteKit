// Routes from the hotel to each evening idea in data/trip.json, saved into data/geo.json as `evenings`.
// Close places get a foot walk (OSM foot router); farther places get a car/bus route. Run: npm run evenings
import { readFile, writeFile } from 'node:fs/promises';

const trip = JSON.parse(await readFile(new URL('../data/trip.json', import.meta.url), 'utf8'));
const geoUrl = new URL('../data/geo.json', import.meta.url);
const geo = JSON.parse(await readFile(geoUrl, 'utf8'));
const UA = { 'user-agent': 'trip-site-kit-build/1.0' };
const WALK_KM = 2.2;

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
const km = (a, b) => Math.hypot((a.lat - b.lat) * 111.32, (a.lon - b.lon) * 111.32 * Math.cos((a.lat * Math.PI) / 180));

async function route(profile, a, b) {
  const host = profile === 'foot' ? 'https://routing.openstreetmap.de/routed-foot/route/v1/foot' : 'https://routing.openstreetmap.de/routed-car/route/v1/driving';
  const r = await fetch(`${host}/${a.lon},${a.lat};${b.lon},${b.lat}?overview=full&geometries=polyline`, { headers: UA }).then((x) => x.json());
  const rt = r.routes[0];
  return { minutes: Math.round(rt.duration / 60), meters: Math.round(rt.distance), path: simplify(decode(rt.geometry), 0.00003) };
}

const hotel = trip.trip.places.hotel;
const evenings = {};
const ids = [...new Set((trip.days || []).map((d) => d.evening).filter(Boolean))];
for (const id of ids) {
  const p = trip.places?.[id];
  if (!p) continue;
  try {
    const isWalk = km(hotel, p) <= WALK_KM;
    const r = await route(isWalk ? 'foot' : 'car', hotel, p);
    const legs = [{
      mode: isWalk ? 'walk' : 'car', line: isWalk ? null : 'Drive / bus', towards: p.name,
      from: { name: hotel.name, lat: hotel.lat, lon: hotel.lon, time: '' },
      to: { name: p.name, lat: p.lat, lon: p.lon, time: '' },
      stops: [], minutes: r.minutes, meters: r.meters, path: r.path,
    }];
    evenings[id] = { name: 'evening-' + id, legs };
    console.log(id.padEnd(18), isWalk ? 'walk' : 'drive', r.minutes + ' min');
  } catch (e) { console.warn(id, 'skipped:', e.message); }
  await new Promise((r) => setTimeout(r, 1200));
}
geo.evenings = evenings;
await writeFile(geoUrl, JSON.stringify(geo));
console.log('Wrote evenings to data/geo.json');
