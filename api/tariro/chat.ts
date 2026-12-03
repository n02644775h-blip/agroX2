import firebaseConfigJson from '../../firebase-applet-config.json';
import { runIsomorphicTariroChat } from '../../src/services/tariroEngineShared';
import type { Product, User } from '../../src/types';

function decodeFirestoreValue(val: any): any {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    return Array.isArray(val.arrayValue?.values)
      ? val.arrayValue.values.map(decodeFirestoreValue)
      : [];
  }
  if ('mapValue' in val) {
    const out: Record<string, any> = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

async function fetchPublicCollection(name: string): Promise<any[]> {
  try {
    const projectId = firebaseConfigJson.projectId;
    const databaseId = firebaseConfigJson.firestoreDatabaseId || '(default)';
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/${encodeURIComponent(name)}?pageSize=60`;
    const res = await fetch(url, { signal: AbortSignal.timeout(3500) });
    if (!res.ok) return [];
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('application/json')) return [];
    const json: any = await res.json();
    const docs = Array.isArray(json?.documents) ? json.documents : [];
    return docs.map((d: any) => {
      const id = String(d.name || '').split('/').pop() || '';
      const out: Record<string, any> = { id };
      for (const [k, v] of Object.entries(d.fields || {})) {
        out[k] = decodeFirestoreValue(v);
      }
      return out;
    });
  } catch {
    return [];
  }
}

export default async function handler(req: any, res: any) {
  res.setHeader('Content-Type', 'application/json');
  if (req.method === 'OPTIONS') {
    return res.status(200).json({ ok: true });
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const { message, history, language, userId } = body;
    const authHeader = String(req.headers?.authorization || '');
    const isDemo =
      authHeader.includes('token_demo-') ||
      String(userId || '').startsWith('demo-');

    let products: Product[] = [];
    let sellers: User[] = [];
    if (!isDemo) {
      const [rawProds, rawUsers] = await Promise.all([
        fetchPublicCollection('products'),
        fetchPublicCollection('users')
      ]);
      products = rawProds.filter((p) => p?.name);
      sellers = rawUsers.filter((u) => u?.role === 'farmer' || u?.role === 'fodder_supplier');
    }

    const result = runIsomorphicTariroChat(
      { message, history, language },
      { products, sellers }
    );
    return res.status(200).json(result);
  } catch (err: any) {
    return res.status(400).json({
      error: err?.message || 'TARIRO could not process your question right now.',
      code: 'TARIRO_REQUEST_ERROR'
    });
  }
}
