import type { CorsOptionsDelegate, CorsRequest } from 'cors';
import type { NextFunction, Request, Response } from 'express';

const isProduction = process.env.NODE_ENV === 'production';

/**
 * Basic security headers (no extra dependency needed).
 * CSP is intentionally not set here because the app loads Google Maps and
 * Vite dev assets; add one once the required origins are known.
 */
export function securityHeaders(req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), payment=()');
  if (isProduction && req.secure) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

/**
 * API responses can contain private business data. Tell browsers and proxies
 * not to store them, so pressing Back after logout or using a shared
 * computer does not reveal cached data.
 */
export function noStoreApi(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
}

/**
 * Only the app itself (same host) and origins listed in FRONTEND_URL /
 * ALLOWED_ORIGINS (comma separated) may make credentialed cross-origin calls.
 * Previously any website could read a logged-in user's data with their cookie.
 */
function configuredOrigins(): Set<string> {
  const raw = [process.env.FRONTEND_URL, process.env.ALLOWED_ORIGINS].filter(Boolean).join(',');
  const set = new Set<string>();
  for (const item of raw.split(',')) {
    const trimmed = item.trim().replace(/\/+$/, '');
    if (trimmed) set.add(trimmed);
  }
  return set;
}

export const corsOptions: CorsOptionsDelegate<CorsRequest> = (req, callback) => {
  const origin = req.headers.origin;
  if (!origin) {
    callback(null, { origin: false });
    return;
  }
  let sameHost = false;
  try {
    sameHost = new URL(origin).host === req.headers.host;
  } catch {
    sameHost = false;
  }
  const allowed = sameHost || configuredOrigins().has(origin.replace(/\/+$/, ''));
  callback(null, { origin: allowed ? origin : false, credentials: true });
};

/**
 * Small in-memory rate limiter for login-type endpoints to slow down
 * password / passcode guessing.
 */
export function rateLimit({ windowMs, max, message }: { windowMs: number; max: number; message: string }) {
  const hits = new Map<string, number[]>();

  // Periodically drop old entries so memory does not grow forever.
  setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, list] of hits) {
      const fresh = list.filter((t) => t > cutoff);
      if (fresh.length) hits.set(key, fresh);
      else hits.delete(key);
    }
  }, windowMs).unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'unknown'}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (list.length >= max) {
      res.setHeader('Retry-After', String(Math.ceil(windowMs / 1000)));
      res.status(429).json({ detail: message });
      return;
    }
    hits.set(key, list);
    // Only failed attempts count, so normal logins (e.g. a shared demo account) are not blocked.
    res.on('finish', () => {
      if (res.statusCode >= 400 && res.statusCode !== 429) {
        const current = hits.get(key) ?? [];
        current.push(Date.now());
        hits.set(key, current);
      }
    });
    next();
  };
}

export const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  max: 10,
  message: 'Too many attempts. Please wait 15 minutes and try again.',
});

/** Unknown /api/* paths return JSON 404 instead of falling through to the SPA. */
export function apiNotFound(_req: Request, res: Response) {
  res.status(404).json({ detail: 'Not found' });
}

/**
 * Last-resort error handler: logs the real error on the server and sends the
 * client a generic message, so stack traces, file paths and internal details
 * never reach the browser.
 */
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  const e = err as { status?: number; statusCode?: number; type?: string; code?: string; message?: string };
  let status = e?.status || e?.statusCode || 500;
  let detail = 'Something went wrong. Please try again later.';

  if (e?.type === 'entity.too.large' || e?.code === 'LIMIT_FILE_SIZE') {
    status = 413;
    detail = 'Upload is too large.';
  } else if (e?.type === 'entity.parse.failed') {
    status = 400;
    detail = 'Invalid request body.';
  } else if (e?.message === 'Only image uploads are allowed') {
    status = 400;
    detail = e.message;
  } else if (status < 500) {
    detail = 'Invalid request.';
  }

  console.error(`[${req.method} ${req.originalUrl}]`, err);
  if (res.headersSent) return;
  res.status(status).json({ detail });
}
