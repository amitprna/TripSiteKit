import { useSyncExternalStore } from 'react';
import tripJson from '../../data/trip.json';
import geoCore from '../../data/geo-core.json';

export type LatLon = [number, number];
export interface Stop { name: string; lat: number; lon: number; time?: string; platform?: number | null }
export interface Leg {
  mode: string; line: string | null; towards: string | null;
  from: Stop; to: Stop; stops: Stop[]; minutes: number; meters: number | null; path: LatLon[];
}
export interface Route { name: string; legs: Leg[]; facts?: { frequency?: string; zoneNote?: string } }
export interface TimelineItem { time: string; label: string; detail?: string; mode?: string; route?: string; ref?: string; stop?: string; leg?: number; tz?: string; date?: string }
export interface Day {
  date: string; kind: 'travel' | 'office' | 'weekend' | 'free' | 'explore'; title: string; map: string; summary: string;
  ideas?: string[]; evening?: string | null; weekend?: boolean; weekendStart?: boolean; art?: string; routeKey?: string;
}
export interface Place { name: string; lat: number; lon: number; art?: string | null; blurb?: string; stop?: string; address?: string; maps?: string; checkIn?: string; checkInFrom?: string; checkOut?: string; checkOutBy?: string; nights?: number; breakfast?: string; station?: string; phone?: string }
export interface DayTrip extends Place {
  id: string; travel: string; by: string; ticket: string; why: string; season: string; mins: number; mode: string;
  go?: string; back?: string; stay?: string; see?: string[]; pros?: string[]; cons?: string[]; take?: string; cost?: string;
  webcam?: string; photos?: { src: string; cap: string }[]; know?: string[];
}
export interface ExStop { id: string; name: string; lat: number; lon: number; kind?: string; art?: string; mins?: number; note?: string; photo?: string; from?: string; time?: string; cost?: string; webcam?: string; zoom?: boolean; short?: string }
export interface Excursion {
  id: string; dayTrip: string; title: string; dates: string[]; country: string; summary: string;
  getThere: { from: string; legs: { mode: string; line: string; from: string; to: string; minutes: number; note: string }[] };
  back: string; plan: TimelineItem[]; stops: ExStop[]; walkOrder: string[]; tips: string[]; walkWhy?: string;
  more?: { name: string; what: string; how: string; cost: string; photo?: string }[];
}
export interface Flight {
  id: string; date: string; no: string; airline: string; from: string; fromCity: string; dep: string; depTerm: string | null;
  to: string; toCity: string; arr: string; arrTerm: string | null; arrNextDay?: boolean; mins: number;
  aircraft: string; meal: string | null; baggage: string; operatedBy: string | null; km: number;
  bags?: { checked: string; cabin: string; personal: string; note?: string };
}
export interface Layover { id: string; date: string; airport: string; city: string; from: string; to: string; length: string; flow: string[]; tips: string[] }
export interface Base { id: string; name: string; via?: string | null; note: string; airport: string; tz: string; arrivalRoute: string | null; departureRoute: string | null; pending?: boolean; flights: Flight[]; layovers: Layover[] }
export interface WeekendOption {
  id: string; name: string; country: string; lat: number; lon: number; art: string; travel: string; cost: string; mins: number; mode: string; by: string;
  go: string; back: string; stay: string; eat: string; pass: string; see: string[]; pros: string[]; cons: string[]; stops: ExStop[];
  kind?: 'walk' | 'drive'; plan?: { day: string; icon: string; text: string }[]; walkWhy?: string; webcam?: string;
  more?: { name: string; what: string; how: string; cost: string; photo?: string }[];
  // Optional drive-trip fields
  mapTitle?: string; driveFacts?: string; insetLabel?: string; groupLabel?: string; seasonTitle?: string; vehicleTitle?: string;
  peaks?: { n: string; m: string; ll: LatLon }[];
  lakeLabels?: Record<string, { name: string; ll: LatLon }>;
  days?: { date: string; title: string; note?: string; items: TimelineItem[] }[];
  budget?: { what: string; total: string; each: string; sum?: boolean }[];
  budgetNote?: string; open?: string[]; closed?: string[]; skip?: string[]; van?: string[]; tips?: string[];
  webcams?: { name: string; url: string }[];
  roads?: string[][]; cable?: string[][];
}
export interface Nearby { name: string; kind: string; walk: number; note: string; lat: number; lon: number }
export interface Market { name: string; from: string | null; to: string; hours: string; stop: string; checked: boolean; lat: number; lon: number; area?: string; what?: string; photo?: string }
export interface Approach { line: string; from: Stop; to: Stop; stops: Stop[]; path: LatLon[]; minutes: number }
export interface Geo {
  routes: Record<string, Route>; approach: Record<string, Approach>; walks: Record<string, { minutes: number; meters: number; path: LatLon[] }>;
  evenings?: Record<string, Route & { alt?: { line: string; from: string; to: string; stops: number; minutes: number } }>;
  rivers?: LatLon[][]; isar?: LatLon[][]; parks: { name: string; ring: LatLon[] }[]; lakes: { name: string; rings: LatLon[][] }[];
  roads?: { k: number; p: LatLon[] }[]; countries?: { name: string; rings: LatLon[][] }[];
  regions?: Record<string, any>;
}

