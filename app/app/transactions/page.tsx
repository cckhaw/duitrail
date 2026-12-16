import Link from 'next/link';
import AddForm from '@/components/AddForm';
import { requireUser } from '@/lib/auth';
import { deletePoints, deleteTransaction, editTransaction } from '@/lib/actions';
import { q } from '@/lib/db';
import { TIMEZONE, payLabel, payMethods } from '@/lib/config';
import { rm, today } from '@/lib/periods';
import { SIZES, SORTS, listTransactions, parseFilters, type Filters } from '@/lib/transactions';

export const metadata = { title: 'Transactions' };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const f = parseFilters(await searchParams);
  const categories = await q<{ id: number; name: string }>('select id, name from categories where user_id=$1 order by name', [user.id]);
  const methods = payMethods(user.pay_methods);
  const pts = await q<{ id: number; source: string; points: number; at: string }>(
    `select id, source, points, to_char(occurred_at at time zone '${TIMEZONE}', 'DD Mon YYYY, HH12:MI AM') at from points where user_id=$1 order by occurred_at desc, id desc limit 20`, [user.id]);
  const sources = await q<{ source: string }>('select distinct source from transactions where user_id=$1 order by source', [user.id]);
  const { rows, total, cents, page, pages } = await listTransactions(user.id, f);
  const active = Boolean(f.q || f.category || f.kind || f.source || f.from || f.to);

  // Links keep every filter and change only what is asked.
  const link = (over: Partial<Filters>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...f, ...over })) if (v !== '' && !(k === 'page' && v === 1) && !(k === 'sort' && v === 'new') && !(k === 'size' && v === 50)) u.set(k, String(v));
    return `/app/transactions${u.size ? `?${u}` : ''}`;
  };
  const near = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 2);
  const pager = pages > 1 && (
    <nav className="pager" aria-label="Pages">
      {page > 1 ? <Link href={link({ page: 1 })} aria-label="First page">«</Link> : <span className="off">«</span>}
      {page > 1 ? <Link href={link({ page: page - 1 })}>Previous</Link> : <span className="off">Previous</span>}
      {near.map((n, i) => (<span key={n} style={{ display: 'contents' }}>
        {i > 0 && n - near[i - 1] > 1 && <span className="gap">…</span>}
        {n === page ? <span aria-current="page" className="now">{n}</span> : <Link href={link({ page: n })}>{n}</Link>}
      </span>))}
      {page < pages ? <Link href={link({ page: page + 1 })}>Next</Link> : <span className="off">Next</span>}
      {page < pages ? <Link href={link({ page: pages })} aria-label="Last page">»</Link> : <span className="off">»</span>}
    </nav>);

  return (<>
    <div className="head"><h1>Transactions</h1><a href="/api/export">Download CSV</a></div>
    <section className="panel"><h2>Add by hand</h2><AddForm categories={categories} today={today()} methods={methods} /><p className="muted hint">Change the Paid with choices under <Link href="/app/categories">Categories</Link>.</p></section>
    <section className="panel">
      <details open={active}>
        <summary className="filter-head"><b>Filter and sort</b>{active && <span className="muted"> · filters on</span>}</summary>
        <form method="get" className="row filters">
          <label>Search name<input name="q" defaultValue={f.q} placeholder="For example Kopi" maxLength={80} /></label>
          <label>Category<select name="category" defaultValue={f.category}><option value="">All categories</option><option value="none">Not yet sorted</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label>Type<select name="kind" defaultValue={f.kind}><option value="">All types</option><option value="spend">Spending</option><option value="transfer">Own transfer</option><option value="refund">Refund</option><option value="income">Money in</option></select></label>
          <label>Paid with<select name="source" defaultValue={f.source}><option value="">All</option>{sources.map((x) => <option key={x.source} value={x.source}>{payLabel(methods, x.source)}</option>)}</select></label>
          <label>From<input type="date" name="from" defaultValue={f.from} /></label>
          <label>To<input type="date" name="to" defaultValue={f.to} /></label>
          <label>Sort by<select name="sort" defaultValue={f.sort}>{Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select></label>
          <label>Per page<select name="size" defaultValue={f.size}>{SIZES.map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
          <button className="btn">Apply</button>
          {(active || f.sort !== 'new' || f.size !== 50) && <Link className="btn quiet" href="/app/transactions">Reset</Link>}
        </form>
      </details>
    </section>
    <section className="panel scroll">
      <p className="muted" style={{ marginTop: 0 }} role="status">
        {total === 0 ? (active ? 'No transactions match these filters.' : 'Nothing here yet.')
          : `Showing ${(page - 1) * f.size + 1} to ${(page - 1) * f.size + rows.length} of ${total}. ${active ? `Net spent in these: ${rm(cents)}.` : ''}`}
      </p>
      {rows.length > 20 && pager}
      <table className="txns">
        <thead><tr><th>When and where</th><th className="num">Amount</th><th>Sort it</th><th /></tr></thead>
        <tbody>{rows.map((t: any) => (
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
      {pager}
      {pages > 1 && <p className="muted" style={{ textAlign: 'center', margin: '10px 0 0' }}>Page {page} of {pages}</p>}
    </section>
    {pts.length > 0 && <section className="panel scroll"><h2>Reward points</h2>
      <table className="stackrows"><tbody>{pts.map((x) => (
        <tr key={x.id}><td><strong>{x.points > 0 ? '+' : ''}{x.points.toLocaleString()} points</strong><div className="muted">{x.at}, {payLabel(methods, x.source)}</div></td>
          <td><form action={deletePoints}><input type="hidden" name="id" value={x.id} /><button className="btn quiet danger">Delete</button></form></td></tr>))}</tbody></table>
    </section>}
  </>);
}
