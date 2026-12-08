// Business logic with no Next.js imports, so it can be tested directly.
import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { getDb, q, type Q } from './db.ts';
import { DEFAULT_CATEGORIES } from './categories.ts';
import { maskNumbers, parseMessage, type Incoming, type Kind } from './parsers.ts';

export const sha = (s: string) => createHash('sha256').update(s).digest('hex');

export async function createUser(name: string, email: string, password: string) {
  const db = await getDb();
  const hash = await bcrypt.hash(password, 11);
  return db.tx(async (t) => {
    const [u] = await t<{ id: number }>(
      'insert into users (name, email, password_hash, own_names) values ($1,$2,$3,$1) on conflict (email) do nothing returning id',
      [name.trim(), email.trim().toLowerCase(), hash]);
    if (!u) return null;
    for (const c of DEFAULT_CATEGORIES) {
      const [cat] = await t<{ id: number }>('insert into categories (user_id, name) values ($1,$2) returning id', [u.id, c.name]);
      for (const k of c.keywords) await t('insert into rules (user_id, keyword, category_id) values ($1,$2,$3)', [u.id, k, cat.id]);
    }
    return u.id;
  });
}

export async function checkLogin(email: string, password: string): Promise<number | 'locked' | null> {
  const e = email.trim().toLowerCase();
  const [{ n }] = await q<{ n: number }>("select count(*)::int n from login_attempts where email=$1 and at > now() - interval '15 minutes'", [e]);
  if (n >= 8) return 'locked';
  const [u] = await q<{ id: number; password_hash: string }>('select id, password_hash from users where email=$1', [e]);
  if (u && (await bcrypt.compare(password, u.password_hash))) {
    await q('delete from login_attempts where email=$1', [e]);
    return u.id;
  }
  await q('insert into login_attempts (email) values ($1)', [e]);
  return null;
}

export async function createApiKey(userId: number, label: string) {
  const key = 'dt_' + randomBytes(24).toString('base64url');
  await q('insert into api_keys (user_id, label, key_hash, prefix) values ($1,$2,$3,$4)', [userId, label.trim() || 'iPhone', sha(key), key.slice(0, 7)]);
  return key; // shown once; only the hash is stored
}

export async function userForKey(key: string): Promise<number | null> {
  const [row] = await q<{ user_id: number }>(
    'update api_keys set last_used_at=now() where key_hash=$1 and revoked_at is null returning user_id', [sha(key)]);
  return row?.user_id ?? null;
}

export async function categoryFor(t: Q, userId: number, merchant: string): Promise<number | null> {
  // Longest matching keyword wins, so a specific rule beats a general one.
  const [r] = await t<{ category_id: number }>(
    'select category_id from rules where user_id=$1 and strpos(lower($2), keyword) > 0 order by length(keyword) desc, id desc limit 1',
    [userId, merchant]);
  return r?.category_id ?? null;
}

const normName = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();

/** Money sent to yourself (for example a wallet top-up from your bank) is not spending. */
export function isOwnName(merchant: string, ownNames: string) {
  const m = normName(merchant);
  return ownNames.split('\n').map(normName).filter((n) => n.length >= 3)
    // banks cut long names short, so accept a long prefix
    .some((n) => m === n || (m.length >= 12 && n.startsWith(m)));
}

export type IngestResult = { status: 'saved' | 'points' | 'duplicate' | 'ignored' | 'unrecognised'; message: string };

