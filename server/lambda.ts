// AWS Lambda entry: the same handler as the dev server (server/api.ts), with DynamoDB as the store,
// keys from SSM Parameter Store, and streamed responses (chat answers appear as they are written).
// Reached only through CloudFront, which adds a secret header; direct calls to the function URL are refused.
import { DynamoDBClient, GetItemCommand, PutItemCommand, ScanCommand } from '@aws-sdk/client-dynamodb';
import { GetParametersCommand, SSMClient } from '@aws-sdk/client-ssm';
import { handle, type ApiEnv } from './api';
import type { Store } from './store';

declare const awslambda: any; // provided by the Lambda Node.js runtime

const ddb = new DynamoDBClient({});
const ssm = new SSMClient({});
const TABLE = process.env.TABLE!;

/** Key-value store on one DynamoDB table: k (string key), v (JSON string). Small data, so list() scans. */
const store: Store = {
  async get(key) {
    const r = await ddb.send(new GetItemCommand({ TableName: TABLE, Key: { k: { S: key } } }));
    return r.Item?.v?.S ? JSON.parse(r.Item.v.S) : null;
  },
  async set(key, value) {
    await ddb.send(new PutItemCommand({ TableName: TABLE, Item: { k: { S: key }, v: { S: JSON.stringify(value) } } }));
  },
  async list(prefix) {
    const out: any[] = []; let start: any;
    do {
      const r = await ddb.send(new ScanCommand({ TableName: TABLE, FilterExpression: 'begins_with(k, :p)', ExpressionAttributeValues: { ':p': { S: prefix } }, ExclusiveStartKey: start }));
      for (const it of r.Items || []) if (it.v?.S) out.push(JSON.parse(it.v.S));
      start = r.LastEvaluatedKey;
    } while (start);
    return out;
  },
};

// Keys are read once and kept for 5 minutes (a changed key takes effect within that time).
let env: ApiEnv | null = null; let envAt = 0;
async function getEnv(): Promise<ApiEnv> {
  if (env && Date.now() - envAt < 5 * 60e3) return env;
  const p = process.env.PARAM_PREFIX || '/trip-planner';
  const names = ['vertex-api-key', 'gemini-api-key', 'rapidapi-key', 'owner-hashes'].map((n) => `${p}/${n}`);
  const r = await ssm.send(new GetParametersCommand({ Names: names, WithDecryption: true }));
  const val = (n: string) => r.Parameters?.find((x) => x.Name === `${p}/${n}`)?.Value || undefined;
  env = {
    store,
    vertexKey: val('vertex-api-key'), geminiKey: val('gemini-api-key'), rapidKey: val('rapidapi-key'),
    vertexProject: process.env.VERTEX_PROJECT || undefined, vertexLocation: process.env.VERTEX_LOCATION || 'global',
    ownerHashes: (val('owner-hashes') || '').split(',').map((s) => s.trim()).filter(Boolean),
  };
  envAt = Date.now();
  return env;
}

export const handler = awslambda.streamifyResponse(async (event: any, responseStream: any) => {
  const send = (status: number, body: string, type = 'application/json') => {
    const out = awslambda.HttpResponseStream.from(responseStream, { statusCode: status, headers: { 'content-type': type } });
    out.write(body); out.end();
  };
  const headers: Record<string, string> = event.headers || {};
  if (!process.env.ORIGIN_SECRET || headers['x-origin-secret'] !== process.env.ORIGIN_SECRET) return send(403, '{"error":"forbidden"}');

  const qs = event.rawQueryString ? '?' + event.rawQueryString : '';
  const method = event.requestContext?.http?.method || 'GET';
  const body = event.body ? (event.isBase64Encoded ? Buffer.from(event.body, 'base64') : event.body) : undefined;
  const req = new Request(`https://trip.local${event.rawPath || '/'}${qs}`, { method, headers, body: method === 'GET' || method === 'HEAD' ? undefined : body });

  let res: Response;
  try { res = await handle(req, await getEnv()); }
  catch (e) { console.error('[lambda]', e); return send(500, '{"error":"server error"}'); }

  const hdrs: Record<string, string> = {};
  res.headers.forEach((v, k) => { hdrs[k] = v; });
  const out = awslambda.HttpResponseStream.from(responseStream, { statusCode: res.status, headers: hdrs });
  if (res.body) {
    const reader = res.body.getReader();
    for (;;) { const { value, done } = await reader.read(); if (done) break; out.write(value); }
  }
  out.end();
});
