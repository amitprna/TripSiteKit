// Key-value store. Dev: one JSON file (data/local-db.json, gitignored). Deployed: DynamoDB with the same interface.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

export interface Store {
  get<T = unknown>(key: string): Promise<T | null>;
  set(key: string, value: unknown): Promise<void>;
  list<T = unknown>(prefix: string): Promise<T[]>;
}

export function fileStore(path: string): Store {
  let data: Record<string, unknown> = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8') || '{}') : {};
  let timer: NodeJS.Timeout | null = null;
  const flush = () => { timer = null; writeFileSync(path, JSON.stringify(data, null, 1)); };
  return {
    async get(key) { return (data[key] as any) ?? null; },
    async set(key, value) { data[key] = value; if (!timer) timer = setTimeout(flush, 150); },
    async list(prefix) { return Object.entries(data).filter(([k]) => k.startsWith(prefix)).map(([, v]) => v as any); },
  };
}