export async function ingest(userId: number, msg: Incoming, now = new Date()): Promise<IngestResult> {
  const parsed = parseMessage(msg);
  if (parsed.type === 'sensitive') return { status: 'ignored', message: 'Looks like a one-time code. Not stored.' };

  const title = maskNumbers(msg.title ?? '').slice(0, 200);
  const body = maskNumbers(msg.body).slice(0, 1000);
  // Fingerprint the unmasked text, so payments differing only by account number stay separate.
  const fingerprint = sha([parsed.source, msg.title ?? '', msg.body].join('|').replace(/\s+/g, ' '));
  // A reference number or a bank timestamp makes a message unique for good.
  // Without one, only treat a repeat within two minutes as a double send.
  const permanent = parsed.type === 'txn' && Boolean(parsed.reference || parsed.occurredAt);

  const db = await getDb();
  return db.tx(async (t) => {
    await t('select pg_advisory_xact_lock($1)', [userId]);
    const seen = await t(
      `select 1 from messages where user_id=$1 and fingerprint=$2 and ($3 or received_at > $4::timestamptz - interval '2 minutes') limit 1`,
      [userId, fingerprint, permanent, now.toISOString()]);
    if (seen.length) return { status: 'duplicate', message: 'Already recorded.' };

    const status = parsed.type === 'txn' ? 'saved' : parsed.type;
    const [m] = await t<{ id: number }>(
      'insert into messages (user_id, source, title, body, status, fingerprint, received_at) values ($1,$2,$3,$4,$5,$6,$7) returning id',
      [userId, parsed.source, title, body, status, fingerprint, now.toISOString()]);

    if (parsed.type === 'points') {
      await t('insert into points (user_id, source, points, occurred_at) values ($1,$2,$3,$4)', [userId, parsed.source, parsed.points, now.toISOString()]);
      return { status: 'points', message: `${parsed.points} points recorded.` };
    }
    if (parsed.type !== 'txn') return { status: 'unrecognised', message: 'Kept in your inbox for review.' };

    const [user] = await t<{ own_names: string }>('select own_names from users where id=$1', [userId]);
    const kind: Kind = parsed.kind === 'spend' && isOwnName(parsed.merchant, user.own_names) ? 'transfer' : parsed.kind;
    const categoryId = kind === 'spend' || kind === 'refund' ? await categoryFor(t, userId, parsed.merchant) : null;
    await t(
      `insert into transactions (user_id, message_id, source, method, kind, amount_cents, merchant, category_id, reference, occurred_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [userId, m.id, parsed.source, parsed.method, kind, parsed.amountCents, parsed.merchant.slice(0, 120), categoryId,
        parsed.reference ?? null, (parsed.occurredAt ?? now).toISOString()]);
    return { status: 'saved', message: `RM${(parsed.amountCents / 100).toFixed(2)} ${kind === 'transfer' ? 'transfer' : 'at ' + parsed.merchant} recorded.` };
  });
}

/** For apps without a parser: the caller supplies the amount and merchant directly. */
export async function addManual(userId: number, x: { amountCents: number; merchant: string; source: string; kind?: Kind; categoryId?: number | null; occurredAt?: Date }) {
  const db = await getDb();
  await db.tx(async (t) => {
    const kind = x.kind ?? 'spend';
    let categoryId = x.categoryId ?? (await categoryFor(t, userId, x.merchant));
    if (x.categoryId) {
      const own = await t('select 1 from categories where id=$1 and user_id=$2', [x.categoryId, userId]);
      if (!own.length) categoryId = null;
    }
    await t(
      'insert into transactions (user_id, source, method, kind, amount_cents, merchant, category_id, occurred_at) values ($1,$2,$3,$4,$5,$6,$7,$8)',
      [userId, x.source.slice(0, 30), '', kind, x.amountCents, x.merchant.slice(0, 120), categoryId, (x.occurredAt ?? new Date()).toISOString()]);
  });
}

export async function updateTransaction(userId: number, id: number, x: { categoryId: number | null; kind: Kind; remember: boolean }) {
  const db = await getDb();
  await db.tx(async (t) => {
    if (x.categoryId) {
      const own = await t('select 1 from categories where id=$1 and user_id=$2', [x.categoryId, userId]);
      if (!own.length) return;
    }
    const [row] = await t<{ merchant: string }>(
      'update transactions set category_id=$1, kind=$2 where id=$3 and user_id=$4 returning merchant', [x.categoryId, x.kind, id, userId]);
    if (!row || !x.remember || !x.categoryId) return;
    await t(
      'insert into rules (user_id, keyword, category_id) values ($1, lower($2), $3) on conflict (user_id, keyword) do update set category_id=excluded.category_id',
      [userId, row.merchant, x.categoryId]);
    await t('update transactions set category_id=$1 where user_id=$2 and lower(merchant)=lower($3)', [x.categoryId, userId, row.merchant]);
  });
}
