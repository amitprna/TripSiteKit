import { useEffect, useState } from 'react';
import { geo, localTime, trip, TZ, tzOffsetMs, type Approach, type Base } from './data';
import { api, useApp } from './store';

export function useNow(ms = 15000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

export interface Departure { key: string; line: string; destination: string; planned: number; time: number; delay: number; cancelled: boolean; platform: number | null; live: boolean }

export interface Board { id: string; title: string; station: string; globalId: string; line: string; towards: RegExp; walk: number; walkFrom: string; leaveWord?: string; approach?: string; transportTypes?: string }

export const BOARDS: Record<string, Board> = Object.fromEntries(
  Object.entries(trip.transit?.boards || {}).map(([k, b]) => [k, { ...b, towards: new RegExp(b.towards || '.*') }]),
);

function estimate(b: Board): Departure[] {
  const out: Departure[] = []; const now = Date.now(); const base = new Date(); base.setSeconds(0, 0);
  for (let h = 0; h < 3; h++) for (const m of [5, 25, 45]) {
    const t = new Date(base); t.setHours(base.getHours() + h, m);
    if (t.getTime() > now) out.push({ key: `e${t.getTime()}`, line: b.line, destination: '', planned: t.getTime(), time: t.getTime(), delay: 0, cancelled: false, platform: null, live: false });
  }
  return out.slice(0, 5);
}

export function useDepartures(b: Board | null) {
  const [state, setState] = useState<{ list: Departure[]; live: boolean; at: number | null }>({ list: [], live: false, at: null });
  useEffect(() => {
    if (!b) return;
    let stop = false;
    const load = async () => {
      try {
        if (trip.transit?.provider !== 'mvg') throw new Error('no live transit');
        const r = await fetch(`/api/departures?globalId=${encodeURIComponent(b.globalId)}&limit=40&transportTypes=${b.transportTypes || 'SBAHN'}`, { signal: AbortSignal.timeout(8000) });
        if (!r.ok) throw new Error(String(r.status));
        const j: any[] = await r.json();
        const list = j.filter((x) => x.label === b.line && b.towards.test(x.destination || ''))
          .map((x) => ({ key: `${x.tripCode}-${x.plannedDepartureTime}`, line: x.label, destination: x.destination, planned: x.plannedDepartureTime, time: x.realtimeDepartureTime || x.plannedDepartureTime, delay: x.delayInMinutes || 0, cancelled: !!x.cancelled, platform: x.platform ?? null, live: !!x.realtime }))
          .filter((x) => x.time > Date.now() - 30000).sort((a, c) => a.time - c.time).slice(0, 6);
        if (!stop) setState({ list: list.length ? list : estimate(b), live: list.length > 0, at: Date.now() });
      } catch { if (!stop) setState({ list: estimate(b), live: false, at: Date.now() }); }
    };
    load(); const t = setInterval(load, 30000);
    return () => { stop = true; clearInterval(t); };
  }, [b?.id]);
  return state;
}

export const clock = (ms: number) => localTime(new Date(ms));
export const minsUntil = (ms: number, now = Date.now()) => Math.max(0, Math.round((ms - now) / 60000));

export function catchable(list: Departure[], walk: number, now = Date.now()) {
  const reach = now + (walk + 1) * 60000;
  return list.find((d) => !d.cancelled && d.time >= reach) || list.find((d) => !d.cancelled) || null;
}

export function trainPosition(approachKey: string | undefined, arrival: number, now = Date.now()) {
  const a: Approach | undefined = approachKey ? geo.approach?.[approachKey] : undefined;
  if (!a) return null;
  const toMin = (t?: string) => { if (!t) return 0; const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const end = toMin(a.to.time);
  const stations = [a.from, ...a.stops, a.to].map((s) => ({ name: s.name, before: end - toMin(s.time) }));
  const left = (arrival - now) / 60000;
  if (left < 0) return { frac: 1, stopsAway: 0, at: a.to.name, left: 0 };
  if (left > stations[0].before) return null;
  for (let i = 0; i < stations.length - 1; i++) {
    const A = stations[i], B = stations[i + 1];
    if (left <= A.before && left >= B.before) {
      const segFrac = A.before === B.before ? 1 : (A.before - left) / (A.before - B.before);
      const frac = (i + segFrac) / (stations.length - 1);
      return { frac, stopsAway: stations.length - 2 - i, between: [A.name, B.name], left: Math.round(left) };
    }
  }
  return { frac: 1, stopsAway: 0, at: a.to.name, left: Math.round(left) };
}

// ---------- weather (Open-Meteo, worldwide, free, no API key) ----------
export interface Weather { max: number; min: number; code: number; typical: boolean }
let weatherCache: Promise<Record<string, Weather>> | null = null;
export function useWeather(date: string): Weather {
  const fallback = trip.trip.typicalWeather || { max: 14, min: 7, code: 2 };
  const typical: Weather = { ...fallback, typical: true };
  const [w, setW] = useState<Weather>(typical);
  useEffect(() => {
    const { lat, lon } = trip.trip.hub;
    weatherCache ||= fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=${encodeURIComponent(TZ)}&forecast_days=16`)
      .then((r) => r.json())
      .then((j) => Object.fromEntries((j.daily?.time || []).map((t: string, i: number) => [t, { max: Math.round(j.daily.temperature_2m_max[i]), min: Math.round(j.daily.temperature_2m_min[i]), code: j.daily.weather_code[i], typical: false }])))
      .catch(() => ({}));
    weatherCache.then((m) => setW(m[date] || typical));
  }, [date]);
  return w;
}
export function weatherKind(code: number): 'sun' | 'cloud' | 'rain' | 'snow' | 'fog' {
  if (code <= 1) return 'sun'; if (code <= 3) return 'cloud'; if (code === 45 || code === 48) return 'fog';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'; return 'rain';
}
export const weatherWord = { sun: 'Clear', cloud: 'Cloudy', rain: 'Rain', snow: 'Snow', fog: 'Fog' };

/** Approximate local sunset HH:MM for any latitude, longitude, and date on Earth. */
export function sunset(date: string): string {
  const { lat, lon } = trip.trip.hub;
  const dt = new Date(date + 'T12:00:00Z');
  const startOfYear = Date.UTC(dt.getUTCFullYear(), 0, 0);
  const doy = Math.floor((dt.getTime() - startOfYear) / 86400000);
  const rad = Math.PI / 180;
  const decl = -23.44 * Math.cos(rad * (360 / 365) * (doy + 10));
  const cosH = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(decl * rad)) / (Math.cos(lat * rad) * Math.cos(decl * rad));
  if (cosH < -1) return 'Midnight sun';
  if (cosH > 1) return 'Polar night';
  const hDeg = Math.acos(cosH) / rad;
  const B = (360 / 365) * (doy - 81) * rad;
  const eqTime = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
  const offsetMin = tzOffsetMs(dt, TZ) / 60000;
  const utcSunsetMin = 720 + 4 * (hDeg - lon) - eqTime;
  const localMin = ((Math.round(utcSunsetMin + offsetMin) % 1440) + 1440) % 1440;
  return `${String(Math.floor(localMin / 60)).padStart(2, '0')}:${String(localMin % 60).padStart(2, '0')}`;
}

// ---------- flight status ----------
export interface FlightStatus { checkedAt?: number; triedAt?: number; status?: string; error?: string; dep?: any; arr?: any; aircraft?: string }
export function useFlightStatus(forBase?: Base) {
  const app = useApp(); const user = app.user; const base = forBase || app.base;
  const [s, setS] = useState<Record<string, FlightStatus>>({});
  useEffect(() => {
    if (base.pending) return;
    let stop = false;
    const load = () => api(`/flights?base=${base.id}`, user).then((r) => r.json()).then((j) => !stop && setS(j.flights || {})).catch(() => {});
    load(); const t = setInterval(load, 15 * 60000);
    return () => { stop = true; clearInterval(t); };
  }, [base.id]);
  return s;
}