export interface TripMeta {
  title: string;
  shortTitle?: string;
  kicker?: string;
  subtitle: string;
  city: string;
  country: string;
  language?: string;
  currency?: string;
  start: string;
  end: string;
  tz: string;
  tzOffset?: string;
  heroArt?: string;
  seasonLabel?: string;
  hub: { name: string; lat: number; lon: number };
  typicalWeather?: { max: number; min: number; code: number };
  places: { hotel: Place; airport: Place; office?: Place; [k: string]: Place | undefined };
  stations?: Record<string, { name: string; globalId?: string }>;
  mapFacts?: Record<string, { frequency?: string; zoneNote?: string }>;
}

export interface TripData {
  trip: TripMeta;
  bases: Base[];
  places: Record<string, Place>;
  dayTrips: DayTrip[];
  days: Day[];
  excursions: Excursion[];
  weekend?: { title: string; heading?: string; from: string; to: string; pick: string; why: string; plan: string; note: string; goLabel?: string; backLabel?: string; options: WeekendOption[] };
  stayInCity?: { heading?: string; sectionTitle?: string; text: string; webcam?: string; webcamLabel?: string; items: { name: string; what: string; from?: string; how?: string; needs?: string; when: string; photo?: string }[] };
  optional?: { name: string; where: string; why: string; from?: string; needs?: string; cost: string; fits: string; photo?: string; webcam?: string }[];
  office?: { hours: string | null; note: string };
  tickets?: any;
  gettingAround?: any;
  sim?: any;
  food?: any;
  features?: any[];
  checklist: { group: string; icon?: string; tone?: string; items: { id: string; text: string; detail: string }[] }[];
  nearby: Record<string, { title: string; items: Nearby[] }>;
  phrases?: [string, string, string?][];
  tips?: string[];
  prices?: { item: string; price: string }[];
  markets?: Market[];
  airportTz?: Record<string, string>;
  map?: {
    homeCountry?: string;
    cityLabels?: { name: string; lat: number; lon: number; kind: 'district' | 'spot' }[];
    countrySpots?: Record<string, LatLon>;
    countryCores?: Record<string, LatLon>;
    dayTripRegion?: {
      label?: string;
      spots?: Record<string, LatLon>;
      towns?: { n: string; ll: LatLon }[];
      peaksLabel?: string;
      peaks?: LatLon[];
    };
  };
  transit?: {
    provider?: 'mvg' | 'none';
    lineColors?: Record<string, string>;
    boards?: Record<string, { id: string; title: string; station: string; globalId: string; line: string; towards: string; walk: number; walkFrom: string; leaveWord?: string; approach?: string; transportTypes?: string }>;
  };
  richText?: { localWords?: string[]; extraPlaces?: string[] };
  chat?: {
    suggestions?: string[];
    dayExamples?: { arrival?: string[]; departure?: string[]; weekend?: string[]; default?: string[] };
    extraContext?: string;
  };
}

