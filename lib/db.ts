import pg from 'pg';

export type Q = <T = any>(sql: string, params?: unknown[]) => Promise<T[]>;
type DB = { q: Q; tx: <T>(fn: (q: Q) => Promise<T>) => Promise<T>; exec: (sql: string) => Promise<unknown> };

const SCHEMA = `
create table if not exists users (
  id serial primary key, email text not null unique, name text not null, password_hash text not null,
  own_names text not null default '', created_at timestamptz not null default now());
alter table users add column if not exists pay_methods text not null default '';
create table if not exists sessions (
  token_hash text primary key, user_id int not null references users on delete cascade, expires_at timestamptz not null);
create table if not exists login_attempts (email text not null, at timestamptz not null default now());
alter table login_attempts add column if not exists ip text not null default '';
create table if not exists api_keys (
  id serial primary key, user_id int not null references users on delete cascade, label text not null,
  key_hash text not null unique, prefix text not null, created_at timestamptz not null default now(),
  last_used_at timestamptz, revoked_at timestamptz);
create table if not exists categories (
  id serial primary key, user_id int not null references users on delete cascade, name text not null,
  budget_cents int, unique (user_id, name));
create table if not exists rules (
  id serial primary key, user_id int not null references users on delete cascade, keyword text not null,
  category_id int not null references categories on delete cascade, unique (user_id, keyword));
create table if not exists messages (
  id serial primary key, user_id int not null references users on delete cascade, source text not null,
  title text not null default '', body text not null, status text not null, fingerprint text not null,
  received_at timestamptz not null default now());
create index if not exists messages_fp on messages (user_id, fingerprint);
create table if not exists transactions (
  id serial primary key, user_id int not null references users on delete cascade,
  message_id int references messages on delete set null, source text not null, method text not null default '',
  kind text not null check (kind in ('spend','transfer','income','refund')), amount_cents int not null check (amount_cents >= 0),
  merchant text not null, category_id int references categories on delete set null, reference text,
  occurred_at timestamptz not null);
create index if not exists txn_user_time on transactions (user_id, occurred_at);
create table if not exists patterns (
  id serial primary key, user_id int not null references users on delete cascade, template text not null,
  kind text not null default 'spend', unique (user_id, template));
create table if not exists points (
  id serial primary key, user_id int not null references users on delete cascade, source text not null,
  points int not null, occurred_at timestamptz not null);
alter table points add column if not exists message_id int references messages on delete set null;
alter table patterns add column if not exists label text not null default '';
create table if not exists fund_entries (
  id serial primary key, user_id int not null references users on delete cascade, entry_date date not null,
  prior_cents int, items jsonb not null, balance_cents int not null, line text not null, key text not null,
  created_at timestamptz not null default now(), unique (user_id, key));
alter table fund_entries add column if not exists edited boolean not null default false;
alter table fund_entries add column if not exists removed_at timestamptz;
-- Defence in depth for Neon's Data API: only the app's own role (the table owner) may read these tables.
do $$ declare t text; begin
  foreach t in array array['users','sessions','login_attempts','api_keys','categories','rules','messages','transactions','patterns','points','fund_entries'] loop
    begin execute format('alter table %I enable row level security', t); exception when insufficient_privilege then null; end;
    if exists (select 1 from pg_roles where rolname='anonymous') then execute format('revoke all on %I from anonymous', t); end if;
    if exists (select 1 from pg_roles where rolname='authenticated') then execute format('revoke all on %I from authenticated', t); end if;
  end loop;
end $$;
`;

async function connect(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  let db: DB;
  if (url) {
    const pool = new pg.Pool({ connectionString: url, max: 5 });
    db = {
      q: async (sql, params) => (await pool.query(sql, params as any[])).rows,
      exec: (sql) => pool.query(sql),
      tx: async (fn) => {
        const client = await pool.connect();
        try {
          await client.query('begin');
          const out = await fn(async (sql, params) => (await client.query(sql, params as any[])).rows);
          await client.query('commit');
          return out;
        } catch (e) { await client.query('rollback'); throw e; } finally { client.release(); }
      },
    };
  } else {
    if (process.env.VERCEL) throw new Error('DATABASE_URL is required in production');
    const { PGlite } = await import('@electric-sql/pglite');
    const dir = process.env.PGLITE_DIR ?? '.data/db';
    if (dir !== 'memory://') (await import('node:fs')).mkdirSync(dir, { recursive: true });
    const lite = new PGlite(dir);
    db = {
      q: async (sql, params) => (await lite.query(sql, params as any[])).rows as any,
      exec: (sql) => lite.exec(sql),
      tx: (fn) => lite.transaction((t) => fn(async (sql, params) => (await t.query(sql, params as any[])).rows as any)) as any,
    };
  }
  // One instance at a time: parallel cold starts can collide on create table.
  await db.exec(`select pg_advisory_lock(7461001); ${SCHEMA}; select pg_advisory_unlock(7461001);`);
  return db;
}

const g = globalThis as unknown as { __db?: Promise<DB> };
export const getDb = () => (g.__db ??= connect().catch((e) => { g.__db = undefined; throw e; }));
export const q: Q = async (sql, params) => (await getDb()).q(sql, params);
