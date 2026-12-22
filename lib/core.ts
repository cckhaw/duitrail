// Business logic with no Next.js imports, so it can be tested directly.
import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { getDb, q, type Q } from './db.ts';
import { DEFAULT_CATEGORIES } from './categories.ts';
import { ingestFund, isFundText } from './fund.ts';
import { maskNumbers, parseMessage, toCents, type Incoming, type Kind, type Parsed } from './parsers.ts';

export const sha = (s: string) => createHash('sha256').update(s).digest('hex');
// Compared against when the email is unknown, so a wrong email takes as long as a wrong password.
const DUMMY_HASH = bcrypt.hashSync(randomBytes(16).toString('hex'), 11);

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

/** Count this try first, then decide, so a burst of parallel requests cannot all slip under the limit. */
export async function throttled(key: string, ip: string, limit: number): Promise<boolean> {
  await q("delete from login_attempts where at < now() - interval '1 day'");
  await q('insert into login_attempts (email, ip) values ($1,$2)', [key, ip]);
  const [{ n }] = await q<{ n: number }>("select count(*)::int n from login_attempts where email=$1 and ip=$2 and at > now() - interval '15 minutes'", [key, ip]);
  return n > limit;
}

export async function checkLogin(email: string, password: string, ip = ''): Promise<number | 'locked' | null> {
  const e = email.trim().toLowerCase();
  // Per email and address, so a stranger cannot lock you out. A wide cap per email stops spread-out guessing.
  if (await throttled(e, ip, 8)) return 'locked';
  const [{ n }] = await q<{ n: number }>("select count(*)::int n from login_attempts where email=$1 and at > now() - interval '15 minutes'", [e]);
  if (n > 40) return 'locked';
  await q("delete from sessions where expires_at < now()");
  const [u] = await q<{ id: number; password_hash: string }>('select id, password_hash from users where email=$1', [e]);
  const ok = await bcrypt.compare(password, u?.password_hash ?? DUMMY_HASH);
  if (u && ok) {
    await q('delete from login_attempts where email=$1 and ip=$2', [e, ip]);
    return u.id;
  }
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

/** Swap the chosen spans for placeholders. Too little fixed wording would match promotions too, so refuse. */
function blank(body: string, spans: [number, number, string][]): string | null {
  spans.sort((x, y) => x[0] - y[0]);
  let out = '', i = 0;
  for (const [from, to, tag] of spans) { out += body.slice(i, from) + tag; i = to; }
  const t = (out + body.slice(i)).trim();
  return t.replace(/\{\w+\}/g, '').replace(/[^A-Za-z]/g, '').length >= 10 ? t : null;
}

/** A learned format: the message with the amount and merchant swapped for placeholders. */
export function makeTemplate(body: string, amount: string, merchant: string): string | null {
  const a = amount ? body.indexOf(amount) : -1;
  const m = merchant ? body.toLowerCase().indexOf(merchant.toLowerCase()) : -1;
  if (a < 0 || m < 0 || (a < m + merchant.length && m < a + amount.length)) return null;
  return blank(body, [[a, a + amount.length, '{amount}'], [m, m + merchant.length, '{merchant}']]);
}

/** Same for a reward points message: only the number of points varies. */
export function makePointsTemplate(body: string, points: string): string | null {
  const at = points ? body.search(new RegExp(`(?<![\\d.,])${points.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\d])`)) : -1;
  return at < 0 ? null : blank(body, [[at, at + points.length, '{points}']]);
}

/** Other numbers (dates, references) are treated as variable; the wording must match. */
export function matchTemplate(template: string, body: string): { points: number } | { amountCents: number; merchant: string } | null {
  const order: string[] = [];
  const re = template.split(/(\{amount\}|\{merchant\}|\{points\})/).map((p) => {
    if (p === '{amount}') { order.push('a'); return '([\\d,]+(?:\\.\\d+)?)'; }
    if (p === '{merchant}') { order.push('m'); return '(.+?)'; }
    if (p === '{points}') { order.push('p'); return '([\\d,]+)'; }
    return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+').replace(/\d+/g, '\\d+');
  }).join('');
  const g = new RegExp(`^\\s*${re}\\s*$`, 'is').exec(body);
  if (!g) return null;
  if (order[0] === 'p') {
    const points = Number(g[1].replace(/,/g, ''));
    return Number.isInteger(points) && points > 0 && points < 1e9 ? { points } : null;
  }
  const amountCents = toCents(g[order.indexOf('a') + 1]);
  const merchant = g[order.indexOf('m') + 1].replace(/\s+/g, ' ').trim();
  return Number.isFinite(amountCents) && amountCents > 0 && merchant ? { amountCents, merchant } : null;
}

async function learnedParse(userId: number, body: string, source: string): Promise<Parsed | null> {
  for (const p of await q<{ template: string; kind: string; label: string }>('select template, kind, label from patterns where user_id=$1 order by id desc', [userId])) {
    const r = matchTemplate(p.template, body);
    if (!r) continue;
    if ('points' in r) return { type: 'points', source: p.label || source, points: p.kind === 'pointsout' ? -r.points : r.points };
    return { type: 'txn', source, method: '', kind: p.kind as Kind, ...r };
  }
  return null;
}

export type IngestResult = { status: 'saved' | 'points' | 'duplicate' | 'ignored' | 'unrecognised'; message: string };

export async function ingest(userId: number, msg: Incoming, now = new Date()): Promise<IngestResult> {
  if (isFundText(msg.body)) return ingestFund(userId, msg.body, now);
  let parsed = parseMessage(msg);
  if (parsed.type === 'sensitive') return { status: 'ignored', message: 'Looks like a one-time code. Not stored.' };

  const title = maskNumbers(msg.title ?? '').slice(0, 200);
  const body = maskNumbers(msg.body).slice(0, 1000);
  if (parsed.type === 'unrecognised') parsed = (await learnedParse(userId, body, parsed.source)) ?? parsed;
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
      await t('insert into points (user_id, source, points, occurred_at, message_id) values ($1,$2,$3,$4,$5)', [userId, parsed.source, parsed.points, now.toISOString(), m.id]);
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

export async function addPointsManual(userId: number, x: { source: string; points: number; used: boolean; occurredAt?: Date }) {
  const source = x.source.trim().slice(0, 60);
  if (!source || !Number.isInteger(x.points) || x.points <= 0 || x.points >= 1e9) return false;
  await q('insert into points (user_id, source, points, occurred_at) values ($1,$2,$3,$4)', [userId, source, x.used ? -x.points : x.points, (x.occurredAt ?? new Date()).toISOString()]);
  return true;
}

const PATTERN_KINDS = ['spend', 'transfer', 'income', 'refund', 'points', 'pointsout'];
/** Correct what a learned message pattern does: its type and, for points, the programme name. */
export async function updatePattern(userId: number, id: number, x: { kind: string; label: string }) {
  if (!PATTERN_KINDS.includes(x.kind)) return false;
  const label = x.kind.startsWith('points') ? x.label.trim().slice(0, 60) : '';
  if (x.kind.startsWith('points') && !label) return false;
  return (await q('update patterns set kind=$1, label=$2 where id=$3 and user_id=$4 returning id', [x.kind, label, id, userId])).length > 0;
}
export async function removePattern(userId: number, id: number) {
  await q('delete from patterns where id=$1 and user_id=$2', [id, userId]);
}

export async function updateTransaction(userId: number, id: number, x: { categoryId: number | null; kind: Kind; remember: boolean; had?: boolean }) {
  const db = await getDb();
  await db.tx(async (t) => {
    if (x.categoryId) {
      const own = await t('select 1 from categories where id=$1 and user_id=$2', [x.categoryId, userId]);
      if (!own.length) return;
    }
    const [row] = await t<{ merchant: string }>(
      'update transactions set category_id=$1, kind=$2 where id=$3 and user_id=$4 returning merchant', [x.categoryId, x.kind, id, userId]);
    if (row && x.had && !x.remember) await t('delete from rules where user_id=$1 and keyword=lower($2)', [userId, row.merchant]); // switched off
    if (!row || !x.remember || !x.categoryId) return;
    await t(
      'insert into rules (user_id, keyword, category_id) values ($1, lower($2), $3) on conflict (user_id, keyword) do update set category_id=excluded.category_id',
      [userId, row.merchant, x.categoryId]);
    await t('update transactions set category_id=$1 where user_id=$2 and lower(merchant)=lower($3)', [x.categoryId, userId, row.merchant]);
  });
}

/** Turn an Inbox message into a transaction and, if asked, learn its format and category for next time. */
export async function convertMessage(userId: number, id: number, x: { amount: string; merchant: string; kind: Kind; categoryId: number | null; learn: boolean }): Promise<{ error?: 'invalid' | 'ptsinvalid' | 'gone'; ok?: 'added' | 'learned' | 'nolearn' | 'ptsadded' | 'ptslearned' | 'ptsnolearn'; more?: number }> {
  const amount = x.amount.trim().replace(/^(RM|MYR)\s*/i, '');
  const merchant = x.merchant.replace(/\s+/g, ' ').trim().slice(0, 120);
  const cents = toCents(amount);
  if (!merchant || !Number.isFinite(cents) || cents <= 0 || cents >= 100_000_000) return { error: 'invalid' };
  const db = await getDb();
  return db.tx(async (t) => {
    // Claim the message first: a second tap waits on this row, then finds it gone.
    const [m] = await t<{ id: number; source: string; body: string; received_at: Date }>(
      "update messages set status='saved' where id=$1 and user_id=$2 and status='unrecognised' returning id, source, body, received_at", [id, userId]);
    if (!m) return { error: 'gone' };
    const own = x.categoryId ? (await t('select 1 from categories where id=$1 and user_id=$2', [x.categoryId, userId])).length > 0 : false;
    const add = async (msg: typeof m, kind: Kind, amountCents: number, name: string, categoryId: number | null) => {
      await t(`insert into transactions (user_id, message_id, source, method, kind, amount_cents, merchant, category_id, occurred_at)
               values ($1,$2,$3,'',$4,$5,$6,$7,$8)`, [userId, msg.id, msg.source, kind, amountCents, name, categoryId, msg.received_at]);
      await t("update messages set status='saved' where id=$1", [msg.id]);
    };
    const cat = own ? x.categoryId : x.kind === 'spend' || x.kind === 'refund' ? await categoryFor(t, userId, merchant) : null;
    await add(m, x.kind, cents, merchant, cat);
    if (own && x.learn) await t('insert into rules (user_id, keyword, category_id) values ($1, lower($2), $3) on conflict (user_id, keyword) do update set category_id=excluded.category_id', [userId, merchant, x.categoryId]);
    if (!x.learn) return { ok: 'added' };

    const template = makeTemplate(m.body, amount, merchant);
    if (!template) return { ok: 'nolearn' };
    await t('insert into patterns (user_id, template, kind) values ($1,$2,$3) on conflict (user_id, template) do nothing', [userId, template, x.kind]);
    let more = 0;
    for (const o of await t<typeof m>("select id, source, body, received_at from messages where user_id=$1 and status='unrecognised'", [userId])) {
      const r = matchTemplate(template, o.body);
      if (!r || !('merchant' in r)) continue;
      await add(o, x.kind, r.amountCents, r.merchant, await categoryFor(t, userId, r.merchant));
      more++;
    }
    return { ok: 'learned', more };
  });
}

/** Remove the source message too, or the same text is refused as a duplicate if it is sent again. */
export async function removeTransaction(userId: number, id: number) {
  await q('delete from messages where id=(select message_id from transactions where id=$1 and user_id=$2) and user_id=$2', [id, userId]);
  await q('delete from transactions where id=$1 and user_id=$2', [id, userId]);
}

/** Turn an Inbox message into reward points for a programme and, if asked, learn its wording. */
export async function convertPoints(userId: number, id: number, x: { points: string; source: string; used: boolean; learn: boolean }): Promise<Awaited<ReturnType<typeof convertMessage>>> {
  const typed = x.points.trim();
  const points = Number(typed.replace(/,/g, ''));
  const source = x.source.replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!source || !Number.isInteger(points) || points <= 0 || points >= 1e9) return { error: 'ptsinvalid' };
  const sign = x.used ? -1 : 1;
  const db = await getDb();
  return db.tx(async (t) => {
    type Msg = { id: number; body: string; received_at: Date };
    const claim = "update messages set status='points' where id=$1 and user_id=$2 and status='unrecognised' returning id, body, received_at";
    const add = (m: Msg, n: number) => t('insert into points (user_id, source, points, occurred_at, message_id) values ($1,$2,$3,$4,$5)', [userId, source, sign * n, m.received_at, m.id]);
    const [m] = await t<Msg>(claim, [id, userId]);
    if (!m) return { error: 'gone' };
    await add(m, points);
    if (!x.learn) return { ok: 'ptsadded' };
    const template = makePointsTemplate(m.body, typed);
    if (!template) return { ok: 'ptsnolearn' };
    await t('insert into patterns (user_id, template, kind, label) values ($1,$2,$3,$4) on conflict (user_id, template) do nothing', [userId, template, x.used ? 'pointsout' : 'points', source]);
    let more = 0;
    for (const o of await t<Msg>("select id, body, received_at from messages where user_id=$1 and status='unrecognised'", [userId])) {
      const r = matchTemplate(template, o.body);
      if (!r || !('points' in r)) continue;
      await t<Msg>(claim, [o.id, userId]);
      await add(o, r.points);
      more++;
    }
    return { ok: 'ptslearned', more };
  });
}

/** Remove a points entry and its message, so the same text can be recorded again. */
export async function removePoints(userId: number, id: number) {
  await q('delete from messages where id=(select message_id from points where id=$1 and user_id=$2) and user_id=$2', [id, userId]);
  await q('delete from points where id=$1 and user_id=$2', [id, userId]);
}
