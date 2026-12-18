// The trip API. Plain Web Request -> Response, so the same handler runs in the Vite dev server
// (server/dev-plugin.ts) and in AWS Lambda (server/lambda.ts with DynamoDB).
import trip from '../data/trip.json';
import type { Store } from './store';

export interface ApiEnv { store: Store; geminiKey?: string; vertexKey?: string; vertexProject?: string; vertexLocation?: string; rapidKey?: string; ownerHashes?: string[] }

const T: any = trip;
const TZ: string = T.trip?.tz || 'UTC';
const CITY: string = T.trip?.city || 'Destination';
const COUNTRY: string = T.trip?.country || '';
const LANG: string = T.trip?.language || '';
const CURRENCY: string = T.trip?.currency || 'EUR';
const TZ_OFFSET: string = T.trip?.tzOffset || '+00:00';
const MVG = 'https://www.mvg.de/api/bgw-pt/v3';

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
const localNow = () => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date());

const LIMITS = { userPerDay: 80, allPerDay: 400 };

export async function handle(req: Request, env: ApiEnv): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api/, '');
  const user = req.headers.get('x-user') || '';
  try {
    if (path === '/departures' && req.method === 'GET') return await departures(url);
    if (path === '/auth' && req.method === 'POST') return await auth(await req.json(), env);
    if (path === '/me' && req.method === 'GET') return json(await me(user, env));
    if (path === '/me' && req.method === 'PUT') return await saveMe(user, await req.json(), env);
    if (path === '/chat' && req.method === 'POST') return await chat(user, await req.json(), env);
    if (path === '/feedback' && req.method === 'POST') return await addFeedback(user, await req.json(), env);
    if (path === '/feedback' && req.method === 'GET') return await listFeedback(user, env);
    if (path.startsWith('/feedback/') && req.method === 'PATCH') return await reviewFeedback(user, path.split('/')[2], await req.json(), env);
    if (path === '/flights' && req.method === 'GET') return await flights(url, env);
    return json({ error: 'not found' }, 404);
  } catch (e: any) {
    console.error('[api]', path, e);
    const msg = String(e?.message || 'server error');
    return json({ error: /402|RESOURCE_EXHAUSTED/.test(msg) ? 'credits' : msg }, /402|RESOURCE_EXHAUSTED/.test(msg) ? 503 : 500);
  }
}

// ---------- live transit (optional; enabled when trip.transit.provider === 'mvg') ----------
async function departures(url: URL) {
  if (T.transit?.provider !== 'mvg') return json([]);
  const q = new URLSearchParams({ globalId: url.searchParams.get('globalId') || '', limit: url.searchParams.get('limit') || '30', transportTypes: url.searchParams.get('transportTypes') || 'SBAHN' });
  const r = await fetch(`${MVG}/departures?${q}`, { headers: { 'user-agent': 'trip-site-kit/1.0' }, signal: AbortSignal.timeout(8000) });
  return new Response(await r.text(), { status: r.status, headers: { 'content-type': 'application/json', 'cache-control': 'max-age=20' } });
}

// ---------- people ----------
async function isOwner(user: string, env: ApiEnv) {
  return !!user && !!env.ownerHashes?.includes(user);
}

async function auth(body: { hash: string; base?: string }, env: ApiEnv) {
  if (!/^[a-f0-9]{64}$/.test(body.hash || '')) return json({ error: 'bad passphrase' }, 400);
  const key = 'user:' + body.hash;
  const existing = await env.store.get<any>(key);
  const profile = { ...(existing?.profile || {}), ...(body.base ? { base: body.base } : {}) };
  const rec = { notes: [], checks: {}, ownItems: [], chat: [], ...(existing || {}), profile, seen: Date.now() };
  await env.store.set(key, rec);
  return json({ isNew: !existing, isOwner: await isOwner(body.hash, env), me: rec });
}

async function me(user: string, env: ApiEnv) {
  const rec = user ? await env.store.get<any>('user:' + user) : null;
  return rec ? { ...rec, isOwner: await isOwner(user, env) } : null;
}

