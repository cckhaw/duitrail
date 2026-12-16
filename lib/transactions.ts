import { q } from './db.ts';
import { TIMEZONE } from './config.ts';
import { instant, shift } from './periods.ts';

export const SORTS = {
  new: ['Newest first', 'occurred_at desc, id desc'],
  old: ['Oldest first', 'occurred_at asc, id asc'],
  big: ['Largest amount', 'amount_cents desc, id desc'],
  small: ['Smallest amount', 'amount_cents asc, id asc'],
  az: ['Name A to Z', 'lower(merchant) asc, id desc'],
  za: ['Name Z to A', 'lower(merchant) desc, id desc'],
} as const;
export const SIZES = [25, 50, 100];
const KINDS = ['spend', 'transfer', 'income', 'refund'];
const DATE = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export type Filters = { q: string; category: string; kind: string; source: string; from: string; to: string; sort: keyof typeof SORTS; size: number; page: number };

/** Anything from the web address is checked here; nothing unknown reaches the query. */
export function parseFilters(sp: Record<string, string | undefined>): Filters {
  const size = Number(sp.size);
  return {
    q: (sp.q ?? '').trim().slice(0, 80),
    category: sp.category === 'none' ? 'none' : String(Number(sp.category) || ''),
    kind: KINDS.includes(sp.kind ?? '') ? sp.kind! : '',
    source: (sp.source ?? '').slice(0, 40),
    from: DATE.test(sp.from ?? '') ? sp.from! : '',
    to: DATE.test(sp.to ?? '') ? sp.to! : '',
    sort: (sp.sort ?? '') in SORTS ? (sp.sort as keyof typeof SORTS) : 'new',
    size: SIZES.includes(size) ? size : 50,
    page: Math.max(1, Math.floor(Number(sp.page) || 1)),
  };
}

export async function listTransactions(userId: number, f: Filters) {
  const args: unknown[] = [userId];
  const where = ['user_id=$1'];
  const add = (sql: string, v: unknown) => { args.push(v); where.push(sql.replace('?', `$${args.length}`)); };
  if (f.q) add('strpos(lower(merchant), lower(?)) > 0', f.q);
  if (f.category === 'none') where.push("(category_id is null and kind in ('spend','refund'))");
  else if (f.category) add('category_id=?', Number(f.category));
  if (f.kind) add('kind=?', f.kind);
  if (f.source) add('source=?', f.source);
  if (f.from) add('occurred_at >= ?', instant(f.from));
  if (f.to) add('occurred_at < ?', instant(shift('day', f.to, 1)));
  const w = where.join(' and ');
  const [{ n, cents }] = await q<{ n: number; cents: number }>(
    `select count(*)::int n, coalesce(sum(case when kind='spend' then amount_cents when kind='refund' then -amount_cents else 0 end),0)::int cents from transactions where ${w}`, args);
  const pages = Math.max(1, Math.ceil(n / f.size));
  const page = Math.min(f.page, pages); // a delete can leave the last page empty
  const rows = await q(
    `select id, merchant, amount_cents, kind, source, method, category_id,
     to_char(occurred_at at time zone '${TIMEZONE}', 'DD Mon YYYY, HH12:MI AM') at
     from transactions where ${w} order by ${SORTS[f.sort][1]} limit ${f.size} offset ${(page - 1) * f.size}`, args);
  return { rows, total: n, cents, page, pages };
}

export const POINT_SORTS = {
  new: ['Newest first', 'occurred_at desc, id desc'],
  old: ['Oldest first', 'occurred_at asc, id asc'],
  most: ['Most points', 'abs(points) desc, id desc'],
  least: ['Fewest points', 'abs(points) asc, id desc'],
} as const;
export type PointFilters = { source: string; dir: '' | 'in' | 'out'; from: string; to: string; sort: keyof typeof POINT_SORTS; size: number; page: number };

export function parsePointFilters(sp: Record<string, string | undefined>): PointFilters {
  const size = Number(sp.size);
  return {
    source: (sp.source ?? '').slice(0, 60),
    dir: sp.dir === 'in' || sp.dir === 'out' ? sp.dir : '',
    from: DATE.test(sp.from ?? '') ? sp.from! : '',
    to: DATE.test(sp.to ?? '') ? sp.to! : '',
    sort: (sp.sort ?? '') in POINT_SORTS ? (sp.sort as keyof typeof POINT_SORTS) : 'new',
    size: SIZES.includes(size) ? size : 50,
    page: Math.max(1, Math.floor(Number(sp.page) || 1)),
  };
}

export async function listPoints(userId: number, f: PointFilters) {
  const args: unknown[] = [userId];
  const where = ['user_id=$1'];
  const add = (sql: string, v: unknown) => { args.push(v); where.push(sql.replace('?', `$${args.length}`)); };
  if (f.source) add('source=?', f.source);
  if (f.dir === 'in') where.push('points > 0'); else if (f.dir === 'out') where.push('points < 0');
  if (f.from) add('occurred_at >= ?', instant(f.from));
  if (f.to) add('occurred_at < ?', instant(shift('day', f.to, 1)));
  const w = where.join(' and ');
  const [{ n, net }] = await q<{ n: number; net: number }>(`select count(*)::int n, coalesce(sum(points),0)::int net from points where ${w}`, args);
  const pages = Math.max(1, Math.ceil(n / f.size));
  const page = Math.min(f.page, pages);
  const rows = await q<{ id: number; source: string; points: number; at: string }>(
    `select id, source, points, to_char(occurred_at at time zone '${TIMEZONE}', 'DD Mon YYYY, HH12:MI AM') at
     from points where ${w} order by ${POINT_SORTS[f.sort][1]} limit ${f.size} offset ${(page - 1) * f.size}`, args);
  return { rows, total: n, net, page, pages };
}
