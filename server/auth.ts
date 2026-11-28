import crypto from 'node:crypto';
import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { db, uuid, User } from './store.js';

if (!process.env.SECRET_KEY) {
  console.warn(
    'WARNING: SECRET_KEY is not set. A random key is used, so all sessions end when the server restarts. Set SECRET_KEY in .env.',
  );
}
const SECRET_KEY = process.env.SECRET_KEY || crypto.randomBytes(32).toString('hex');
const SESSION_COOKIE = 'localbiz_session';

export interface AuthenticatedRequest extends Request {
  user?: User;
}

export function toUserResponse(user: User) {
  return {
    id: user.id,
    email: user.email,
    full_name: user.full_name,
    role: user.role,
    created_at: user.created_at,
  };
}

export function issueAccessToken(user: User): string {
  return jwt.sign(
    { sub: user.id, email: user.email, full_name: user.full_name, role: user.role },
    SECRET_KEY,
    { expiresIn: '7d' },
  );
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    cookies[key] = val;
  }
  return cookies;
}

function isHttpsRequest(req: Request): boolean {
  const origin = String(req.headers.origin || '');
  const referer = String(req.headers.referer || '');
  return Boolean(
    req.secure ||
      req.headers['x-forwarded-proto'] === 'https' ||
      origin.startsWith('https://') ||
      referer.startsWith('https://'),
  );
}

export function setSessionCookie(req: Request, res: Response, token: string) {
  const isHttps = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${7 * 24 * 60 * 60}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response) {
  const isHttps = isHttpsRequest(req);
  const parts = [`${SESSION_COOKIE}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ detail: 'Platform administrator access required' });
    return;
  }
  next();
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  let token = '';
  let fromCookie = false;

  if (header && header.startsWith('Bearer ')) {
    token = header.slice('Bearer '.length).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[SESSION_COOKIE]) {
      token = cookies[SESSION_COOKIE];
      fromCookie = true;
    }
  }

  if (!token) {
    res.status(401).json({ detail: 'Not authenticated' });
    return;
  }

  if (fromCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
    const origin = req.headers.origin;
    const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
    const hasCustomHeader = Boolean(req.headers['x-requested-with']);
    let originMatches = false;
    if (origin && host) {
      try {
        originMatches = new URL(origin).host === host;
      } catch {
        originMatches = false;
      }
    }
    if (!originMatches && !hasCustomHeader) {
      res.status(403).json({ detail: 'Cross-site request blocked' });
      return;
    }
  }

  try {
    const payload = jwt.verify(token, SECRET_KEY, { algorithms: ['HS256'] }) as {
      sub: string;
      email?: string;
      full_name?: string;
      role?: string;
    };
    let user = db.users.get(payload.sub);
    if (!user && payload.email) {
      user = {
        id: payload.sub,
        email: payload.email,
        full_name: payload.full_name || payload.email.split('@')[0],
        password_hash: '',
        role: payload.role || 'owner',
        created_at: new Date().toISOString(),
      };
      db.users.set(user.id, user);
    }
    if (!user) {
      res.status(401).json({ detail: 'User not found' });
      return;
    }
    req.user = user;
    next();
  } catch {
    res.status(401).json({ detail: 'Invalid or expired token' });
  }
}

export const authRouter = Router();

authRouter.post('/register', async (req: Request, res: Response) => {
  const { email, password, full_name } = req.body ?? {};
  if (!email || !password || !full_name) {
    res.status(400).json({ detail: 'Email, password, and full name are required' });
    return;
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    res.status(400).json({ detail: 'Please enter a valid email address' });
    return;
  }
  if (normalizedEmail.length > 254) {
    res.status(400).json({ detail: 'Email address is too long' });
    return;
  }
  const trimmedName = String(full_name).trim();
  if (trimmedName.length < 2 || trimmedName.length > 100) {
    res.status(400).json({ detail: 'Full name must be between 2 and 100 characters' });
    return;
  }
  // Same rules as the register form in frontend/src/pages/Register.jsx.
  const rawPassword = String(password);
  if (rawPassword.length < 8 || rawPassword.length > 128) {
    res.status(400).json({ detail: 'Password must be between 8 and 128 characters' });
    return;
  }
  if (!/[A-Za-z]/.test(rawPassword) || !/\d/.test(rawPassword)) {
    res.status(400).json({ detail: 'Password must contain at least one letter and one number' });
    return;
  }

  const existing = Array.from(db.users.values()).find((u) => u.email === normalizedEmail);
  if (existing) {
    res.status(400).json({ detail: 'Email already registered' });
    return;
  }

  const password_hash = await bcrypt.hash(rawPassword, 10);
  const user: User = {
    id: uuid(),
    email: normalizedEmail,
    full_name: trimmedName,
    password_hash,
    role: 'owner',
    created_at: new Date().toISOString(),
  };
  db.users.set(user.id, user);

  const access_token = jwt.sign(
    { sub: user.id, email: user.email, full_name: user.full_name, role: user.role },
    SECRET_KEY,
    { expiresIn: '7d' },
  );

  setSessionCookie(req, res, access_token);
  res.status(201).json({
    access_token,
    user: toUserResponse(user),
  });
});

authRouter.post('/login', async (req: Request, res: Response) => {
  const { email, password } = req.body ?? {};
  if (!email || !password) {
    res.status(401).json({ detail: 'Invalid credentials' });
    return;
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const user = Array.from(db.users.values()).find((u) => u.email === normalizedEmail);
  if (!user || !user.password_hash) {
    res.status(401).json({ detail: 'Invalid credentials' });
    return;
  }

  const ok = await bcrypt.compare(String(password), user.password_hash);
  if (!ok) {
    res.status(401).json({ detail: 'Invalid credentials' });
    return;
  }

  const access_token = jwt.sign(
    { sub: user.id, email: user.email, full_name: user.full_name, role: user.role },
    SECRET_KEY,
    { expiresIn: '7d' },
  );

  setSessionCookie(req, res, access_token);
  res.json({
    access_token,
    user: toUserResponse(user),
  });
});

authRouter.post('/logout', (req: Request, res: Response) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json(toUserResponse(req.user!));
});

authRouter.put('/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { full_name } = req.body ?? {};
  if (!full_name || String(full_name).trim().length < 2) {
    res.status(400).json({ detail: 'Full name must be at least 2 characters' });
    return;
  }
  req.user!.full_name = String(full_name).trim();
  db.users.set(req.user!.id, req.user!);
  res.json(toUserResponse(req.user!));
});