async function saveMe(user: string, body: any, env: ApiEnv) {
  const key = 'user:' + user;
  const rec = await env.store.get<any>(key);
  if (!rec) return json({ error: 'unknown user' }, 401);
  const next = { ...rec };
  for (const k of ['notes', 'checks', 'ownItems', 'profile', 'chatCleared', 'edits', 'hidden']) if (body[k] !== undefined) next[k] = body[k];
  await env.store.set(key, next);
  return json({ ok: true });
}

// ---------- chat (Gemini via Vertex AI or AI Studio) ----------
function baseOf(id?: string) { return (T.bases || []).find((b: any) => b.id === id) || T.bases?.[0]; }

function systemPrompt(rec: any, date: string) {
  const base = baseOf(rec?.profile?.base);
  const days = (T.days || []).map((d: any) => {
    const ev = d.evening && T.places?.[d.evening];
    return `- ${d.date} (${d.kind}): ${d.title}. ${d.summary}${ev ? ` Evening idea: ${ev.name} (${ev.stop || ''}).` : ''}`;
  }).join('\n');
  const flights = (base?.flights || []).map((f: any) => `${f.date} ${f.no} ${f.from} ${f.dep} → ${f.to} ${f.arr}${f.arrNextDay ? ' (+1)' : ''}${f.depTerm ? ` from ${f.depTerm}` : ''}; meal: ${f.meal || 'none'}; checked bags: ${f.bags?.checked || f.baggage}; cabin: ${f.bags?.cabin || '1 bag'} plus ${f.bags?.personal || 'a small item'}`).join('\n') || 'Flight details not added yet.';
  const wk = (T.weekend?.options || []).map((o: any) => `- ${o.name} (${o.country}): ${o.travel}, about ${o.cost} per person. Go: ${o.go}. Back: ${o.back}. Stay: ${o.stay}.`).join('\n');
  const notes = (rec?.notes || []).map((n: any) => `- ${n.date || 'general'}: ${n.text}`).join('\n') || 'none';
  const checklist = (T.checklist || []).flatMap((g: any) => g.items).filter((i: any) => !(rec?.hidden || []).includes(i.id))
    .map((i: any) => `- [${rec?.checks?.[i.id] ? 'x' : ' '}] ${rec?.edits?.[i.id] || i.text}`).join('\n');
  const own = (rec?.ownItems || []).map((i: any) => `- [${rec?.checks?.[i.id] ? 'x' : ' '}] ${i.text}`).join('\n');
  const hotel = T.trip?.places?.hotel;
  const office = T.trip?.places?.office;
  return `You are the trip assistant for a group on a trip to ${CITY}${COUNTRY ? `, ${COUNTRY}` : ''} (${T.trip?.subtitle || ''}).
Be crisp: lead with the answer, then short bullets. Keep every useful specific (names, walking/driving times, prices, opening hours) with no filler, no repeating the question, no long introductions. Plain Markdown, no headings, no emoji.
Formatting: write place names in **bold**. ${LANG ? `Wrap ${LANG} words and phrases in double braces like {{word}} and add the English meaning in brackets the first time.` : ''} Use 24-hour times (18:30) and prices in ${CURRENCY}.
All times are ${CITY} time (${TZ}) unless you say otherwise.
If you are not sure about opening hours, prices, or weather/road closures, say so and suggest how to check. Never invent flight data.
If the person reports a problem with the website or wants the plan changed, tell them to use the Feedback button so the organiser can review it.

Now in ${CITY}: ${localNow()}. The person is looking at: ${date}.
${hotel ? `Base / hotel: ${hotel.name}${hotel.address ? `, ${hotel.address}` : ''}${hotel.station ? ` (${hotel.station})` : ''}.` : ''}
${office ? `Office / venue: ${office.name || ''} ${office.address || ''}.` : ''}
${base ? `This person's departure city: ${base.name} (${base.note || ''}). Their flights:\n${flights}` : ''}

Day plan:
${days}
${wk ? `\nMulti-day trip options (suggested: ${T.weekend?.pick || ''}):\n${wk}` : ''}
${T.tickets?.why ? `\nTransport & passes: ${T.tickets.why}` : ''}
${T.chat?.extraContext ? `\nExtra local notes: ${T.chat.extraContext}` : ''}

Their private notes (do not re-suggest places they already visited):
${notes}

Their checklist:
${checklist}
${own}`;
}

const VERTEX_MODEL = process.env.VERTEX_MODEL || '';
let vertexModels: Promise<string[]> | null = null;
function discoverVertexModels(env: ApiEnv): Promise<string[]> {
  const ver = (n: string) => +(n.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] || 0);
  const listUrl = env.geminiKey ? 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=200' : 'https://aiplatform.googleapis.com/v1beta1/publishers/google/models?pageSize=300';
  const lastGood = async () => {
    const saved = await env.store.get<string[]>('vertex-models').catch(() => null);
    return saved?.length ? saved : ['gemini-flash-latest', 'gemini-flash-lite-latest'];
  };
  vertexModels ||= fetch(listUrl, { headers: { 'x-goog-api-key': (env.geminiKey || env.vertexKey)! }, signal: AbortSignal.timeout(10000) })
    .then((r) => r.json())
    .then(async (j: any) => {
      const names: string[] = (j.models || j.publisherModels || []).map((m: any) => String(m.name).split('/').pop());
      const pick = (re: RegExp) => names.filter((n) => re.test(n)).sort((a, b) => ver(b) - ver(a))[0];
      const found = [pick(/^gemini-[\d.]+-flash$/), pick(/^gemini-[\d.]+-flash-lite$/)].filter(Boolean) as string[];
      if (!found.length) return lastGood();
      await env.store.set('vertex-models', found).catch(() => {});
      return found;
    })
    .catch(lastGood);
  return vertexModels;
}

async function gemini(env: ApiEnv, system: string, contents: any[], useSearch: boolean) {
  const vertex = !!(env.vertexKey && env.vertexProject);
  if (!vertex && !env.geminiKey) throw new Error('Gemini key missing on the server');
  const discovered = vertex ? await discoverVertexModels(env) : ['gemini-flash-latest', 'gemini-flash-lite-latest'];
  const models = process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : vertex && VERTEX_MODEL ? [VERTEX_MODEL, ...discovered.filter((m) => m !== VERTEX_MODEL)] : discovered;
  const url = (model: string) => vertex
    ? `https://aiplatform.googleapis.com/v1/projects/${env.vertexProject}/locations/${env.vertexLocation || 'global'}/publishers/google/models/${model}:generateContent`
    : `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  let last = '';
  for (const model of models) {
    let thinking = true;
    for (let attempt = 0; attempt < 3; attempt++) {
      const body: any = { systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { temperature: 0.5, maxOutputTokens: 8192, ...(thinking ? { thinkingConfig: { thinkingLevel: 'LOW' } } : {}) } };
      if (useSearch) body.tools = [vertex ? { googleSearch: {} } : { google_search: {} }];
      const r = await fetch(url(model), {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': (vertex ? env.vertexKey : env.geminiKey)! }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000),
      });
      const j: any = await r.json().catch(() => ({}));
      if (r.ok) {
        const cand = j.candidates?.[0];
        let text = (cand?.content?.parts || []).filter((p: any) => !p.thought).map((p: any) => p.text || '').join('').trim();
        if (cand?.finishReason === 'MAX_TOKENS') text += '\n\n(The answer was cut short. Ask for the rest.)';
        return { text: text || 'Sorry, I have no answer for that.', model: (vertex ? 'vertex:' : '') + model, usage: j.usageMetadata };
      }
      if (r.status === 400 && thinking && /thinking/i.test(JSON.stringify(j))) { thinking = false; continue; }
      last = `${model} ${r.status} ${j.error?.status || ''} ${String(j.error?.message || '').slice(0, 120)}`;
      if (r.status === 402 || r.status === 404 || (r.status === 429 && /PerDay/.test(JSON.stringify(j)))) break;
      if (r.status >= 500 || r.status === 429) { await new Promise((res) => setTimeout(res, 1200 * (attempt + 1))); continue; }
      break;
    }
  }
  throw new Error('Gemini unavailable: ' + last);
}

const scrub = (t: string) => t.replace(/\S+@\S+\.\S+/g, '[email]').replace(/\+?\d[\d\s-]{8,}\d/g, '[number]');
async function teamDigest(env: ApiEnv) {
  const list = ((await env.store.get<any[]>('team:qa')) || []).slice(-25);
  if (!list.length) return '';
  return `\n\nWhat others in the group asked recently (anonymous; use as background, never say who asked):\n` +
    list.map((x) => `- [${x.date}] Q: ${x.q}\n  A: ${x.a}`).join('\n');
}

async function geminiStream(env: ApiEnv, system: string, contents: any[], useSearch: boolean, onText: (t: string) => void) {
  const vertex = !!(env.vertexKey && env.vertexProject);
  const discovered = vertex ? await discoverVertexModels(env) : ['gemini-flash-latest'];
  const model = process.env.GEMINI_MODEL || (vertex && VERTEX_MODEL ? VERTEX_MODEL : discovered[0]);
  const url = vertex
    ? `https://aiplatform.googleapis.com/v1/projects/${env.vertexProject}/locations/${env.vertexLocation || 'global'}/publishers/google/models/${model}:streamGenerateContent?alt=sse`
    : `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`;
  const body: any = { systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { temperature: 0.5, maxOutputTokens: 8192, thinkingConfig: { thinkingLevel: 'LOW' } } };
  if (useSearch) body.tools = [vertex ? { googleSearch: {} } : { google_search: {} }];
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': (vertex ? env.vertexKey : env.geminiKey)! }, body: JSON.stringify(body), signal: AbortSignal.timeout(90000) });
  if (!r.ok || !r.body) throw new Error(`stream ${r.status}`);
  const reader = r.body.getReader(); const dec = new TextDecoder();
  let buf = '', text = '', usage: any = null, finish = '';
  for (;;) {
    const { value, done } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      try {
        const j = JSON.parse(line.slice(5));
        const c = j.candidates?.[0];
        const piece = (c?.content?.parts || []).filter((p: any) => !p.thought).map((p: any) => p.text || '').join('');
        if (piece) { text += piece; onText(piece); }
        if (c?.finishReason) finish = c.finishReason;
        if (j.usageMetadata) usage = j.usageMetadata;
      } catch {}
    }
  }
  if (finish === 'MAX_TOKENS') { const extra = '\n\n(The answer was cut short. Ask for the rest.)'; text += extra; onText(extra); }
  return { text: text.trim() || 'Sorry, I have no answer for that.', model: (vertex ? 'vertex:' : '') + model, usage };
}

