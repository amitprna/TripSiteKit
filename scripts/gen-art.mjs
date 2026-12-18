// Generates watercolour illustrations and map badges with Gemini from scripts/art-subjects.json,
// removes the white background cleanly for dark mode, and saves compressed .webp files in public/art/<style>/.
// Usage: node --env-file=.env.local scripts/gen-art.mjs [paint|badge|mini|scene] [key ...] [--force]
import { mkdir, writeFile, access, readFile } from 'node:fs/promises';
import sharp from 'sharp';

const VERTEX = process.env.VERTEX_API_KEY && process.env.VERTEX_PROJECT;
const KEY = VERTEX ? process.env.VERTEX_API_KEY : process.env.GEMINI_API_KEY;
if (!KEY) { console.error('No key: set VERTEX_API_KEY + VERTEX_PROJECT (Vertex) or GEMINI_API_KEY (AI Studio)'); process.exit(1); }

const args = process.argv.slice(2);
const force = args.includes('--force');
const rest = args.filter((a) => a !== '--force');
const style = ['paint', 'badge', 'mini', 'scene'].includes(rest[0]) ? rest.shift() : 'paint';

const STYLES = {
  paint: 'A loose watercolour and ink sketch illustration, travel-journal style, soft muted washes (slate blue, moss green, warm terracotta, ochre), fine ink outlines. Single subject centred with soft edges fading out. Pure plain white background (#FFFFFF), no shadow on the background, no text, no letters, no border.',
  badge: 'A cute flat cartoon illustration like a sticker on an illustrated travel map: simple bold shapes, clean dark-brown outlines, soft flat colours (brick red, slate blue, moss green, cream, warm stone) with light shading. Compact and readable at a small size. Single subject centred. Pure plain white background (#FFFFFF), no shadow on the background, no text, no letters, no border, no frame.',
  mini: 'A small isometric 3D miniature illustration, soft matte clay-like materials, gentle daylight, muted natural colours, crisp clean edges. Single object centred, floating. Pure plain white background (#FFFFFF), no shadow, no text, no letters, no border.',
  scene: 'A wide, calm watercolour landscape painting, travel-journal style, soft muted washes, fine ink details. Large quiet sky across the top half, calm middle because a card sits over it, main landmark on one side third. Fills frame edge to edge. No text, no letters, no border.',
};

const SUBJECTS = JSON.parse(await readFile(new URL('./art-subjects.json', import.meta.url), 'utf8'));
const styleMap = SUBJECTS[style] || {};
const keys = rest.length ? rest : Object.keys(styleMap);
if (!keys.length) { console.log(`No subjects defined under "${style}" in scripts/art-subjects.json.`); process.exit(0); }

const models = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY || KEY } }).then((r) => r.json()).catch(() => ({}));
const names = (models.models || []).map((m) => m.name.replace('models/', ''));
const genUrl = (model) => VERTEX
  ? `https://aiplatform.googleapis.com/v1/projects/${process.env.VERTEX_PROJECT}/locations/${process.env.VERTEX_IMAGE_LOCATION || 'us-central1'}/publishers/google/models/${model}:generateContent`
  : `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
const ver = (n) => (n.match(/gemini-(\d+(?:\.\d+)?)/) || [0, 0])[1] * 1;
const MODEL = process.env.IMAGE_MODEL || names.filter((n) => /^gemini-[\d.]+-flash-image$/.test(n)).sort((a, b) => ver(b) - ver(a))[0];
if (!MODEL) { console.error('No flash image model available for this key'); process.exit(1); }
console.log(`Model: ${MODEL}, style: ${style}`);

const outDir = new URL(`../public/art/${style}/`, import.meta.url);
const rawDir = new URL(`../public/art/raw/${style}/`, import.meta.url);
await mkdir(outDir, { recursive: true }); await mkdir(rawDir, { recursive: true });

async function cutout(buf) {
  const img = sharp(buf).ensureAlpha();
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info; const seen = new Uint8Array(w * h);
  const white = (i) => data[i * 4] > 236 && data[i * 4 + 1] > 236 && data[i * 4 + 2] > 236;
  const q = [];
  for (let x = 0; x < w; x++) q.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) q.push(y * w, y * w + w - 1);
  while (q.length) {
    const i = q.pop(); if (seen[i] || !white(i)) continue; seen[i] = 1; data[i * 4 + 3] = 0;
    const x = i % w, y = (i / w) | 0;
    if (x > 0) q.push(i - 1); if (x < w - 1) q.push(i + 1); if (y > 0) q.push(i - w); if (y < h - 1) q.push(i + w);
  }
  for (let i = 0; i < w * h; i++) {
    if (seen[i]) continue; const x = i % w, y = (i / w) | 0;
    const near = (x > 0 && seen[i - 1]) || (x < w - 1 && seen[i + 1]) || (y > 0 && seen[i - w]) || (y < h - 1 && seen[i + w]);
    if (near) { const m = Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]); data[i * 4 + 3] = Math.max(0, Math.min(255, (255 - m) * 4)); }
  }
  return sharp(data, { raw: { width: w, height: h, channels: 4 } }).trim({ threshold: 1 }).resize(420, 420, { fit: 'inside' }).webp({ quality: 86, alphaQuality: 90 }).toBuffer();
}

let made = 0;
for (const key of keys) {
  const file = new URL(`${key}.webp`, outDir);
  if (!force) { try { await access(file); continue; } catch {} }
  const subject = styleMap[key];
  if (!subject) { console.warn(`${key}: no subject in art-subjects.json`); continue; }
  const prompt = `${STYLES[style]} Subject: ${subject}.`;
  for (let attempt = 1; attempt <= 5; attempt++) {
    const res = await fetch(genUrl(MODEL), {
      method: 'POST', headers: { 'x-goog-api-key': KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: style === 'scene' ? '16:9' : '1:1' } } }),
    });
    const j = await res.json();
    if (!res.ok) {
      console.warn(`${key}: HTTP ${res.status} ${String(j.error?.message || '').slice(0, 140)}`);
      if (res.status === 402 || res.status === 403 || (res.status === 429 && /PerDay/.test(JSON.stringify(j)))) process.exit(2);
      await new Promise((r) => setTimeout(r, 12000 * attempt)); continue;
    }
    const part = j.candidates?.[0]?.content?.parts?.find((p) => p.inlineData);
    if (!part) { console.warn(`${key}: no image in reply`); continue; }
    const raw = Buffer.from(part.inlineData.data, 'base64');
    await writeFile(new URL(`${key}.png`, rawDir), raw);
    await writeFile(file, style === 'scene' ? await sharp(raw).resize(1920, 1080, { fit: 'cover' }).webp({ quality: 80 }).toBuffer() : await cutout(raw));
    made++; console.log(`${key}: ok`); break;
  }
}
console.log(`Done: ${made} new image(s) in public/art/${style}/`);
