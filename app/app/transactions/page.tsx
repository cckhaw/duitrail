import Link from 'next/link';
import AddForm from '@/components/AddForm';
import { requireUser } from '@/lib/auth';
import { deletePoints, deleteTransaction, editTransaction } from '@/lib/actions';
import { q } from '@/lib/db';
import { TIMEZONE, payLabel, payMethods } from '@/lib/config';
import { rm, today } from '@/lib/periods';

export const metadata = { title: 'Transactions' };
const SIZE = 50;

export default async function Page({ searchParams }: { searchParams: Promise<{ category?: string; page?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const page = Math.max(0, Math.floor(Number(sp.page) || 0));
  const none = sp.category === 'none';
  const cat = Number(sp.category) || null;
  const categories = await q<{ id: number; name: string }>('select id, name from categories where user_id=$1 order by name', [user.id]);
  const methods = payMethods(user.pay_methods);
  const pts = await q<{ id: number; source: string; points: number; at: string }>(
    `select id, source, points, to_char(occurred_at at time zone '${TIMEZONE}', 'DD Mon YYYY, HH12:MI AM') at from points where user_id=$1 order by occurred_at desc, id desc limit 20`, [user.id]);
  const rows = await q(
    `select id, merchant, amount_cents, kind, source, method, category_id,
     to_char(occurred_at at time zone '${TIMEZONE}', 'DD Mon YYYY, HH12:MI AM') at
     from transactions where user_id=$1 and ($2::int is null or category_id=$2) and (not $3 or (category_id is null and kind in ('spend','refund')))
     order by occurred_at desc, id desc limit ${SIZE + 1} offset $4`, [user.id, cat, none, page * SIZE]);
  const link = (p: number) => `/app/transactions?page=${p}${sp.category ? `&category=${cat ?? 'none'}` : ''}`;

  return (<>
    <div className="head"><h1>Transactions</h1><a href="/api/export">Download CSV</a></div>
    <section className="panel"><h2>Add by hand</h2><AddForm categories={categories} today={today()} methods={methods} /><p className="muted hint">Change the Paid with choices under <Link href="/app/categories">Categories</Link>.</p></section>
    <section className="panel scroll">
      {sp.category && <p><Link href="/app/transactions">Show all categories</Link></p>}
      <table className="txns">
        <thead><tr><th>When and where</th><th className="num">Amount</th><th>Sort it</th><th /></tr></thead>
        <tbody>{rows.slice(0, SIZE).map((t: any) => (
          <tr key={`${t.id}-${t.category_id}-${t.kind}`}>
            <td><strong>{t.merchant}</strong><div className="muted">{t.at}, {payLabel(methods, t.source)} {t.method}</div></td>
            <td className="num">{rm(t.amount_cents)}{t.kind !== 'spend' && <div className="muted">{t.kind}</div>}</td>
            <td><form action={editTransaction}>
              <input type="hidden" name="id" value={t.id} />
              <select name="category" defaultValue={t.category_id ?? ''} aria-label="Category"><option value="">Not yet sorted</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
              <select name="kind" defaultValue={t.kind} aria-label="Type"><option value="spend">Spending</option><option value="transfer">Own transfer</option><option value="refund">Refund</option><option value="income">Money in</option></select>
              <label><input type="checkbox" name="remember" />Always for this merchant</label>
              <button className="btn quiet">Save</button>
            </form></td>
            <td><form action={deleteTransaction}><input type="hidden" name="id" value={t.id} /><button className="btn quiet danger">Delete</button></form></td>
          </tr>))}</tbody>
      </table>
      {rows.length === 0 && <p style={{ marginTop: 14 }}>Nothing here yet.</p>}
      <p className="nav" style={{ marginTop: 14 }}>{page > 0 && <Link href={link(page - 1)}>Newer</Link>}{rows.length > SIZE && <Link href={link(page + 1)}>Older</Link>}</p>
    </section>
    {pts.length > 0 && <section className="panel scroll"><h2>Reward points</h2>
      <table className="stackrows"><tbody>{pts.map((x) => (
        <tr key={x.id}><td><strong>{x.points > 0 ? '+' : ''}{x.points.toLocaleString()} points</strong><div className="muted">{x.at}, {payLabel(methods, x.source)}</div></td>
          <td><form action={deletePoints}><input type="hidden" name="id" value={x.id} /><button className="btn quiet danger">Delete</button></form></td></tr>))}</tbody></table>
    </section>}
  </>);
}
