import pg from 'pg';
import type { StoreDb } from './store.js';

const { Pool } = pg;

type TableName =
  | 'users'
  | 'business_categories'
  | 'complaint_categories'
  | 'expense_categories'
  | 'businesses'
  | 'business_images'
  | 'reviews'
  | 'complaints'
  | 'notifications'
  | 'incomes'
  | 'expenses'
  | 'budgets'
  | 'partnerships'
  | 'referrals';

interface TableSpec {
  columns: string[];
  jsonColumns?: Set<string>;
}

const TABLE_SPECS: Record<TableName, TableSpec> = {
  users: {
    columns: ['id', 'email', 'full_name', 'password_hash', 'role', 'created_at'],
  },
  business_categories: {
    columns: ['id', 'name', 'slug'],
  },
  complaint_categories: {
    columns: ['id', 'group_name', 'name', 'business_id'],
  },
  expense_categories: {
    columns: ['id', 'name', 'business_id'],
  },
  businesses: {
    columns: [
      'id',
      'owner_id',
      'category_id',
      'name',
      'description',
      'address',
      'latitude',
      'longitude',
      'phone',
      'opening_hours',
      'products_services',
      'budget_alert_threshold',
      'logo_url',
      'qr_url',
      'google_place_id',
      'google_place_name',
      'google_maps_uri',
      'google_reviews_uri',
      'google_write_review_uri',
      'google_last_synced_at',
      'created_at',
    ],
    jsonColumns: new Set(['products_services']),
  },
  business_images: {
    columns: ['id', 'business_id', 'image_url', 'sort_order'],
  },
  reviews: {
    columns: [
      'id',
      'business_id',
      'rating',
      'content',
      'focus_area',
      'feedback_type',
      'sentiment',
      'customer_name',
      'source',
      'external_id',
      'author_uri',
      'author_photo_uri',
      'review_uri',
      'relative_time',
      'created_at',
    ],
  },
  complaints: {
    columns: [
      'id',
      'review_id',
      'business_id',
      'category_id',
      'description',
      'severity',
      'severity_reason',
      'status',
      'assigned_to',
      'resolution_notes',
      'source',
      'author_name',
      'review_uri',
      'created_at',
      'resolved_at',
    ],
  },
  notifications: {
    columns: ['id', 'user_id', 'title', 'message', 'is_read', 'created_at'],
  },
  incomes: {
    columns: ['id', 'business_id', 'amount', 'category', 'description', 'record_date'],
  },
  expenses: {
    columns: ['id', 'business_id', 'category_id', 'amount', 'description', 'record_date'],
  },
  budgets: {
    columns: ['id', 'business_id', 'total_budget', 'month', 'year', 'category_limits'],
    jsonColumns: new Set(['category_limits']),
  },
  partnerships: {
    columns: ['id', 'requester_id', 'recipient_id', 'status', 'reward_terms', 'created_at'],
  },
  referrals: {
    columns: [
      'id',
      'partnership_id',
      'referring_business_id',
      'receiving_business_id',
      'customer_name',
      'notes',
      'transaction_amount',
      'status',
      'confirmation_notes',
      'referral_date',
      'confirmed_at',
    ],
  },
};

let pool: pg.Pool | null = null;
let postgresActive = false;

export function isPostgresActive(): boolean {
  return postgresActive;
}

export function isSupabaseConfigured(): boolean {
  const url = process.env.SUPABASE_URL || '';
  return Boolean(url && !url.includes('your-project'));
}