export const trip = tripJson as unknown as TripData;

// Map data splits into core (initial bundle) and context (background roads, borders, lakes, walks, regions).
export const geo = { roads: [], countries: [], lakes: [], walks: {}, regions: {}, parks: [], rivers: [], isar: [], routes: {}, approach: {}, ...(geoCore as object) } as unknown as Geo;
let geoVersion = 0;
const geoSubs = new Set<() => void>();
import('../../data/geo-context.json').then((m) => { Object.assign(geo, m.default); geoVersion = 1; geoSubs.forEach((f) => f()); }).catch(() => { /* maps render cleanly without background */ });
export function useGeoContext() {
  return useSyncExternalStore((cb) => { geoSubs.add(cb); return () => { geoSubs.delete(cb); }; }, () => geoVersion);
}

export const TZ = trip.trip.tz || 'UTC';

// ---------- time ----------
const fmtDate = (tz: string) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
export function localToday(now = new Date()) { return fmtDate(TZ).format(now); }
export function localTime(now = new Date()) { return new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(now); }
export function localHour(now = new Date()) { return +localTime(now).slice(0, 2); }
export const deviceTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
export function tzOffsetMs(instant: Date, tz: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(instant).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(instant.getTime() / 1000) * 1000;
}
export function awayFromDestination() { const n = new Date(); return Math.abs(tzOffsetMs(n, deviceTz()) - tzOffsetMs(n, TZ)) > 60000; }
export function tzShort(tz = deviceTz()) {
  if (tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta') return 'IST';
  return new Intl.DateTimeFormat('en-GB', { timeZone: tz, timeZoneName: 'short' }).formatToParts(new Date()).find((x) => x.type === 'timeZoneName')?.value || '';
}
export function convertTime(date: string, hhmm: string, fromTz: string, toTz = deviceTz()) {
  const [h, m] = hhmm.split(':').map(Number);
  const naive = Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), h, m);
  const utc = naive - tzOffsetMs(new Date(naive), fromTz);
  return new Intl.DateTimeFormat('en-GB', { timeZone: toTz, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(utc));
}

const d = (iso: string) => new Date(iso + 'T12:00:00Z');
export const fmt = {
  dow: (iso: string) => d(iso).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }),
  dowLong: (iso: string) => d(iso).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' }),
  dayNum: (iso: string) => d(iso).getUTCDate(),
  mon: (iso: string) => d(iso).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }),
  long: (iso: string) => d(iso).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }),
  short: (iso: string) => d(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }),
  dm: (iso: string) => `${d(iso).getUTCDate()} ${d(iso).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })}`,
};
export const isWeekend = (iso: string) => [0, 6].includes(d(iso).getUTCDay());
export function daysBetween(a: string, b: string) { return Math.round((d(b).getTime() - d(a).getTime()) / 86400000); }
export const hm = (mins: number) => (mins >= 60 ? `${Math.floor(mins / 60)} h${mins % 60 ? ` ${mins % 60} min` : ''}` : `${mins} min`);
export const km = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);

export const KIND_LABEL: Record<string, string> = { travel: 'Travel', office: 'Office', weekend: 'Weekend', free: 'Free', explore: 'Explore' };
export const KIND_EMOJI: Record<string, string> = { travel: '✈️', office: '💼', weekend: '🧳', free: '☕', explore: '🧭' };
export const KIND_ICON: Record<string, string> = { travel: 'plane', office: 'office', weekend: 'compass', free: 'moon', explore: 'compass' };

export type ArtStyle = 'mini' | 'paint' | 'badge';
export function artUrl(key: string | null | undefined, style: ArtStyle = 'paint') { return key ? `/art/${style}/${key}.webp` : null; }
const listArt = (files: Record<string, unknown>) => new Set(Object.keys(files).map((p) => p.split('/').pop()!.replace('.webp', '')));
export const ART_AVAILABLE = listArt(import.meta.glob('/public/art/paint/*.webp'));
export const BADGES = listArt(import.meta.glob('/public/art/badge/*.webp'));
export const hasArt = (key?: string | null) => !!key && ART_AVAILABLE.has(key);
export const hasBadge = (key?: string | null) => !!key && BADGES.has(key);
export const tripDayIndex = (date: string) => Math.max(0, daysBetween(trip.trip.start, date));

