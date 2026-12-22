// A shared fund kept by someone else, who reports each change as a running line of text:
// "Balance as at 2 Dec 2026 = RM1582 - RM680 tuition = RM902".
// Kept apart from transactions, so money topped up into the fund is not counted as spending twice.
import { q } from './db.ts';
import { toCents } from './parsers.ts';
import { rm } from './periods.ts';

export type FundItem = { c: number; l: string }; // signed cents, label
export type FundLine = { date: string; priorCents: number | null; items: FundItem[]; balanceCents: number; line: string };

export const isFundText = (s: string) => /\bbalance\s+as\s+at\b/i.test(s);

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const NUM = String.raw`RM\s?([\d,]+(?:\.\d{1,2})?)`;
const p2 = (n: number) => String(n).padStart(2, '0');

/** Every "Balance as at" line in a message, in order. Lines that cannot be read go into `skipped`. */
export function parseFund(text: string, now = new Date(), skipped: string[] = []): FundLine[] {
  const out: FundLine[] = [];
  text = text.replace(/[\u2012-\u2015\u2212\uFE63\uFF0D]/g, '-').replace(/[\uFE62\uFF0B]/g, '+'); // dashes some keyboards type for minus
  const today = new Date(now.getTime() + 8 * 3600e3); // Malaysia time
  let prev: { y: number; m: number } | null = null;
  for (const chunk of text.split(/balance\s+as\s+at\s*/i).slice(1)) {
    const s = chunk.replace(/\s+/g, ' ').trim();
    const skip = () => skipped.push(`Balance as at ${s}`.slice(0, 80));
    const d = s.match(/^(\d{1,2})\s*([A-Za-z]{3})[a-z]*\.?(?:\s+(\d{4}))?/);
    const m = d ? MONTHS.indexOf(d[2].toLowerCase()) : -1;
    if (!d || m < 0) { skip(); continue; }
    // No year: carry on from the line before (rolling into the next year after December), else this year.
    let y: number = d[3] ? Number(d[3]) : prev ? prev.y + (m < prev.m - 6 ? 1 : 0) : today.getUTCFullYear();
    if (!d[3] && !prev && m > today.getUTCMonth() + 1) y--; // a month well ahead of today is last year
    const rest = s.slice(d[0].length);
    const eq = rest.lastIndexOf('=');
    const bal = eq < 0 ? null : rest.slice(eq + 1).match(new RegExp(`^\\s*${NUM}`, 'i'));
    if (!bal) { skip(); continue; }
    let body = rest.slice(0, eq).replace(/^\s*=\s*/, '');
    const prior = body.match(new RegExp(`^${NUM}`, 'i'));
    if (prior) body = body.slice(prior[0].length);
    // A minus or plus only starts an item when RM follows, so a hyphen inside a label stays in the label.
    const items = [...body.matchAll(new RegExp(String.raw`([+-])\s*${NUM}\s*(.*?)(?=\s*[+-]\s*RM|$)`, 'gi'))]
      .map((x) => ({ c: (x[1] === '-' ? -1 : 1) * toCents(x[2]), l: x[3].trim().slice(0, 80) }));
    if (!items.length || items.some((i) => !Number.isFinite(i.c))) { skip(); continue; }
    const date = `${y}-${p2(m + 1)}-${p2(Number(d[1]))}`;
    if (Number.isNaN(new Date(date).getTime())) { skip(); continue; }
    prev = { y, m };
    out.push({ date, priorCents: prior ? toCents(prior[1]) : null, items, balanceCents: toCents(bal[1]), line: `Balance as at ${s}`.slice(0, 300) });
  }
  return out;
}

/** The same step reported again, even with a corrected date, label or balance, is the same entry.
 *  With no starting figure the balance is all that tells two "+ RM800 rental" lines apart. */
const keyOf = (l: Pick<FundLine, 'priorCents' | 'items' | 'balanceCents'>) =>
  [l.priorCents ?? '', ...l.items.map((i) => i.c), l.priorCents === null ? l.balanceCents : ''].join('|');