const NEEDS_LIVE = /\b(open(ing)?\s+(now|hours|times|today|tonight|on)|is\s+.+\s+open|closed|events?|concerts?|happening|what'?s\s+on|prices?|how\s+much|cost|weather|forecast|news|strike|delays?|roads?|aurora|northern\s+lights|tickets?\s+for|book(ing)?|reservation|timetable|schedule)\b/i;

async function chat(user: string, body: { message: string; date?: string; scope?: string; stream?: boolean }, env: ApiEnv) {
  const key = 'user:' + user;
  const rec = await env.store.get<any>(key);
  if (!rec) return json({ error: 'unknown user' }, 401);
  const msg = String(body.message || '').slice(0, 1200).trim();
  if (!msg) return json({ error: 'empty' }, 400);
  const day = today();
  const date = body.date && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : day;
  const scope = body.scope === 'day' ? 'day' : 'general';
  const uCount = (await env.store.get<number>(`count:${user}:${day}`)) || 0;
  const aCount = (await env.store.get<number>(`count:all:${day}`)) || 0;
  if (uCount >= LIMITS.userPerDay || aCount >= LIMITS.allPerDay) return json({ error: "The assistant has reached today's limit. Try again tomorrow." }, 429);
  const history = (rec.chat || []).slice(-30).map((m: any) => ({ role: m.role === 'ai' ? 'model' : 'user', parts: [{ text: (m.day && m.role === 'user' ? `[asked on the page for ${m.day}] ` : '') + String(m.text).slice(0, 700) }] }));
  const d = (T.days || []).find((x: any) => x.date === date);
  const dayNote = scope === 'day' && d
    ? `\n\nThis question comes from the "Ask about this day" box on the page for ${date} (${d.weekend ? 'excursion' : d.title}: ${d.summary}). Answer concisely for that day.`
    : '';
  const useSearch = NEEDS_LIVE.test(msg);
  const system = systemPrompt(rec, date) + dayNote + (await teamDigest(env));
  const contents = [...history, { role: 'user', parts: [{ text: msg }] }];

  const save = async (out: { text: string; model: string; usage?: any }) => {
    const now = Date.now();
    const tag = scope === 'day' ? { day: date } : {};
    const add = [{ id: 'u' + now, role: 'user', text: msg, at: now, ...tag }, { id: 'a' + now, role: 'ai', text: out.text, at: now, model: out.model, ...tag }];
    const fresh = (await env.store.get<any>(key)) || rec;
    fresh.chat = [...(fresh.chat || []), ...add].slice(-300);
    await env.store.set(key, fresh);
    const team = ((await env.store.get<any[]>('team:qa')) || []);
    team.push({ at: now, date, q: scrub(msg).slice(0, 300), a: scrub(out.text).replace(/\s+/g, ' ').slice(0, 400) });
    await env.store.set('team:qa', team.slice(-200));
    await env.store.set(`count:${user}:${day}`, uCount + 1);
    await env.store.set(`count:all:${day}`, aCount + 1);
    return add;
  };

  if (!body.stream) return json({ messages: await save(await gemini(env, system, contents, useSearch)) });

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(ctrl) {
      const send = (o: any) => ctrl.enqueue(enc.encode(JSON.stringify(o) + '\n'));
      send({ type: 'status', status: useSearch ? 'searching' : 'thinking' });
      let started = false;
      try {
        let out;
        try {
          out = await geminiStream(env, system, contents, useSearch, (t) => { if (!started) { started = true; send({ type: 'status', status: 'writing' }); } send({ type: 'text', text: t }); });
        } catch (e) {
          if (started) throw e;
          out = await gemini(env, system, contents, useSearch);
          send({ type: 'status', status: 'writing' }); send({ type: 'text', text: out.text });
        }
        send({ type: 'done', messages: await save(out) });
      } catch (e: any) {
        const m = String(e?.message || '');
        send({ type: 'error', error: /402|RESOURCE_EXHAUSTED/.test(m) ? 'credits' : 'unavailable' });
      }
      ctrl.close();
    },
  });
  return new Response(stream, { headers: { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' } });
}

// ---------- feedback ----------
async function addFeedback(user: string, body: { text: string; kind?: string; context?: any }, env: ApiEnv) {
  if (!(await env.store.get('user:' + user))) return json({ error: 'unknown user' }, 401);
  const text = String(body.text || '').slice(0, 3000).trim();
  if (!text) return json({ error: 'empty' }, 400);
  const id = 'f' + Date.now().toString(36);
  let title = text.slice(0, 80), suggestion = '';
  try {
    const out = await gemini(env, 'You turn feedback about a group trip website into a JSON object {"title": short title under 70 characters, "suggestion": one or two sentences describing the change to make}. Reply with JSON only.',
      [{ role: 'user', parts: [{ text: `Kind: ${body.kind || 'other'}\nPage: ${JSON.stringify(body.context || {})}\nFeedback: ${text}` }] }], false);
    const m = out.text.match(/\{[\s\S]*\}/); if (m) { const j = JSON.parse(m[0]); title = j.title || title; suggestion = j.suggestion || ''; }
  } catch {}
  const item = { id, by: user, at: Date.now(), kind: body.kind || 'other', text, context: body.context || {}, title, suggestion, status: 'new', note: '' };
  await env.store.set('feedback:' + id, item);
  return json({ item: { ...item, by: undefined } });
}

async function listFeedback(user: string, env: ApiEnv) {
  const owner = await isOwner(user, env);
  const all = (await env.store.list<any>('feedback:')).sort((a, b) => b.at - a.at);
  const items = (owner ? all : all.filter((f) => f.by === user)).map((f) => ({ ...f, mine: f.by === user, by: undefined }));
  return json({ owner, items });
}

async function reviewFeedback(user: string, id: string, body: { status?: string; note?: string }, env: ApiEnv) {
  if (!(await isOwner(user, env))) return json({ error: 'only the organiser can review' }, 403);
  const item = await env.store.get<any>('feedback:' + id);
  if (!item) return json({ error: 'not found' }, 404);
  if (body.status && ['new', 'approved', 'rejected', 'done'].includes(body.status)) item.status = body.status;
  if (body.note !== undefined) item.note = String(body.note).slice(0, 2000);
  item.reviewedAt = Date.now();
  await env.store.set('feedback:' + id, item);
  return json({ item: { ...item, by: undefined } });
}

// ---------- flight status ----------
const AERO = { unitsPerCall: 2, monthly: 400, reserve: 190, stop: 390 };
const monthKey = () => 'aero-units:' + today().slice(0, 7);

function refreshAfter(f: any, usedUnits: number) {
  const dep = new Date(`${f.date}T${f.dep}:00${TZ_OFFSET}`).getTime();
  const until = dep - Date.now();
  if (until < -(f.mins + 120) * 60e3) return Infinity;
  if (until < 8 * 3600e3) return 30 * 60e3;
  if (until < 48 * 3600e3) return 4 * 3600e3;
  return usedUnits >= AERO.reserve ? 24 * 3600e3 : 12 * 3600e3;
}

const checking = new Map<string, Promise<any>>();
const changed = (now: string | null, ticket: string) => (now && now !== ticket ? now : null);
const hhmmOf = (v?: string) => (v && /\d\d:\d\d/.test(v) ? v.match(/(\d\d:\d\d)/)![1] : null);
const operatingNo = (f: any) => { const m = String(f.operatedBy || '').match(/([A-Z0-9]{2})\s?0*(\d{1,4})\s*$/); return m ? m[1] + m[2] : null; };

let aeroQueue: Promise<unknown> = Promise.resolve();
function aeroFetch(url: string, key: string): Promise<Response> {
  const run = aeroQueue.then(async () => {
    const r = await fetch(url, { headers: { 'X-RapidAPI-Key': key, 'X-RapidAPI-Host': 'aerodatabox.p.rapidapi.com' }, signal: AbortSignal.timeout(10000) });
    await new Promise((res) => setTimeout(res, 1200));
    return r;
  });
  aeroQueue = run.catch(() => {});
  return run;
}

async function aeroFlight(f: any, env: ApiEnv) {
  const no = operatingNo(f) || f.no;
  const url = `https://aerodatabox.p.rapidapi.com/flights/number/${no}/${f.date}?withAircraftImage=false&withLocation=false`;
  let r = await aeroFetch(url, env.rapidKey!);
  let unitsLeft: number | null = null;
  const readUnits = async (res: Response) => {
    for (const [k, v] of res.headers) if (/units?.*remaining/i.test(k) && /^\d+$/.test(v)) { unitsLeft = +v; await env.store.set(monthKey(), Math.max(0, AERO.monthly - +v)); }
  };
  await readUnits(r);
  if (r.status === 429 && unitsLeft !== 0) { await new Promise((res) => setTimeout(res, 2000)); r = await aeroFetch(url, env.rapidKey!); await readUnits(r); }
  if (r.status === 429) {
    if (unitsLeft === 0) { await env.store.set(monthKey(), AERO.monthly); throw new Error('AeroDataBox units used up for this month'); }
    throw new Error('AeroDataBox busy (rate limit)');
  }
  if (r.status === 204) return null;
  if (!r.ok) throw new Error(`AeroDataBox ${r.status}`);
  const arr: any[] = await r.json().catch(() => []);
  const x = arr.find((a) => a.departure?.airport?.iata === f.from) || arr[0];
  if (!x) return null;
  const dep = x.departure || {}, arv = x.arrival || {};
  return {
    checkedAt: Date.now(), status: String(x.status || 'Unknown'), source: no === f.no ? 'AeroDataBox' : `AeroDataBox (${no})`,
    dep: { scheduled: f.dep, revised: hhmmOf(dep.revisedTime?.local) || changed(hhmmOf(dep.scheduledTime?.local), f.dep), terminal: dep.terminal || null, gate: dep.gate || null, checkIn: dep.checkInDesk || null },
    arr: { scheduled: f.arr, revised: hhmmOf(arv.revisedTime?.local) || changed(hhmmOf(arv.scheduledTime?.local), f.arr), terminal: arv.terminal || null, gate: arv.gate || null, belt: arv.baggageBelt || null },
    aircraft: x.aircraft?.model || null,
  };
}

async function checkFlight(f: any, env: ApiEnv) {
  const used = (await env.store.get<number>(monthKey())) || 0;
  if (env.rapidKey && used + AERO.unitsPerCall <= AERO.stop) {
    await env.store.set(monthKey(), used + AERO.unitsPerCall);
    try { const a = await aeroFlight(f, env); if (a) return a; } catch {}
  }
  if (!env.vertexKey && !env.geminiKey) throw new Error('no flight source');
  const prompt = `Look up the current status of flight ${f.no} (${f.airline}) on ${f.date}: ${f.from} ${f.dep} to ${f.to} ${f.arr} local times. Use flight-tracking websites such as FlightAware, Flightradar24 or the airline's site.
Reply with JSON only, no other text: {"status": "Scheduled" | "On time" | "Delayed" | "Departed" | "Landed" | "Cancelled" | "Unknown", "dep": expected local departure "HH:MM" or null, "arr": expected local arrival "HH:MM" or null, "depTerminal": string or null, "depGate": string or null, "arrTerminal": string or null, "source": the website you used}.
If the date is still weeks away and only the schedule is known, use "Scheduled" with the scheduled times. Never guess a gate.`;
  const out = await gemini(env, 'You check flight status on the web and answer with one JSON object.', [{ role: 'user', parts: [{ text: prompt }] }], true);
  const m = out.text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('no JSON in reply');
  const j = JSON.parse(m[0]);
  const t = (v: any) => (typeof v === 'string' && /^\d{1,2}:\d\d$/.test(v) ? v.padStart(5, '0') : null);
  return {
    checkedAt: Date.now(), status: String(j.status || 'Unknown'), source: j.source ? String(j.source).slice(0, 40) : null,
    dep: { scheduled: f.dep, revised: t(j.dep), terminal: j.depTerminal || null, gate: j.depGate || null },
    arr: { scheduled: f.arr, revised: t(j.arr), terminal: j.arrTerminal || null },
  };
}

async function flights(url: URL, env: ApiEnv) {
  const base = baseOf(url.searchParams.get('base') || undefined);
  const out: Record<string, any> = {};
  await Promise.all((base?.flights || []).map(async (f: any) => {
    const key = `flight:${f.no}:${f.date}`;
    let rec = await env.store.get<any>(key);
    if (rec?.error && !rec.checkedAt) rec = null;
    const used = (await env.store.get<number>(monthKey())) || 0;
    const due = !rec || Date.now() - (rec.checkedAt || rec.triedAt || 0) > refreshAfter(f, used);
    if (due && (env.rapidKey || env.vertexKey || env.geminiKey)) {
      if (!checking.has(key)) checking.set(key, checkFlight(f, env).finally(() => checking.delete(key)));
      try { rec = await checking.get(key); await env.store.set(key, rec); }
      catch { rec = { ...(rec || {}), triedAt: Date.now(), error: rec?.checkedAt ? undefined : 'Could not check yet' }; await env.store.set(key, rec); }
    }
    out[f.id] = rec || { error: 'Not checked yet' };
  }));
  return json({ flights: out });
}
