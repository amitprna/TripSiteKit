// Runs the API inside the Vite dev server at /api/*. Secrets come from .env.local (gitignored);
// the Gemini key is read from the file GEMINI_ENV_FILE points to, so it is never copied.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { handle } from './api';
import { fileStore } from './store';

function readKey(file: string | undefined, name: string) {
  if (!file) return undefined;
  try { return readFileSync(resolve(file), 'utf8').match(new RegExp(`^${name}=(.+)$`, 'm'))?.[1].trim(); } catch { return undefined; }
}

export function tripApi(env: Record<string, string>): Plugin {
  const store = fileStore(resolve('data/local-db.json'));
  const apiEnv = {
    store,
    geminiKey: env.GEMINI_API_KEY || readKey(env.GEMINI_ENV_FILE, 'GEMINI_API_KEY'),
    vertexKey: env.VERTEX_API_KEY, vertexProject: env.VERTEX_PROJECT, vertexLocation: env.VERTEX_LOCATION,
    rapidKey: env.RAPIDAPI_KEY,
    ownerHashes: (env.OWNER_HASHES || '').split(',').filter(Boolean),
  };
  return {
    name: 'trip-api',
    configureServer(server) {
      console.log(`[trip-api] AI via ${apiEnv.vertexKey ? `Vertex (${apiEnv.vertexProject})` : apiEnv.geminiKey ? 'AI Studio' : 'nothing (no key)'}, flight status via ${apiEnv.rapidKey ? 'AeroDataBox (RapidAPI), then web search' : 'web search'}, organiser passphrases: ${apiEnv.ownerHashes.length}`);
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next();
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(c as Buffer);
        const body = chunks.length ? Buffer.concat(chunks) : undefined;
        const request = new Request(`http://localhost${req.url}`, { method: req.method, headers: req.headers as any, body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body });
        try {
          const r = await handle(request, apiEnv);
          res.statusCode = r.status;
          r.headers.forEach((v, k) => res.setHeader(k, v));
          if (r.body && /ndjson|event-stream/.test(r.headers.get('content-type') || '')) {
            const reader = r.body.getReader();
            for (;;) { const { value, done } = await reader.read(); if (done) break; res.write(Buffer.from(value)); }
            res.end();
          } else res.end(Buffer.from(await r.arrayBuffer()));
        } catch (e) {
          console.error('[trip-api]', e);
          res.statusCode = 500; res.end('{"error":"server error"}');
        }
      });
    },
  };
}
