// Builds data/geo.json for ANY destination in the world from data/trip.json:
// - Airport <-> hotel drive/bus routes (FOSSGIS car router)
// - Walking routes for every day trip excursion and walking weekend option (FOSSGIS foot router)
// - Country outlines around the trip's coordinates (Natural Earth world-atlas)
// - City context layers: rivers, parks, major roads around the base hub (OpenStreetMap Overpass)
// Run whenever you change coordinates or add trips: npm run geo
import { readFile, writeFile } from 'node:fs/promises';

const trip = JSON.parse(await readFile(new URL('../data/trip.json', import.meta.url), 'utf8'));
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

async function osrm(profile, points, tol = 0.0001) {
  const coords = points.map((p) => `${p.lon},${p.lat}`).join(';');
  const host = profile === 'foot' ? 'https://routing.openstreetmap.de/routed-foot/route/v1/foot' : 'https://routing.openstreetmap.de/routed-car/route/v1/driving';
  const r = await fetch(`${host}/${coords}?overview=full&geometries=polyline`, { headers: UA, signal: AbortSignal.timeout(30000) }).then((x) => x.json());
  const rt = r.routes?.[0];
  if (!rt) throw new Error('No OSRM route');
  return { minutes: Math.round(rt.duration / 60), meters: Math.round(rt.distance), path: simplify(decode(rt.geometry), tol) };
}

