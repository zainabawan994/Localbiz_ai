/**
 * Vercel serverless entry point for the /api routes.
 *
 * On Vercel many short-lived copies of this function run at once and each can
 * be frozen as soon as it has replied. So, for every API request:
 *   1. load fresh data from PostgreSQL, so all copies see the same records;
 *   2. finish every database write before the reply is sent, so nothing is
 *      lost when the copy is frozen.
 * Bundled by scripts/build-vercel.mjs.
 */
import './env.js';
import express, { type RequestHandler } from 'express';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { buildApi } from './app.js';
import { flushWrites, initDatabase, isPostgresActive, refreshFromDatabase } from './db.js';
import { db } from './store.js';
import { errorHandler } from './security.js';

// Small pool: many function copies share the database connection limit.
const ready = initDatabase(db, { poolMax: 3 });

if (!process.env.DATABASE_URL) {
  console.warn('DATABASE_URL is not set: data lives only inside one function copy and will be lost.');
}

const syncWithDatabase: RequestHandler = async (_req, res, next) => {
  try {
    await ready;
    if (isPostgresActive()) await refreshFromDatabase(db);
  } catch (err) {
    next(err);
    return;
  }

  // Hold the reply until queued writes are saved.
  const originalEnd = res.end.bind(res) as (...args: unknown[]) => ServerResponse;
  let ending = false;
  res.end = ((...args: unknown[]) => {
    if (ending) return originalEnd(...args);
    ending = true;
    flushWrites().finally(() => originalEnd(...args));
    return res;
  }) as typeof res.end;

  next();
};

const app = express();
buildApi(app, { beforeRoutes: syncWithDatabase });
app.use(errorHandler);

export default function handler(req: IncomingMessage, res: ServerResponse) {
  return app(req as express.Request, res as express.Response);
}
