import express, { type Express, type RequestHandler } from 'express';
import cors from 'cors';
import { authRouter } from './auth.js';
import { adminRouter } from './adminRoutes.js';
import { apiRouter } from './routes.js';
import { apiNotFound, authLimiter, corsOptions, noStoreApi, securityHeaders } from './security.js';

/**
 * Registers the security middleware and every /api route on an Express app.
 * Shared by the local server (server.ts) and the Vercel function (server/vercel.ts).
 * The caller adds frontend serving and the final error handler.
 */
export function buildApi(app: Express, options: { beforeRoutes?: RequestHandler } = {}): Express {
  app.set('trust proxy', true);
  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(cors(corsOptions));
  app.use(express.json({ limit: '1mb' }));

  // Private data must never be cached by the browser or proxies.
  app.use('/api', noStoreApi);

  // Slow down password and passcode guessing.
  app.use(['/api/auth/login', '/api/auth/register', '/api/admin/login', '/api/admin/claim'], authLimiter);

  if (options.beforeRoutes) app.use('/api', options.beforeRoutes);

  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api', apiRouter);
  app.use('/api', apiNotFound);
  return app;
}
