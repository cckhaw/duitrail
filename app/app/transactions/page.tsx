import Link from 'next/link';
import AddForm from '@/components/AddForm';
import AddPointsForm from '@/components/AddPointsForm';
import Pager from '@/components/Pager';
import { requireUser } from '@/lib/auth';
import { deletePoints, deleteTransaction, editTransaction } from '@/lib/actions';
import { q } from '@/lib/db';
import { payLabel, payMethods } from '@/lib/config';
import { rm, today } from '@/lib/periods';
import { POINT_SORTS, SIZES, SORTS, listPoints, listTransactions, parsePointFilters, parseFilters } from '@/lib/transactions';

export const metadata = { title: 'Transactions' };

type SP = Record<string, string | undefined>;
const KIND_NAME: Record<string, string> = { spend: 'Spending', transfer: 'Own transfer', refund: 'Refund', income: 'Money in' };

/** Builds a link that keeps the filters and changes only what is asked. */
function href(tab: string, f: Record<string, unknown>, defaults: Record<string, unknown>, over: Record<string, unknown>) {
  const u = new URLSearchParams();
  if (tab !== 'transactions') u.set('tab', tab);
  for (const [k, v] of Object.entries({ ...f, ...over })) if (v !== '' && v !== defaults[k]) u.set(k, String(v));
  return `/app/transactions${u.size ? `?${u}` : ''}`;
}

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const tab = sp.tab === 'points' || sp.tab === 'add' ? sp.tab : 'transactions';
  const methods = payMethods(user.pay_methods);
  const tabs = (
    <nav className="tabs" aria-label="Transactions sections">
      {([['transactions', 'Transactions'], ['points', 'Reward points'], ['add', 'Add']] as const).map(([k, name]) => (
        <Link key={k} href={k === 'transactions' ? '/app/transactions' : `/app/transactions?tab=${k}`} aria-current={tab === k ? 'page' : undefined}>{name}</Link>))}
    </nav>);
  const head = <div className="head"><h1>Transactions</h1>{tab === 'transactions' && <a href="/api/export">Download CSV</a>}</div>;

  if (tab === 'add') {
    const programmes = (await q<{ source: string }>('select distinct source from points where user_id=$1 order by source', [user.id])).map((x) => x.source);
    const categories = await q<{ id: number; name: string }>('select id, name from categories where user_id=$1 order by name', [user.id]);
    return (<>{head}{tabs}
      <section className="panel addbox">
        <div className="mode" role="radiogroup" aria-label="What are you adding?">
          <input type="radio" name="what" id="add-pay" className="m-pay" defaultChecked /><label htmlFor="add-pay">Payment</label>
          <input type="radio" name="what" id="add-pts" className="m-pts" /><label htmlFor="add-pts">Reward points</label>
        </div>
        <div className="pane pane-pay"><AddForm categories={categories} today={today()} methods={methods} />
          <p className="muted hint">Change the Paid with choices under <Link href="/app/settings">Settings</Link>.</p></div>
        <div className="pane pane-pts"><AddPointsForm programmes={programmes} today={today()} /></div>
      </section></>);
  }

  if (tab === 'points') {
    const f = parsePointFilters(sp);
    const programmes = (await q<{ source: string }>('select distinct source from points where user_id=$1 order by source', [user.id])).map((x) => x.source);
    const { rows, total, net, page, pages } = await listPoints(user.id, f);
    const active = Boolean(f.source || f.dir || f.from || f.to);
    const go = (over: Record<string, unknown>) => href('points', f, { sort: 'new', size: 50, page: 1 }, over);
    return (<>{head}{tabs}
      <section className="panel">
        <form method="get" className="bar">
          <input type="hidden" name="tab" value="points" />
          <label>Programme<select name="source" defaultValue={f.source}><option value="">All programmes</option>{programmes.map((p) => <option key={p} value={p}>{p}</option>)}</select></label>
          <label>Sort by<select name="sort" defaultValue={f.sort}>{Object.entries(POINT_SORTS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select></label>
          <button className="btn">Apply</button>
          <details style={{ flexBasis: '100%' }} open={Boolean(f.dir || f.from || f.to || f.size !== 50)}>
            <summary className="filter-head"><b>More filters</b></summary>
            <div className="row filters">
              <label>Type<select name="dir" defaultValue={f.dir}><option value="">Earned and used</option><option value="in">Earned</option><option value="out">Used</option></select></label>
              <label>From<input type="date" name="from" defaultValue={f.from} /></label>
              <label>To<input type="date" name="to" defaultValue={f.to} /></label>
              <label>Per page<select name="size" defaultValue={f.size}>{SIZES.map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
            </div>
          </details>
        </form>
        {(active || f.sort !== 'new' || f.size !== 50) && <p style={{ margin: '12px 0 0' }}><Link className="btn quiet" href="/app/transactions?tab=points">Reset</Link></p>}
      </section>
      <section className="panel">
        <p className="muted" style={{ marginTop: 0 }} role="status">
          {total === 0 ? (active ? 'No points match these filters.' : 'No reward points yet. They appear here when a message is converted in the Inbox, or add them by hand.')
            : `Showing ${(page - 1) * f.size + 1} to ${(page - 1) * f.size + rows.length} of ${total}. Net points in these: ${net > 0 ? '+' : ''}${net.toLocaleString()}.`}
        </p>
        {rows.map((x) => (
          <div className="item prow" key={x.id}>
            <div><strong>{x.source}</strong><div className="sub">{x.at}</div></div>
            <span className={`amt ${x.points > 0 ? 'pos' : ''}`}>{x.points > 0 ? '+' : ''}{x.points.toLocaleString()}</span>
            <form action={deletePoints}><input type="hidden" name="id" value={x.id} /><button className="btn quiet danger">Delete</button></form>
          </div>))}
        <Pager page={page} pages={pages} href={(p) => go({ page: p })} />
      </section></>);
  }

  const f = parseFilters(sp);
  const categories = await q<{ id: number; name: string }>('select id, name from categories where user_id=$1 order by name', [user.id]);
  const ruled = new Set((await q<{ keyword: string; category_id: number }>('select keyword, category_id from rules where user_id=$1', [user.id])).map((r) => `${r.keyword}|${r.category_id}`));
  const cat = new Map(categories.map((c) => [c.id, c.name]));
  const sources = await q<{ source: string }>('select distinct source from transactions where user_id=$1 order by source', [user.id]);
  const { rows, total, cents, page, pages } = await listTransactions(user.id, f);
  const active = Boolean(f.q || f.category || f.kind || f.source || f.from || f.to);
  const go = (over: Record<string, unknown>) => href('transactions', f, { sort: 'new', size: 50, page: 1 }, over);
  return (<>{head}{tabs}
    <section className="panel">
      <form method="get" className="bar">
        <label className="grow">Search<input name="q" type="search" defaultValue={f.q} placeholder="For example Kopi" maxLength={80} /></label>
        <label>Sort by<select name="sort" defaultValue={f.sort}>{Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select></label>
        <button className="btn">Apply</button>
        <details style={{ flexBasis: '100%' }} open={Boolean(f.category || f.kind || f.source || f.from || f.to || f.size !== 50)}>
          <summary className="filter-head"><b>More filters</b></summary>
          <div className="row filters">
            <label>Category<select name="category" defaultValue={f.category}><option value="">All categories</option><option value="none">Not yet sorted</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label>Type<select name="kind" defaultValue={f.kind}><option value="">All types</option>{Object.entries(KIND_NAME).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label>Paid with<select name="source" defaultValue={f.source}><option value="">All</option>{sources.map((x) => <option key={x.source} value={x.source}>{payLabel(methods, x.source)}</option>)}</select></label>
            <label>From<input type="date" name="from" defaultValue={f.from} /></label>
            <label>To<input type="date" name="to" defaultValue={f.to} /></label>
            <label>Per page<select name="size" defaultValue={f.size}>{SIZES.map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
          </div>
        </details>
      </form>
      {(active || f.sort !== 'new' || f.size !== 50) && <p style={{ margin: '12px 0 0' }}><Link className="btn quiet" href="/app/transactions">Reset</Link></p>}
    </section>
    <section className="panel">
      <p className="muted" style={{ marginTop: 0 }} role="status">
        {total === 0 ? (active ? 'No transactions match these filters.' : 'Nothing here yet.')
          : `Showing ${(page - 1) * f.size + 1} to ${(page - 1) * f.size + rows.length} of ${total}. ${active ? `Net spent in these: ${rm(cents)}.` : ''}`}
      </p>
      {rows.map((t: any) => (
        <details className="item" key={`${t.id}-${t.category_id}-${t.kind}`}>
          <summary>
            <strong>{t.merchant}</strong><span className="amt">{t.kind === 'refund' ? '−' : ''}{rm(t.amount_cents)}</span>
            <span className="sub">{t.at} · {payLabel(methods, t.source)}{t.method ? ` ${t.method}` : ''}
              <span className="chip">{t.category_id ? cat.get(t.category_id) : t.kind === 'spend' || t.kind === 'refund' ? 'Not yet sorted' : KIND_NAME[t.kind]}</span></span>
          </summary>
          <div className="edit">
            <form action={editTransaction} id={`e${t.id}`} className="fields">
              <input type="hidden" name="id" value={t.id} />
              {ruled.has(`${t.merchant.toLowerCase()}|${t.category_id}`) && <input type="hidden" name="had" value="1" />}
              <label>Category<select name="category" defaultValue={t.category_id ?? ''}><option value="">Not yet sorted</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
              <label>Type<select name="kind" defaultValue={t.kind}>{Object.entries(KIND_NAME).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              <label className="switch wide"><span>Always for this merchant<small>Sort future {t.merchant} the same way</small></span><input type="checkbox" name="remember" defaultChecked={ruled.has(`${t.merchant.toLowerCase()}|${t.category_id}`)} /></label>
            </form>
            <form action={deleteTransaction} id={`d${t.id}`}><input type="hidden" name="id" value={t.id} /></form>
            <div className="acts"><button className="btn" form={`e${t.id}`}>Save</button><button className="btn quiet danger del" form={`d${t.id}`}>Delete</button></div>
          </div>
        </details>))}
      <Pager page={page} pages={pages} href={(p) => go({ page: p })} />
    </section></>);
}
