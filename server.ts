import './server/env.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { authRouter } from './server/auth.js';
import { adminRouter } from './server/adminRoutes.js';
import { apiRouter } from './server/routes.js';
import { initDatabase } from './server/db.js';
import { db } from './server/store.js';
import {
  apiNotFound,
  authLimiter,
  corsOptions,
  errorHandler,
  noStoreApi,
  securityHeaders,
} from './server/security.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
function resolvePort(): number {
  const portFlagIdx = process.argv.indexOf('--port');
  if (portFlagIdx !== -1 && process.argv[portFlagIdx + 1]) {
    const parsed = Number(process.argv[portFlagIdx + 1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  if (process.env.DEFAULT_APP_PORT) {
    const parsed = Number(process.env.DEFAULT_APP_PORT);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  if (process.env.PORT && process.env.PORT !== process.env.NGINX_PORT) {
    const parsed = Number(process.env.PORT);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 3000;
}
const PORT = resolvePort();

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(cors(corsOptions));
  app.use(express.json({ limit: '1mb' }));

  // Private data must never be cached by the browser or proxies.
  app.use('/api', noStoreApi);

  // Slow down password and passcode guessing.
  app.use(['/api/auth/login', '/api/auth/register', '/api/admin/login', '/api/admin/claim'], authLimiter);

  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api', apiRouter);
  app.use('/api', apiNotFound);

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { dotfiles: 'deny' }));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      configFile: path.resolve(__dirname, 'frontend/vite.config.js'),
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.use(errorHandler);

  await initDatabase(db);

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LocalBiz AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
