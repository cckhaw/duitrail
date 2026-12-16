import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { report } from '@/lib/reports';
import { label, PERIODS, rm, shift, startOf, today, type Period } from '@/lib/periods';

export const metadata = { title: 'Overview' };
import { payLabel, payMethods } from '@/lib/config';

export default async function Overview({ searchParams }: { searchParams: Promise<{ p?: string; d?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const period: Period = PERIODS.includes(sp.p as Period) ? (sp.p as Period) : 'month';
  const date = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(sp.d ?? '') ? sp.d! : today();
  const start = startOf(period, date);
  const r = await report(user.id, period, start);
  const max = Math.max(1, ...r.series.map((s) => s.cents));
  const href = (p: Period, d: string) => `/app?p=${p}&d=${d}`;
  const diff = r.total - r.previous;
  const catMax = Math.max(1, ...r.categories.map((c) => c.cents));

  return (<>
    <div className="head">
      <nav className="seg" aria-label="Group by">
        {PERIODS.map((p) => <Link key={p} href={href(p, date)} aria-current={p === period ? 'page' : undefined}>{p[0].toUpperCase() + p.slice(1)}</Link>)}
      </nav>
      <div className="nav"><Link href={href(period, shift(period, start, -1))}>Earlier</Link><strong>{label(period, start)}</strong><Link href={href(period, shift(period, start, 1))}>Later</Link></div>
    </div>
    {r.unrecognised > 0 && <p className="alert">{r.unrecognised} message(s) could not be read. <Link href="/app/inbox">Review them</Link></p>}

    <section className="panel">
      <div className="muted">Spent</div>
      <div className="total-big">{rm(r.total)}</div>
      <div className="muted">
        {r.count} payment{r.count === 1 ? '' : 's'}. {r.previous > 0 ? `${rm(Math.abs(diff))} ${diff >= 0 ? 'more' : 'less'} than the previous ${period}.` : ''}
        {r.transfers > 0 && ` Not counted: ${rm(r.transfers)} moved between your own accounts.`}
        {r.points > 0 && ` ${r.points.toLocaleString()} reward points earned.`}
      </div>
      <div className="chart">
        {r.series.map((s) => { const h = `${(Math.max(0, s.cents) / max) * 82}%`; return (
          <Link key={s.bucket} className="col" href={href(period, s.bucket)} aria-current={s.bucket === start ? 'true' : undefined}
            aria-label={`${label(period, s.bucket, true)}: ${rm(s.cents)}`} style={{ '--h': h } as React.CSSProperties}>
            <span>{rm(s.cents)}</span><i style={{ height: h }} />
          </Link>); })}
      </div>
      <div className="axis" data-dense={r.series.length > 14 ? 'y' : undefined} aria-hidden="true">{r.series.map((s) => <span key={s.bucket}>{label(period, s.bucket, true)}</span>)}</div>
      <details><summary>Show as a table</summary><table><tbody>{r.series.map((s) => <tr key={s.bucket}><td>{label(period, s.bucket, true)}</td><td className="num">{rm(s.cents)}</td></tr>)}</tbody></table></details>
    </section>

    <div className="two">
      <section className="panel">
        <h2>By category</h2>
        {r.categories.length === 0 ? <p>No spending in this period. <Link href="/app/connect">Connect your phone</Link> or <Link href="/app/transactions">add one by hand</Link>.</p> :
          <ul className="bars">{r.categories.map((c) => {
            const budget = period === 'month' ? c.budget_cents : null;
            const over = budget != null && c.cents > budget;
            return (<li key={c.id ?? 0}>
              <div><Link href={`/app/transactions?category=${c.id ?? 'none'}`}>{c.name}</Link><span className="num">{rm(c.cents)}{budget ? ` of ${rm(budget)}` : ''}{over ? ', over budget' : ''}</span></div>
              <span className="track"><i className={over ? 'over' : ''} style={{ width: `${Math.min(100, (Math.max(0, c.cents) / (budget || catMax)) * 100)}%` }} /></span>
            </li>); })}</ul>}
      </section>
      <section className="panel">
        <h2>Where it went</h2>
        <table><tbody>{r.merchants.map((m) => <tr key={m.merchant}><td>{m.merchant}<div className="muted">{m.n} payment{m.n === 1 ? '' : 's'}</div></td><td className="num">{rm(m.cents)}</td></tr>)}</tbody></table>
        {r.rewards.length > 0 && <><h2 style={{ marginTop: 22 }}>Reward points</h2>
          <table><thead><tr><th /><th className="num">This {period}</th><th className="num">Balance</th></tr></thead><tbody>{r.rewards.map((w) => <tr key={w.source}><td>{payLabel(payMethods(user.pay_methods), w.source)}</td><td className="num">{w.period > 0 ? '+' : ''}{w.period.toLocaleString()}</td><td className="num">{w.balance.toLocaleString()}</td></tr>)}</tbody></table></>}
        {r.sources.length > 0 && <><h2 style={{ marginTop: 22 }}>Paid with</h2>
          <table><tbody>{r.sources.map((s) => <tr key={s.source}><td>{payLabel(payMethods(user.pay_methods), s.source)}</td><td className="num">{rm(s.cents)}</td></tr>)}</tbody></table></>}
      </section>
    </div>
  </>);
}
