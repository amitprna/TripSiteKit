import { Fragment, type ReactNode } from 'react';
import { trip } from '../lib/data';

// Light formatting for plain text: places bold, local-language words in italics, times and prices in their own colour.
// Driven automatically by trip.json so any destination highlights its own places, words, and currencies.

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const localWords = [...new Set([
  ...(trip.richText?.localWords || []),
  ...(trip.phrases || []).map(([w]) => w),
  ...((trip.food?.words || []) as [string, string][]).map(([w]) => w),
].filter((w) => w && w.length > 2))].sort((a, b) => b.length - a.length);

const places = [...new Set([
  trip.trip.city,
  trip.trip.country,
  ...(trip.richText?.extraPlaces || []),
  ...Object.values(trip.places || {}).map((p) => p.name.split(',')[0]),
  ...Object.values(trip.nearby || {}).flatMap((g) => g.items.map((x) => x.name)),
  ...(trip.dayTrips || []).map((d) => d.name),
  ...(trip.weekend?.options || []).flatMap((o) => [o.name, ...(o.stops || []).map((s) => s.name)]),
  ...(trip.excursions || []).flatMap((e) => (e.stops || []).map((s) => s.name)),
].filter((n) => n && n.length > 2))].sort((a, b) => b.length - a.length);

const partsRe: string[] = [];
if (localWords.length) partsRe.push(`(?<de>(?<![\\w-])(?:${localWords.map(esc).join('|')})(?![\\w-]))`);
if (places.length) partsRe.push(`(?<place>(?<![\\w-])(?:${places.map(esc).join('|')})(?![\\w-]))`);
partsRe.push(`(?<time>\\b(?:[01]?\\d|2[0-3]):[0-5]\\d\\b)`);
partsRe.push(`(?<price>(?:€|\\$|£|¥|₹|ISK\\s?|CHF\\s?|NOK\\s?|SEK\\s?|DKK\\s?|USD\\s?|GBP\\s?|AUD\\s?|SGD\\s?)\\d[\\d,.]*(?:\\s?[–-]\\s?(?:€|\\$|£|¥|₹|ISK\\s?|CHF\\s?)?\\d[\\d,.]*)?|\\d[\\d,.]*\\s?(?:€|euro|euros|ISK|CHF|Kč|JPY|USD|GBP|INR|kr)(?![\\w]))`);

const RE = new RegExp(partsRe.join('|'), 'g');

export function rich(text: string, keyBase = ''): ReactNode[] {
  const out: ReactNode[] = []; let last = 0; let m: RegExpExecArray | null; let i = 0;
  RE.lastIndex = 0;
  while ((m = RE.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const g = m.groups || {};
    const kind = g.de ? 'de' : g.place ? 'place' : g.time ? 'time' : 'price';
    out.push(<span key={keyBase + i++} className={'rx-' + kind}>{m[0]}</span>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Rich({ children }: { children: string }) {
  return <>{rich(children)}</>;
}

function inline(s: string, k: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\{\{(.+?)\}\}|\[([^\]]+)\]\((https?:[^)\s]+)\)|(^|\s)\*(?!\*)(\S.*?)\*(?!\*)/g;
  let last = 0; let m: RegExpExecArray | null; let i = 0;
  while ((m = re.exec(s))) {
    if (m.index > last) parts.push(...rich(s.slice(last, m.index), `${k}t${i}`));
    if (m[1]) parts.push(<b key={`${k}b${i}`} className="rx-place">{m[1]}</b>);
    else if (m[2]) parts.push(<span key={`${k}d${i}`} className="rx-de">{m[2]}</span>);
    else if (m[3]) parts.push(<a key={`${k}a${i}`} href={m[4]} target="_blank" rel="noopener">{m[3]}</a>);
    else parts.push(<Fragment key={`${k}i${i}`}>{m[5]}<i>{m[6]}</i></Fragment>);
    last = m.index + m[0].length; i++;
  }
  if (last < s.length) parts.push(...rich(s.slice(last), `${k}e`));
  return parts;
}

export function Md({ text }: { text: string }) {
  const lines = text.split('\n');
  const blocks: ReactNode[] = []; let list: ReactNode[] = [];
  const flush = (k: number) => { if (list.length) { blocks.push(<ul key={'u' + k}>{list}</ul>); list = []; } };
  lines.forEach((line, i) => {
    const b = line.match(/^\s*(?:[-*•]|\d+\.)\s+(.*)$/);
    if (b) { list.push(<li key={i}>{inline(b[1], 'l' + i)}</li>); return; }
    flush(i);
    const h = line.match(/^#{1,3}\s+(.*)$/);
    if (h) { blocks.push(<h4 key={i}>{inline(h[1], 'h' + i)}</h4>); return; }
    if (line.trim()) blocks.push(<p key={i}>{inline(line, 'p' + i)}</p>);
  });
  flush(lines.length);
  return <div className="md">{blocks}</div>;
}
