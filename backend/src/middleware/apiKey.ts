import { Request, Response, NextFunction } from 'express';
import { apiKeyService } from '../services/apiKeyService';

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 60;
const hits = new Map<string, { count: number; resetAt: number }>();

function extractKey(req: Request): string | null {
  const header = req.header('x-api-key');
  if (header && header.trim()) return header.trim();
  const auth = req.header('authorization');
  if (auth) {
    const m = /^Bearer\s+(.+)$/i.exec(auth.trim());
    if (m) return m[1].trim();
  }
  return null;
}

export function rateLimited(id: string): boolean {
  const now = Date.now();
  if (hits.size > 1000) {
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
  }
  const entry = hits.get(id);
  if (!entry || entry.resetAt <= now) {
    hits.set(id, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_REQUESTS;
}

/**
 * Protects /api/v1/ext/* with a per-user API key (header X-API-Key or
 * Authorization: Bearer). Sets req.user like the session middleware does.
 * Handlers may set res.locals.extCreated for the log line.
 */
export async function requireApiKey(req: Request, res: Response, next: NextFunction) {
  try {
    const provided = extractKey(req);
    const auth = provided ? await apiKeyService.authenticate(provided) : null;
    if (!provided || !auth) {
      return res.status(401).json({ error: 'Invalid API key' });
    }
    if (rateLimited(auth.keyId)) {
      return res.status(429).json({ error: 'rate_limited' });
    }
    req.user = { id: auth.userId };
    res.on('finish', () => {
      console.log(
        `[ext] ${req.method} ${req.originalUrl.split('?')[0]} key=${provided.slice(0, 6)}… ip=${req.ip} status=${res.statusCode} created=${res.locals.extCreated ?? 0}`
      );
    });
    next();
  } catch (err) {
    next(err);
  }
}