export function placeById(t: TripData, id?: string | null): (Place & { id: string }) | null {
  if (!id) return null;
  const p = t.places?.[id] || t.dayTrips?.find((x) => x.id === id);
  return p ? { id, ...p } : null;
}

export function lineColor(line?: string | null) {
  if (!line) return 'var(--walk)';
  const custom = trip.transit?.lineColors;
  if (custom) {
    if (custom[line]) return custom[line];
    const match = Object.keys(custom).find((k) => line.startsWith(k));
    if (match) return custom[match];
  }
  if (line.startsWith('S2')) return 'var(--line-s2)';
  if (line.startsWith('S8')) return 'var(--line-s8)';
  return 'var(--accent)';
}

export function baseById(id?: string | null) { return trip.bases.find((b) => b.id === id) || trip.bases[0]; }

export function routeFor(day: Day, base: Base): Route | null {
  if (day.routeKey && geo.routes?.[day.routeKey]) return geo.routes[day.routeKey];
  if (day.map === 'commute') return geo.routes?.commuteAm || null;
  if (day.map === 'arrival') return base.arrivalRoute ? geo.routes?.[base.arrivalRoute] || null : null;
  if (day.map === 'departure') return base.departureRoute ? geo.routes?.[base.departureRoute] || null : null;
  return geo.routes?.[day.map] || null;
}

export function routeTotals(r: Route) {
  const first = r.legs[0], last = r.legs[r.legs.length - 1];
  if (!first?.from?.time || !last?.to?.time) {
    return { minutes: r.legs.reduce((a, l) => a + l.minutes, 0), ride: r.legs.find((l) => l.mode !== 'walk') };
  }
  const [h1, m1] = first.from.time.split(':').map(Number), [h2, m2] = last.to.time.split(':').map(Number);
  return { minutes: (h2 * 60 + m2 - (h1 * 60 + m1) + 1440) % 1440, ride: r.legs.find((l) => l.mode !== 'walk') };
}

export function defaultRoute(today: string) {
  if (today < trip.trip.start) return '#/prep';
  if (today > trip.trip.end) return `#/day/${trip.trip.end}`;
  return `#/day/${today}`;
}

// ---------- projection ----------
export interface Projector { p: (ll: LatLon | { lat: number; lon: number }) => [number, number]; w: number; h: number }
export function fitProjector(points: LatLon[], w: number, h: number, pad: number | [number, number, number, number] = 40): Projector {
  const [pt, pr, pb, pl] = Array.isArray(pad) ? pad : [pad, pad, pad, pad];
  let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
  for (const [la, lo] of points) { minLat = Math.min(minLat, la); maxLat = Math.max(maxLat, la); minLon = Math.min(minLon, lo); maxLon = Math.max(maxLon, lo); }
  const k = Math.cos(((minLat + maxLat) / 2) * Math.PI / 180);
  const spanX = Math.max((maxLon - minLon) * k, 1e-6), spanY = Math.max(maxLat - minLat, 1e-6);
  const s = Math.min((w - pl - pr) / spanX, (h - pt - pb) / spanY);
  const ox = pl + (w - pl - pr - spanX * s) / 2, oy = pt + (h - pt - pb - spanY * s) / 2;
  const p = (ll: any): [number, number] => {
    const la = Array.isArray(ll) ? ll[0] : ll.lat, lo = Array.isArray(ll) ? ll[1] : ll.lon;
    return [+(ox + (lo - minLon) * k * s).toFixed(1), +(oy + (maxLat - la) * s).toFixed(1)];
  };
  return { p, w, h };
}

