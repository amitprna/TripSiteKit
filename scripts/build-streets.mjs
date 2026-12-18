// Street-level map context for every walk in data/geo.json: streets (with names), rivers, lakes, parks, rail.
// Writes public/geo/<area>.json and public/geo/index.json. Run: npm run streets
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';

const geo = JSON.parse(await readFile(new URL('../data/geo.json', import.meta.url), 'utf8'));
const UA = { 'user-agent': 'trip-site-kit-build/1.0' };
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const only = process.argv.slice(2);

async function overpass(query) {
  let last;
  for (let attempt = 0; attempt < 6; attempt++) {
    const url = OVERPASS[attempt % OVERPASS.length];
    try {
      const res = await fetch(url, { method: 'POST', headers: { ...UA, 'content-type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(query), signal: AbortSignal.timeout(90000) });
      if (res.ok) return res.json();
      last = new Error(`Overpass ${res.status} at ${url}`);
    } catch (e) { last = e; }
    await new Promise((r) => setTimeout(r, 2500 * (attempt + 1)));
  }
  throw last;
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

function windowFor(path, minHalf = 520, margin = 220) {
  const lats = path.map((p) => p[0]), lons = path.map((p) => p[1]);
  const cLat = (Math.min(...lats) + Math.max(...lats)) / 2, cLon = (Math.min(...lons) + Math.max(...lons)) / 2;
  const mLat = 111320, mLon = 111320 * Math.cos((cLat * Math.PI) / 180);
  const half = Math.max(minHalf, ((Math.max(...lats) - Math.min(...lats)) * mLat) / 2 + margin, ((Math.max(...lons) - Math.min(...lons)) * mLon) / 2 + margin);
  return { s: cLat - half / mLat, n: cLat + half / mLat, w: cLon - (half * 1.25) / mLon, e: cLon + (half * 1.25) / mLon, half };
}

const ROAD_CLASS = { motorway: 0, trunk: 0, primary: 0, secondary: 0, tertiary: 1, unclassified: 2, residential: 2, living_street: 2, pedestrian: 3, service: 4, footway: 4, path: 4, cycleway: 4, steps: 4 };

async function buildArea(id, path) {
  const b = windowFor(path);
  const big = b.half > 900;
  const bbox = `${b.s.toFixed(5)},${b.w.toFixed(5)},${b.n.toFixed(5)},${b.e.toFixed(5)}`;
  const roads = big ? 'motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian' : 'motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian|service|footway|path|cycleway';
  const q = `[out:json][timeout:80];(
    way["highway"~"^(${roads})$"](${bbox});
    way["waterway"~"^(river|canal|stream)$"](${bbox});
    way["natural"="water"](${bbox});
    way["leisure"~"^(park|garden)$"](${bbox}); way["landuse"~"^(grass|forest|recreation_ground|cemetery)$"](${bbox});
    way["railway"~"^(rail|light_rail|subway|tram)$"]["tunnel"!~"yes"](${bbox});
  );out geom;`;
  const j = await overpass(q);
  const out = { id, bbox: [b.s, b.w, b.n, b.e].map((v) => +v.toFixed(5)), roads: [], water: [], rivers: [], parks: [], rail: [] };
  const pts = (el, tol) => simplify(el.geometry.map((g) => [+g.lat.toFixed(5), +g.lon.toFixed(5)]), tol);
  for (const el of j.elements) {
    if (!el.geometry || el.geometry.length < 2) continue;
    const t = el.tags || {};
    if (t.highway) {
      if (t.access === 'private' || t.service === 'parking_aisle' || t.service === 'driveway') continue;
      const k = ROAD_CLASS[t.highway] ?? 4;
      const r = { k, p: pts(el, 0.000012) }; if (t.name && k <= 3) r.n = t.name; if (t.tunnel === 'yes') r.t = 1; if (t.bridge === 'yes') r.b = 1;
      out.roads.push(r);
    } else if (t.waterway) out.rivers.push({ k: t.waterway === 'river' ? 0 : t.waterway === 'canal' ? 1 : 2, p: pts(el, 0.00002), ...(t.name ? { n: t.name } : {}) });
    else if (t.natural === 'water') out.water.push(pts(el, 0.00002));
    else if (t.railway) out.rail.push(pts(el, 0.00002));
    else out.parks.push(pts(el, 0.00002));
  }
  await writeFile(new URL(`../public/geo/${id}.json`, import.meta.url), JSON.stringify(out));
  console.log(`${id}: ${out.roads.length} streets, ${out.water.length} water, ${out.parks.length} green`);
  return { id, bbox: out.bbox };
}

const areas = [
  ...Object.entries(geo.walks || {}).map(([k, w]) => [k, w.path]),
  ...Object.entries(geo.evenings || {}).filter(([, r]) => r.legs?.length === 1 && r.legs[0].mode === 'walk').map(([k, r]) => ['eve-' + k, r.legs[0].path]),
].filter(([id, p]) => p?.length > 1 && (!only.length || only.includes(id)));

await mkdir(new URL('../public/geo/', import.meta.url), { recursive: true });
for (const [id, path] of areas) {
  try { await buildArea(id, path); } catch (e) { console.warn(id, 'failed:', e.message); }
  await new Promise((r) => setTimeout(r, 1500));
}
const dir = new URL('../public/geo/', import.meta.url);
const index = [];
for (const f of (await readdir(dir)).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
  const a = JSON.parse(await readFile(new URL(f, dir), 'utf8')); index.push({ id: a.id, bbox: a.bbox });
}
await writeFile(new URL('index.json', dir), JSON.stringify(index));
console.log('index:', index.map((a) => a.id).join(', '));
