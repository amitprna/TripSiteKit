import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { baseById, defaultRoute, localToday, trip, type Base } from './data';

// Personal data lives on the server under the passphrase hash (dev: data/local-db.json; deployed: DynamoDB).
// This browser keeps a copy so the page opens instantly and works offline.

const ls = {
  get<T>(k: string, fallback: T): T { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch { return fallback; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k: string) { try { localStorage.removeItem(k); } catch {} },
};

export async function hashPassphrase(phrase: string) {
  const data = new TextEncoder().encode('trip-planner:v1:' + phrase.trim().toLowerCase());
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export interface Note { id: string; date: string | null; text: string; at: number }
export interface ChatMsg { id: string; role: 'user' | 'ai'; text: string; at: number; model?: string; error?: boolean; day?: string }
export interface Personal {
  profile: { base?: string }; notes: Note[]; checks: Record<string, boolean>; chat: ChatMsg[]; chatCleared?: Record<string, number>;
  ownItems: { id: string; text: string; group?: string }[];
  edits?: Record<string, string>; hidden?: string[];
}
const empty: Personal = { profile: {}, notes: [], checks: {}, ownItems: [], chat: [] };

export type Route =
  | { view: 'prep' } | { view: 'day'; date: string } | { view: 'trips' } | { view: 'trip'; id: string }
  | { view: 'weekend'; id?: string } | { view: 'feedback' } | { view: 'food' };

export function parseHash(h: string, today: string): Route {
  const [, a, b] = (h || '').replace(/^#\/?/, '#/').split('/');
  if (a === 'prep') return { view: 'prep' };
  if (a === 'day' && /^\d{4}-\d{2}-\d{2}$/.test(b || '')) return { view: 'day', date: b };
  if (a === 'trips') return { view: 'trips' };
  if (a === 'trip' && b) return { view: 'trip', id: b };
  if (a === 'weekend') return { view: 'weekend', id: b || undefined };
  if (a === 'feedback') return { view: 'feedback' };
  if (a === 'food') return { view: 'food' };
  return parseHash(defaultRoute(today), today);
}
export const hrefOf = (r: Route) => (r.view === 'day' ? `#/day/${r.date}` : r.view === 'trip' ? `#/trip/${r.id}` : r.view === 'weekend' ? `#/weekend${r.id ? '/' + r.id : ''}` : `#/${r.view}`);

// Highlight: blue marker-pen tint (`mark`) and readable text/border shade (`ink`).
export const HIGHLIGHT = { mark: 'rgb(70 170 255 / .32)', markDark: 'rgb(70 170 255 / .2)', ink: '#0b62c4', inkDark: '#6cb6ff' };

interface Ctx {
  today: string;
  route: Route; go: (r: Route) => void; back: () => void; date: string;
  theme: 'light' | 'dark' | 'system'; isDark: boolean; toggleTheme: () => void;
  user: string | null; isOwner: boolean; signIn: (phrase: string, base: string) => Promise<'new' | 'back'>; signOut: () => void;
  hint: { start: string; length: number } | null;
  me: Personal; updateMe: (fn: (p: Personal) => Personal) => void; base: Base; setBase: (id: string) => void;
  online: boolean;
  iconMode: 'emoji' | 'line'; setIconMode: (m: 'emoji' | 'line') => void;
}
const C = createContext<Ctx>(null as any);
export const useApp = () => useContext(C);

export const api = (path: string, user: string | null, init: RequestInit = {}) =>
  fetch('/api' + path, { ...init, headers: { 'content-type': 'application/json', ...(user ? { 'x-user': user } : {}), ...(init.headers || {}) } });

export function AppProvider({ children }: { children: ReactNode }) {
  const today = localToday();
  useEffect(() => ls.del('tp.simToday'), []);
  const [hash, setHash] = useState(() => location.hash);
  const route = useMemo(() => parseHash(hash, today), [hash, today]);
  const [lastDate, setLastDate] = useState(() => (route.view === 'day' ? route.date : today >= trip.trip.start && today <= trip.trip.end ? today : trip.trip.start));
  useEffect(() => { if (route.view === 'day') setLastDate(route.date); }, [route]);
  useEffect(() => {
    const on = () => setHash(location.hash);
    window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on);
  }, []);

  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>(() => ls.get('tp.theme', 'light'));
  const [sysDark, setSysDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => { const m = matchMedia('(prefers-color-scheme: dark)'); const on = () => setSysDark(m.matches); m.addEventListener('change', on); return () => m.removeEventListener('change', on); }, []);
  useEffect(() => {
    if (theme === 'system') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', theme);
    ls.set('tp.theme', theme);
  }, [theme]);
  const isDark = theme === 'dark' || (theme === 'system' && sysDark);

  const [user, setUser] = useState<string | null>(() => ls.get('tp.user', null));
  const [isOwner, setOwner] = useState<boolean>(() => ls.get('tp.owner', false));
  const [me, setMe] = useState<Personal>(() => (user ? { ...empty, ...ls.get('tp.me.' + user, empty) } : empty));
  const [online, setOnline] = useState(true);
  const [iconMode, setIconModeState] = useState<'emoji' | 'line'>(() => ls.get('tp.iconMode', 'line'));
  const saveTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!user) return;
    api('/me', user).then((r) => r.json()).then((rec) => {
      if (rec) { const m = { ...empty, ...rec }; setMe(m); ls.set('tp.me.' + user, m); setOwner(!!rec.isOwner); ls.set('tp.owner', !!rec.isOwner); }
      setOnline(true);
    }).catch(() => setOnline(false));
  }, [user]);

  const push = useCallback((m: Personal) => {
    if (!user) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      api('/me', user, { method: 'PUT', body: JSON.stringify({ notes: m.notes, checks: m.checks, ownItems: m.ownItems, profile: m.profile, chatCleared: m.chatCleared || {}, edits: m.edits || {}, hidden: m.hidden || [] }) }).then(() => setOnline(true)).catch(() => setOnline(false));
    }, 500);
  }, [user]);

  const go = (r: Route) => { const h = hrefOf(r); if (h !== location.hash) location.hash = h; window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const value: Ctx = {
    today,
    route, go, back: () => (history.length > 1 ? history.back() : go({ view: 'day', date: lastDate })), date: route.view === 'day' ? route.date : lastDate,
    theme, isDark, toggleTheme: () => setTheme(isDark ? 'light' : 'dark'),
    user, isOwner,
    signIn: async (phrase, base) => {
      const h = await hashPassphrase(phrase);
      let rec: any = null, isNew = true;
      try {
        const r = await api('/auth', null, { method: 'POST', body: JSON.stringify({ hash: h, base }) });
        const j = await r.json(); rec = j.me; isNew = j.isNew; setOwner(!!j.isOwner); ls.set('tp.owner', !!j.isOwner);
      } catch { rec = { ...ls.get('tp.me.' + h, empty), profile: { base } }; }
      const m = { ...empty, ...rec }; ls.set('tp.user', h); ls.set('tp.me.' + h, m); setUser(h); setMe(m);
      const p = phrase.trim(); ls.set('tp.hint.' + h, { start: p.slice(0, 2), length: p.length });
      return isNew ? 'new' : 'back';
    },
    signOut: () => { if (user) { ls.del('tp.me.' + user); ls.del('tp.hint.' + user); } ls.del('tp.user'); ls.del('tp.owner'); setUser(null); setOwner(false); setMe(empty); },
    hint: user ? ls.get('tp.hint.' + user, null) : null,
    me,
    updateMe: (fn) => setMe((p) => { const n = fn(p); if (user) { ls.set('tp.me.' + user, n); push(n); } return n; }),
    base: baseById(me.profile?.base),
    setBase: (id) => value.updateMe((p) => ({ ...p, profile: { ...p.profile, base: id } })),
    online,
    iconMode, setIconMode: (m) => { setIconModeState(m); ls.set('tp.iconMode', m); },
  };
  return <C.Provider value={value}>{children}</C.Provider>;
}

export const uid = () => Math.random().toString(36).slice(2, 10);
