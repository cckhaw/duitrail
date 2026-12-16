import { q } from './db.ts';
import { TIMEZONE } from './config.ts';
import { instant, shift, type Period } from './periods.ts';

// Refunds reduce spending; transfers and income are left out.
const NET = "case when t.kind='spend' then t.amount_cents when t.kind='refund' then -t.amount_cents else 0 end";

export async function report(userId: number, period: Period, start: string) {
  const bars = period === 'year' ? 5 : 12;
  const first = shift(period, start, -(bars - 1));
  const range = [userId, instant(start), instant(shift(period, start, 1))];
  const [series, categories, merchants, sources, [totals], [prev], [pts], [month], rewards] = await Promise.all([
    q<{ bucket: string; cents: number }>(
      `select to_char(date_trunc($4, t.occurred_at at time zone '${TIMEZONE}'), 'YYYY-MM-DD') bucket, sum(${NET})::int cents
       from transactions t where t.user_id=$1 and t.occurred_at >= $2 and t.occurred_at < $3 group by 1`,
      [userId, instant(first), range[2], period]),
    q<{ name: string; cents: number; budget_cents: number | null; id: number | null }>(
      `select c.id, coalesce(c.name,'Not yet sorted') name, c.budget_cents, sum(${NET})::int cents
       from transactions t left join categories c on c.id=t.category_id
       where t.user_id=$1 and t.occurred_at >= $2 and t.occurred_at < $3 and t.kind in ('spend','refund')
       group by c.id, c.name, c.budget_cents order by cents desc`, range),
    q<{ merchant: string; cents: number; n: number }>(
      `select merchant, sum(${NET})::int cents, count(*)::int n from transactions t
       where user_id=$1 and occurred_at >= $2 and occurred_at < $3 and kind='spend' group by merchant order by cents desc limit 6`, range),
    q<{ source: string; cents: number }>(
      `select source, sum(${NET})::int cents from transactions t where user_id=$1 and occurred_at >= $2 and occurred_at < $3
       and kind in ('spend','refund') group by source order by cents desc`, range),
    q<{ cents: number; n: number; transfers: number }>(
      `select coalesce(sum(${NET}),0)::int cents, (count(*) filter (where kind='spend'))::int n,
       coalesce(sum(amount_cents) filter (where kind='transfer'),0)::int transfers
       from transactions t where user_id=$1 and occurred_at >= $2 and occurred_at < $3`, range),
    q<{ cents: number }>(`select coalesce(sum(${NET}),0)::int cents from transactions t where user_id=$1 and occurred_at >= $2 and occurred_at < $3`,
      [userId, instant(shift(period, start, -1)), range[1]]),
    q<{ points: number }>('select coalesce(sum(points),0)::int points from points where user_id=$1 and occurred_at >= $2 and occurred_at < $3', range),
    q<{ n: number }>("select count(*)::int n from messages where user_id=$1 and status='unrecognised'", [userId]),
    // Per programme: this period, and the running balance (earned minus used) over all time.
    q<{ source: string; period: number; balance: number }>(
      `select source, (coalesce(sum(points) filter (where occurred_at >= $2 and occurred_at < $3), 0))::int period, sum(points)::int balance
       from points where user_id=$1 group by source order by balance desc`, range),
  ]);
  const byBucket = new Map(series.map((s) => [s.bucket, s.cents]));
  return {
    series: Array.from({ length: bars }, (_, i) => { const b = shift(period, first, i); return { bucket: b, cents: byBucket.get(b) ?? 0 }; }),
    categories, merchants, sources, total: totals.cents, count: totals.n, transfers: totals.transfers,
    previous: prev.cents, points: pts.points, unrecognised: month.n, rewards,
  };
}