export type LedgerRow = {
  id: number; date: string; priorCents: number | null; items: FundItem[]; balanceCents: number; line: string;
  sumsCents: number; problems: string[]; edited: boolean;
};

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const num = (c: number) => (c % 100 ? (c / 100).toFixed(2) : String(c / 100));
/** The entry written back as a line in her format, for editing. */
export function fundLine(r: Pick<FundLine, 'date' | 'priorCents' | 'items' | 'balanceCents'>) {
  const [y, m, d] = r.date.split('-').map(Number);
  const items = r.items.map((i) => `${i.c < 0 ? '-' : '+'} RM${num(Math.abs(i.c))}${i.l ? ' ' + i.l : ''}`).join(' ');
  return `Balance as at ${d} ${MON[m - 1]} ${y}${r.priorCents === null ? '' : ` = RM${num(r.priorCents)}`} ${items} = RM${num(r.balanceCents)}`;
}

export type FundGroupBy = 'day' | 'week' | 'month';
/** The day, the week (from Monday) or the month an entry's date falls in, as a sortable key and a heading. */
export function fundGroup(date: string, by: FundGroupBy): { key: string; label: string } {
  const [y, m, d] = date.split('-').map(Number);
  if (by === 'month') return { key: date.slice(0, 7), label: `${MON[m - 1]} ${y}` };
  if (by === 'day') return { key: date, label: `${d} ${MON[m - 1]} ${y}` };
  const t = new Date(Date.UTC(y, m - 1, d));
  t.setUTCDate(d - ((t.getUTCDay() + 6) % 7));
  const key = t.toISOString().slice(0, 10);
  return { key, label: `Week of ${t.getUTCDate()} ${MON[t.getUTCMonth()]} ${t.getUTCFullYear()}` };
}

/** All entries in date order, each checked against its own sum and against the line before it. */
export async function fundLedger(userId: number) {
  const rows = await q<{ id: number; date: string; prior_cents: number | null; items: FundItem[]; balance_cents: number; line: string; edited: boolean }>(
    "select id, to_char(entry_date,'YYYY-MM-DD') date, prior_cents, items, balance_cents, line, edited from fund_entries where user_id=$1 and removed_at is null order by entry_date, id", [userId]);
  let last: number | null = null; // her balance on the line before
  let sums: number | null = null; // the balance worked out from the first figure onwards
  const out: LedgerRow[] = rows.map((r) => {
    const items: FundItem[] = typeof r.items === 'string' ? JSON.parse(r.items) : r.items;
    const change = items.reduce((a: number, i: FundItem) => a + i.c, 0);
    const start = r.prior_cents ?? last;
    const problems: string[] = [];
    if (start !== null && start + change !== r.balance_cents)
      problems.push(`${rm(start)} ${items.map((i: FundItem) => `${i.c < 0 ? '−' : '+'} ${rm(Math.abs(i.c))}`).join(' ')} is ${rm(start + change)}, not ${rm(r.balance_cents)}.`);
    if (r.prior_cents !== null && last !== null && r.prior_cents !== last)
      problems.push(`Starts from ${rm(r.prior_cents)}, but the line before ended at ${rm(last)}.`);
    if (items.some((i: FundItem) => !i.l)) problems.push('One amount has no label.');
    const sumsCents: number = (sums ?? start ?? r.balance_cents - change) + change;
    sums = sumsCents;
    last = r.balance_cents;
    return { id: r.id, date: r.date, priorCents: r.prior_cents, items, balanceCents: r.balance_cents, line: r.line, sumsCents, problems, edited: r.edited };
  });
  return { rows: out, balanceCents: last, sumsCents: sums };
}