export function smoothPath(pts: [number, number][], tension = 0.5): string {
  if (pts.length < 2) return '';
  if (pts.length === 2) return `M${pts[0][0]},${pts[0][1]}L${pts[1][0]},${pts[1][1]}`;
  let s = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + ((p2[0] - p0[0]) / 6) * tension * 2, p1[1] + ((p2[1] - p0[1]) / 6) * tension * 2];
    const c2 = [p2[0] - ((p3[0] - p1[0]) / 6) * tension * 2, p2[1] - ((p3[1] - p1[1]) / 6) * tension * 2];
    s += `C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0]},${p2[1]}`;
  }
  return s;
}
export const linePath = (pts: [number, number][]) => pts.map((q, i) => `${i ? 'L' : 'M'}${q[0]},${q[1]}`).join('');

export function nearestStop(leg: Leg, target: { lat: number; lon: number }) {
  const all = [leg.from, ...leg.stops, leg.to];
  let best = all[0], bd = Infinity;
  for (const s of all) { const dd = (s.lat - target.lat) ** 2 + (s.lon - target.lon) ** 2; if (dd < bd) { bd = dd; best = s; } }
  return best;
}

export const CITY_LABELS = trip.map?.cityLabels || [];

// Built-in airport timezones for common international hubs; trip.json `airportTz` overrides or extends this.
export const AIRPORT_TZ: Record<string, string> = {
  // India & South Asia
  BLR: 'Asia/Kolkata', BOM: 'Asia/Kolkata', DEL: 'Asia/Kolkata', HYD: 'Asia/Kolkata', MAA: 'Asia/Kolkata', CCU: 'Asia/Kolkata', COK: 'Asia/Kolkata', GOI: 'Asia/Kolkata',
  // Middle East
  DXB: 'Asia/Dubai', AUH: 'Asia/Dubai', DOH: 'Asia/Qatar', IST: 'Europe/Istanbul', SAW: 'Europe/Istanbul',
  // Europe & Iceland
  KEF: 'Atlantic/Reykjavik', RKV: 'Atlantic/Reykjavik', LHR: 'Europe/London', LGW: 'Europe/London', STN: 'Europe/London', MAN: 'Europe/London', EDI: 'Europe/London',
  CDG: 'Europe/Paris', ORY: 'Europe/Paris', AMS: 'Europe/Amsterdam', FRA: 'Europe/Berlin', MUC: 'Europe/Berlin', BER: 'Europe/Berlin',
  ZRH: 'Europe/Zurich', GVA: 'Europe/Zurich', VIE: 'Europe/Vienna', PRG: 'Europe/Prague', FCO: 'Europe/Rome', MXP: 'Europe/Rome', VCE: 'Europe/Rome',
  MAD: 'Europe/Madrid', BCN: 'Europe/Madrid', LIS: 'Europe/Lisbon', CPH: 'Europe/Copenhagen', OSL: 'Europe/Oslo', ARN: 'Europe/Stockholm', HEL: 'Europe/Helsinki', DUB: 'Europe/Dublin', ATH: 'Europe/Athens',
  // East & Southeast Asia
  SIN: 'Asia/Singapore', KUL: 'Asia/Kuala_Lumpur', BKK: 'Asia/Bangkok', HKT: 'Asia/Bangkok', DPS: 'Asia/Makassar', SGN: 'Asia/Ho_Chi_Minh', HAN: 'Asia/Ho_Chi_Minh',
  HKG: 'Asia/Hong_Kong', TPE: 'Asia/Taipei', ICN: 'Asia/Seoul', NRT: 'Asia/Tokyo', HND: 'Asia/Tokyo', KIX: 'Asia/Tokyo',
  // Oceania
  SYD: 'Australia/Sydney', MEL: 'Australia/Melbourne', AKL: 'Pacific/Auckland',
  // Americas
  JFK: 'America/New_York', EWR: 'America/New_York', BOS: 'America/New_York', IAD: 'America/New_York', MIA: 'America/New_York', YYZ: 'America/Toronto',
  ORD: 'America/Chicago', DFW: 'America/Chicago', DEN: 'America/Denver', LAX: 'America/Los_Angeles', SFO: 'America/Los_Angeles', SEA: 'America/Los_Angeles', YVR: 'America/Vancouver',
  ...(trip.airportTz || {}),
};
