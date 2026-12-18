// Splits data/geo.json in two so the site opens faster:
//   data/geo-core.json     what the first screen needs (day routes, live-train approach lines, river, parks, evening routes)
//   data/geo-context.json  map background loaded right after (roads, country borders, lakes, walk paths, regions)
// Runs automatically before `npm run dev` and `npm run build`. The build scripts keep writing data/geo.json as before.
import { readFile, writeFile } from 'node:fs/promises';

const geo = JSON.parse(await readFile(new URL('../data/geo.json', import.meta.url), 'utf8'));
const LATER = ['roads', 'countries', 'lakes', 'walks', 'regions'];
const core = {}, context = {};
for (const [k, v] of Object.entries(geo)) (LATER.includes(k) ? context : core)[k] = v;
const write = async (name, obj) => {
  const url = new URL('../data/' + name, import.meta.url); const next = JSON.stringify(obj);
  const prev = await readFile(url, 'utf8').catch(() => '');
  if (prev !== next) await writeFile(url, next); // untouched files keep the dev server from reloading
  return (next.length / 1024).toFixed(0) + ' KB';
};
console.log('geo-core.json', await write('geo-core.json', core), '· geo-context.json', await write('geo-context.json', context));