function resolveDatabaseUrl(): string | null {
  const raw = (process.env.DATABASE_URL || '').trim();
  if (!raw) return null;
  if (raw.includes('HOST:5432') || raw.includes('USER:PASSWORD')) return null;
  return raw
    .replace(/^postgresql\+asyncpg:\/\//i, 'postgresql://')
    .replace(/^postgres\+asyncpg:\/\//i, 'postgres://');
}

function serializeValue(spec: TableSpec, col: string, val: unknown): unknown {
  if (val === undefined) return null;
  if (spec.jsonColumns?.has(col)) {
    return JSON.stringify(val ?? []);
  }
  return val;
}

async function upsertRow(table: TableName, row: Record<string, unknown>): Promise<void> {
  if (!pool || !postgresActive) return;
  const spec = TABLE_SPECS[table];
  const cols = spec.columns;
  const placeholders = cols.map((_, idx) => `$${idx + 1}`).join(', ');
  const updates = cols
    .filter((c) => c !== 'id')
    .map((c) => `${c} = EXCLUDED.${c}`)
    .join(', ');
  const values = cols.map((c) => serializeValue(spec, c, row[c]));
  const sql = `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders}) ON CONFLICT (id) DO UPDATE SET ${updates}`;
  await pool.query(sql, values);
}

/**
 * Writes run in the background on a pool of connections. Without ordering,
 * a create followed quickly by a delete could reach the database in reverse,
 * bringing the deleted row back. Writes for the same row are chained so they
 * always run in the order they were made; different rows still run in parallel.
 */
const pendingWrites = new Map<string, Promise<void>>();

function enqueueWrite(table: TableName, key: string, run: () => Promise<void>, action: string): void {
  const id = `${table}:${key}`;
  const previous = pendingWrites.get(id) ?? Promise.resolve();
  const next = previous
    .then(run)
    .catch((err) => {
      console.error(`DB ${action} failed for ${table}:`, err instanceof Error ? err.message : err);
    })
    .finally(() => {
      if (pendingWrites.get(id) === next) pendingWrites.delete(id);
    });
  pendingWrites.set(id, next);
}

/** Resolves once every queued database write has finished. */
export async function flushWrites(): Promise<void> {
  while (pendingWrites.size > 0) {
    await Promise.all(Array.from(pendingWrites.values()));
  }
}

async function deleteRow(table: TableName, id: string): Promise<void> {
  if (!pool || !postgresActive) return;
  await pool.query(`DELETE FROM ${table} WHERE id = $1`, [id]);
}

export class SyncedMap<V extends object> extends Map<string, V> {
  private readonly table: TableName;

  constructor(table: TableName) {
    super();
    this.table = table;
  }

  hydrateClear(): void {
    super.clear();
  }

  hydrateSet(key: string, value: V): this {
    return super.set(key, value);
  }

  override set(key: string, value: V): this {
    super.set(key, value);
    if (postgresActive && pool) {
      const row = value as unknown as Record<string, unknown>;
      enqueueWrite(this.table, key, () => upsertRow(this.table, row), 'upsert');
    }
    return this;
  }

  override delete(key: string): boolean {
    const existed = super.delete(key);
    if (existed && postgresActive && pool) {
      enqueueWrite(this.table, key, () => deleteRow(this.table, key), 'delete');
    }
    return existed;
  }
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS business_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS complaint_categories (
  id TEXT PRIMARY KEY,
  group_name TEXT NOT NULL,
  name TEXT NOT NULL,
  business_id TEXT
);

CREATE TABLE IF NOT EXISTS expense_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  business_id TEXT
);

CREATE TABLE IF NOT EXISTS businesses (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  category_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  address TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  phone TEXT,
  opening_hours TEXT,
  products_services JSONB NOT NULL DEFAULT '[]'::jsonb,
  budget_alert_threshold DOUBLE PRECISION NOT NULL DEFAULT 80,
  logo_url TEXT,
  qr_url TEXT,
  google_place_id TEXT,
  google_place_name TEXT,
  google_maps_uri TEXT,
  google_reviews_uri TEXT,
  google_write_review_uri TEXT,
  google_last_synced_at TEXT,
  created_at TEXT NOT NULL
);

ALTER TABLE businesses ADD COLUMN IF NOT EXISTS google_place_id TEXT;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS google_place_name TEXT;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS google_maps_uri TEXT;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS google_reviews_uri TEXT;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS google_write_review_uri TEXT;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS google_last_synced_at TEXT;

CREATE TABLE IF NOT EXISTS business_images (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  image_url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  rating INTEGER NOT NULL,
  content TEXT NOT NULL,
  focus_area TEXT,
  feedback_type TEXT NOT NULL,
  sentiment TEXT NOT NULL,
  customer_name TEXT,
  source TEXT DEFAULT 'qr',
  external_id TEXT,
  author_uri TEXT,
  author_photo_uri TEXT,
  review_uri TEXT,
  relative_time TEXT,
  created_at TEXT NOT NULL
);

ALTER TABLE reviews ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'qr';
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS external_id TEXT;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS author_uri TEXT;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS author_photo_uri TEXT;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS review_uri TEXT;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS relative_time TEXT;

CREATE TABLE IF NOT EXISTS complaints (
  id TEXT PRIMARY KEY,
  review_id TEXT NOT NULL,
  business_id TEXT NOT NULL,
  category_id TEXT NOT NULL,
  description TEXT NOT NULL,
  severity TEXT NOT NULL,
  severity_reason TEXT,
  status TEXT NOT NULL,
  assigned_to TEXT,
  resolution_notes TEXT,
  source TEXT DEFAULT 'qr',
  author_name TEXT,
  review_uri TEXT,
  created_at TEXT NOT NULL,
  resolved_at TEXT
);

ALTER TABLE complaints ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'qr';
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS author_name TEXT;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS review_uri TEXT;

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS incomes (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  amount DOUBLE PRECISION NOT NULL,
  category TEXT NOT NULL,
  description TEXT,
  record_date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  category_id TEXT NOT NULL,
  amount DOUBLE PRECISION NOT NULL,
  description TEXT,
  record_date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS budgets (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  total_budget DOUBLE PRECISION NOT NULL,
  month INTEGER NOT NULL,
  year INTEGER NOT NULL,
  category_limits JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS partnerships (
  id TEXT PRIMARY KEY,
  requester_id TEXT NOT NULL,
  recipient_id TEXT NOT NULL,
  status TEXT NOT NULL,
  reward_terms TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS referrals (
  id TEXT PRIMARY KEY,
  partnership_id TEXT NOT NULL,
  referring_business_id TEXT NOT NULL,
  receiving_business_id TEXT NOT NULL,
  customer_name TEXT,
  notes TEXT,
  transaction_amount DOUBLE PRECISION,
  status TEXT NOT NULL,
  confirmation_notes TEXT,
  referral_date TEXT NOT NULL,
  confirmed_at TEXT
);
`;

const STORE_TO_TABLE: Array<[keyof StoreDb, TableName]> = [
  ['users', 'users'],
  ['businessCategories', 'business_categories'],
  ['complaintCategories', 'complaint_categories'],
  ['expenseCategories', 'expense_categories'],
  ['businesses', 'businesses'],
  ['businessImages', 'business_images'],
  ['reviews', 'reviews'],
  ['complaints', 'complaints'],
  ['notifications', 'notifications'],
  ['incomes', 'incomes'],
  ['expenses', 'expenses'],
  ['budgets', 'budgets'],
  ['partnerships', 'partnerships'],
  ['referrals', 'referrals'],
];

/**
 * Reload every table from PostgreSQL into the in-memory store.
 * Used on serverless hosts (Vercel), where many short-lived copies of the
 * server run side by side: each request reads fresh data so every copy sees
 * the same records. All tables are fetched in one round trip, then swapped in
 * without awaiting in between, so a request never sees a half-loaded store.
 */
export async function refreshFromDatabase(store: StoreDb): Promise<void> {
  if (!pool || !postgresActive) return;
  const sql = STORE_TO_TABLE.map(([, table]) => `SELECT * FROM ${table};`).join('\n');
  const results = (await pool.query(sql)) as unknown as { rows: Record<string, unknown>[] }[];
  STORE_TO_TABLE.forEach(([prop], i) => {
    const map = store[prop] as unknown as SyncedMap<object>;
    map.hydrateClear();
    for (const row of results[i].rows) map.hydrateSet(String(row.id), row as object);
  });
}

export async function initDatabase(store: StoreDb, options: { poolMax?: number } = {}): Promise<void> {
  const dbUrl = resolveDatabaseUrl();
  if (!dbUrl) {
    postgresActive = false;
    return;
  }

  let useSsl = false;
  try {
    const parsed = new URL(dbUrl);
    useSsl = !['localhost', '127.0.0.1'].includes(parsed.hostname);
  } catch {
    useSsl = true;
  }

  try {
    pool = new Pool({
      connectionString: dbUrl,
      ssl: useSsl ? { rejectUnauthorized: false } : undefined,
      max: options.poolMax ?? 10,
      connectionTimeoutMillis: 8000,
    });

    await pool.query(SCHEMA_SQL);
    postgresActive = true;

    const { rows } = await pool.query<{ cnt: number }>('SELECT COUNT(*)::int AS cnt FROM business_categories');
    const isEmpty = (rows[0]?.cnt ?? 0) === 0;

    if (isEmpty) {
      for (const [prop, table] of STORE_TO_TABLE) {
        const map = store[prop];
        for (const item of map.values()) {
          await upsertRow(table, item as unknown as Record<string, unknown>);
        }
      }
      console.log('Initialized Supabase PostgreSQL schema and seeded initial LocalBiz AI data.');
    } else {
      for (const [prop, table] of STORE_TO_TABLE) {
        const map = store[prop] as unknown as SyncedMap<object>;
        map.hydrateClear();
        const result = await pool.query(`SELECT * FROM ${table}`);
        for (const row of result.rows) {
          map.hydrateSet(String(row.id), row as object);
        }
      }
      console.log('Connected to Supabase PostgreSQL and loaded existing records.');
    }
  } catch (err) {
    postgresActive = false;
    console.error(
      'PostgreSQL connection unavailable, falling back to in-memory store:',
      err instanceof Error ? err.message : err,
    );
  }
}