const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
async function overpass(query) {
  let last;
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const res = await fetch(OVERPASS[attempt % OVERPASS.length], { method: 'POST', headers: { ...UA, 'content-type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(query), signal: AbortSignal.timeout(70000) });
      if (res.ok) return res.json();
      last = new Error('Overpass ' + res.status);
    } catch (e) { last = e; }
    await sleep(2000 * (attempt + 1));
  }
  throw last;
}

function waysToLines(elements, tol) {
  const lines = [];
  for (const el of elements) {
    const ways = el.type === 'way' ? [el] : (el.members || []).filter((m) => m.type === 'way' && m.geometry);
    for (const w of ways) lines.push(simplify(w.geometry.map((g) => [+g.lat.toFixed(5), +g.lon.toFixed(5)]), tol));
  }
  return lines.filter((l) => l.length > 1);
}

const { hotel, airport, office } = trip.trip.places;
const routes = {};
const makeDriveRoute = async (name, lineLabel, from, to, depTime = '') => {
  const r = await osrm('car', [from, to], 0.0005);
  return {
    name,
    legs: [{
      mode: 'bus', line: lineLabel, towards: to.name,
      from: { name: from.name, lat: from.lat, lon: from.lon, time: depTime, platform: null },
      to: { name: to.name, lat: to.lat, lon: to.lon, time: '' },
      stops: [], minutes: r.minutes, meters: r.meters, path: r.path,
    }],
  };
};

// Arrival / departure routes referenced by bases
const routeIds = new Set();
for (const b of trip.bases || []) {
  if (b.arrivalRoute) routeIds.add(b.arrivalRoute);
  if (b.departureRoute) routeIds.add(b.departureRoute);
}
if (airport && hotel) {
  let arrRoute = null, depRoute = null;
  for (const id of routeIds) {
    try {
      if (id.toLowerCase().includes('dep')) {
        depRoute ||= await makeDriveRoute(id, 'Airport transfer', hotel, airport);
        routes[id] = { ...depRoute, name: id };
      } else {
        arrRoute ||= await makeDriveRoute(id, 'Airport transfer', airport, hotel);
        routes[id] = { ...arrRoute, name: id };
      }
      console.log('route', id, routes[id].legs[0].minutes + ' min');
    } catch (e) { console.warn('route', id, 'skipped:', e.message); }
  }
}
if (office && hotel) {
  try {
    routes.commuteAm = await makeDriveRoute('commute-am', 'Commute', hotel, office, '08:00');
    routes.commutePm = await makeDriveRoute('commute-pm', 'Commute', office, hotel, '17:30');
    console.log('commute built');
  } catch (e) { console.warn('commute skipped:', e.message); }
}

// Walks for excursions and walking weekend options
const walks = {};
for (const ex of trip.excursions || []) {
  try {
    const pts = ex.walkOrder.map((id) => ex.stops.find((s) => s.id === id)).filter(Boolean);
    if (pts.length > 1) { walks[ex.id] = await osrm('foot', pts, 0.00003); console.log(`walk ${ex.id}: ${walks[ex.id].minutes} min`); await sleep(1000); }
  } catch (e) { console.warn(`walk ${ex.id} skipped:`, e.message); }
}
for (const o of trip.weekend?.options || []) {
  if (o.kind === 'drive' || !o.stops?.length) continue;
  try {
    walks['wk-' + o.id] = await osrm('foot', o.stops, 0.00003);
    console.log(`walk wk-${o.id}: ${walks['wk-' + o.id].minutes} min`);
    await sleep(1000);
  } catch (e) { console.warn(`walk wk-${o.id} skipped:`, e.message); }
}

// Country outlines around all trip coordinates (Natural Earth via world-atlas)
const allPts = [
  [trip.trip.hub.lat, trip.trip.hub.lon],
  ...(trip.dayTrips || []).map((d) => [d.lat, d.lon]),
  ...(trip.weekend?.options || []).map((o) => [o.lat, o.lon]),
];
const minLat = Math.min(...allPts.map((p) => p[0])) - 4;
const maxLat = Math.max(...allPts.map((p) => p[0])) + 4;
const minLon = Math.min(...allPts.map((p) => p[1])) - 6;
const maxLon = Math.max(...allPts.map((p) => p[1])) + 6;

let countries = [];
try {
  const { feature } = await import('topojson-client');
  const topo = JSON.parse(await readFile(new URL('../node_modules/world-atlas/countries-50m.json', import.meta.url), 'utf8'));
  const fc = feature(topo, topo.objects.countries);
  for (const f of fc.features) {
    const name = f.properties?.name; if (!name || !f.geometry) continue;
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    const rings = polys.map((poly) => simplify(poly[0].map(([lo, la]) => [+la.toFixed(3), +lo.toFixed(3)]), 0.015))
      .filter((r) => r.length > 3 && r.some(([la, lo]) => la > minLat && la < maxLat && lo > minLon && lo < maxLon));
    if (rings.length) countries.push({ name, rings });
  }
  console.log('countries:', countries.map((c) => c.name).join(', '));
} catch (e) { console.warn('Countries skipped:', e.message); }

// Base city context: rivers, parks, major roads within ~15 km of hub
let rivers = [], parks = [], lakes = [], roads = [];
const { lat, lon } = trip.trip.hub;
const bbox = `${(lat - 0.14).toFixed(3)},${(lon - 0.25).toFixed(3)},${(lat + 0.14).toFixed(3)},${(lon + 0.25).toFixed(3)}`;
if (!process.argv.includes('--skip-overpass')) {
  try {
    const r = await overpass(`[out:json][timeout:60];way["waterway"="river"](${bbox});out geom;`);
    rivers = waysToLines(r.elements, 0.0006);
    const p = await overpass(`[out:json][timeout:60];way["leisure"="park"]["name"](${bbox});out geom;`);
    parks = p.elements.map((w) => ({ name: w.tags.name, ring: simplify(w.geometry.map((g) => [+g.lat.toFixed(5), +g.lon.toFixed(5)]), 0.0008) })).filter((x) => x.ring.length > 3).slice(0, 20);
    const rd = await overpass(`[out:json][timeout:90];way["highway"~"^(motorway|trunk|primary)$"](${bbox});out geom;`);
    roads = rd.elements.map((w) => ({ k: w.tags.highway === 'primary' ? 2 : 1, p: simplify(w.geometry.map((g) => [+g.lat.toFixed(4), +g.lon.toFixed(4)]), 0.0006) })).filter((w) => w.p.length > 1);
    console.log(`context: ${rivers.length} rivers, ${parks.length} parks, ${roads.length} roads`);
  } catch (e) { console.warn('Overpass context skipped:', e.message); }
}

const existing = JSON.parse(await readFile(new URL('../data/geo.json', import.meta.url), 'utf8').catch(() => '{}'));
await writeFile(new URL('../data/geo.json', import.meta.url), JSON.stringify({
  built: new Date().toISOString(),
  routes: Object.keys(routes).length ? routes : (existing.routes || {}),
  approach: existing.approach || {},
  walks: Object.keys(walks).length ? walks : (existing.walks || {}),
  evenings: existing.evenings || {},
  regions: existing.regions || {},
  rivers, parks, lakes, roads, countries,
}));
console.log('Wrote data/geo.json');