export async function ingestFund(userId: number, text: string, now = new Date()) {
  const skipped: string[] = [];
  const lines = parseFund(text, now, skipped);
  const unread = skipped.length ? `${skipped.length} could not be read, starting "${skipped[0]}".` : '';
  if (!lines.length) return { status: 'unrecognised' as const, message: `Household fund: no "Balance as at" line could be read. ${unread}`.trim() };
  const added: string[] = [];
  for (const l of lines) {
    // A repeat updates the date, wording and balance, since a later message may correct them,
    // unless you edited or removed the entry yourself: then your change stands.
    const [r] = await q<{ fresh: boolean }>(
      `insert into fund_entries (user_id, entry_date, prior_cents, items, balance_cents, line, key) values ($1,$2,$3,$4,$5,$6,$7)
       on conflict (user_id, key) do update set entry_date=excluded.entry_date, items=excluded.items, balance_cents=excluded.balance_cents, line=excluded.line
       where not fund_entries.edited and fund_entries.removed_at is null
       returning (xmax = 0) fresh`,
      [userId, l.date, l.priorCents, JSON.stringify(l.items), l.balanceCents, l.line, keyOf(l)]);
    if (r?.fresh) added.push(keyOf(l));
  }
  const { rows, balanceCents, sumsCents } = await fundLedger(userId);
  const flagged = rows.filter((r) => r.problems.length && added.includes(keyOf(r)));
  console.log('fund ingest', { read: lines.length, added: added.length, unread: skipped.length }); // counts only, no amounts
  const known = lines.length - added.length;
  const parts = [`Household fund: read ${lines.length} ${lines.length === 1 ? 'line' : 'lines'}, ${added.length} new${known ? `, ${known} already recorded` : ''}.`, unread,
    `Balance ${rm(balanceCents ?? 0)}${sumsCents !== balanceCents ? `, but the sums give ${rm(sumsCents ?? 0)}` : ''}.`,
    ...flagged.map((r) => `Check ${r.date}: ${r.problems[0]}`)];
  return { status: added.length ? ('saved' as const) : ('duplicate' as const), message: parts.filter(Boolean).join(' ') };
}

/** Your correction, typed as one "Balance as at" line. It keeps the entry's key, so a later share of the original line leaves it alone. */
export async function updateFundEntry(userId: number, id: number, text: string, now = new Date()) {
  const lines = parseFund(text, now);
  if (lines.length !== 1) return false;
  const l = lines[0];
  return (await q(
    `update fund_entries set entry_date=$1, prior_cents=$2, items=$3, balance_cents=$4, line=$5, edited=true
     where id=$6 and user_id=$7 and removed_at is null returning id`,
    [l.date, l.priorCents, JSON.stringify(l.items), l.balanceCents, l.line, id, userId])).length > 0;
}

/** An entry you add by hand. It starts from the balance of the entry before its date and is marked
 *  edited, so a later share with the same step counts it as already recorded and leaves it as you wrote it. */
export async function addFundEntry(userId: number, x: { date: string; cents: number; label: string }): Promise<'added' | 'exists' | 'invalid'> {
  const label = x.label.replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(x.date) || Number.isNaN(new Date(x.date).getTime())) return 'invalid';
  if (!Number.isInteger(x.cents) || x.cents === 0 || Math.abs(x.cents) >= 100_000_000) return 'invalid';
  const [before] = await q<{ balance_cents: number }>(
    'select balance_cents from fund_entries where user_id=$1 and removed_at is null and entry_date <= $2 order by entry_date desc, id desc limit 1', [userId, x.date]);
  const priorCents = before?.balance_cents ?? null;
  const l = { date: x.date, priorCents, items: [{ c: x.cents, l: label }], balanceCents: (priorCents ?? 0) + x.cents };
  const line = fundLine(l);
  const [r] = await q(
    `insert into fund_entries (user_id, entry_date, prior_cents, items, balance_cents, line, key, edited) values ($1,$2,$3,$4,$5,$6,$7,true)
     on conflict (user_id, key) do nothing returning id`,
    [userId, l.date, l.priorCents, JSON.stringify(l.items), l.balanceCents, line, keyOf(l)]);
  return r ? 'added' : 'exists';
}

/** Hidden rather than deleted, so sharing a message that still has the line does not bring it back. */
export async function removeFundEntry(userId: number, id: number) {
  await q('update fund_entries set removed_at=now() where id=$1 and user_id=$2', [id, userId]);
}
