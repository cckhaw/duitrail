import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { deleteFundEntry, editFundEntry } from '@/lib/actions';
import { fundGroup, fundLedger, fundLine, type FundGroupBy, type LedgerRow } from '@/lib/fund';
import { rm, today } from '@/lib/periods';
import FundAddForm from '@/components/FundAddForm';

export const metadata = { title: 'Household fund' };

const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const BYS: [FundGroupBy, string][] = [['day', 'Day'], ['week', 'Week'], ['month', 'Month']];
const change = (r: LedgerRow) => r.items.reduce((a, i) => a + i.c, 0);
const signed = (c: number) => `${c < 0 ? '−' : '+'}${rm(Math.abs(c))}`;

const DAYS = [7, 14, 30, 90];
/** The date n-1 days before a YYYY-MM-DD date, so "last 7 days" includes today. */
const back = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) - (n - 1) * 864e5).toISOString().slice(0, 10);

type SP = { bad?: string; tab?: string; by?: string; q?: string; from?: string; to?: string; check?: string; days?: string };

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const bad = Number(sp.bad);
  const tab = sp.tab === 'add' ? 'add' : 'entries';
  const by: FundGroupBy = BYS.some(([k]) => k === sp.by) ? (sp.by as FundGroupBy) : 'month';
  const days = DAYS.includes(Number(sp.days)) ? Number(sp.days) : 0;
  const f = { q: (sp.q ?? '').trim().slice(0, 80), from: sp.from ?? '', to: sp.to ?? '', check: sp.check === '1' };
  const from = days ? back(today(), days) : f.from; // a quick range fills From, so a search keeps it
  const { rows, balanceCents, sumsCents } = await fundLedger(user.id);
  const flagged = rows.filter((r) => r.problems.length);

  const tabs = (
    <nav className="tabs" aria-label="Household fund sections">
      <Link href="/app/fund" aria-current={tab === 'entries' ? 'page' : undefined}>Entries</Link>
      <Link href="/app/fund?tab=add" aria-current={tab === 'add' ? 'page' : undefined}>Add</Link>
    </nav>);
  const summary = rows.length > 0 && (
    <section className="panel">
      <p className="muted">Balance in the latest update</p>
      <p className="total-big num">{rm(balanceCents ?? 0)}</p>
      {sumsCents !== balanceCents
        ? <p className="alert">Adding up every line gives <strong>{rm(sumsCents ?? 0)}</strong>, a difference of {rm(Math.abs((sumsCents ?? 0) - (balanceCents ?? 0)))}.</p>
        : <p className="ok">Every line adds up.</p>}
    </section>);

  if (tab === 'add') return (<>
    <h1>Household fund</h1>{tabs}
    <section className="panel addbox">
      <h2>Add an entry</h2>
      <p className="muted">It starts from the balance of the entry before its date. If a shared message later has the same step, it is counted as already recorded.</p>
      <FundAddForm today={today()} />
    </section>
    {summary}
  </>);

  const q = f.q.toLowerCase();
  const shown = rows.filter((r) => (!q || r.items.some((i) => i.l.toLowerCase().includes(q)))
    && (!from || r.date >= from) && (!f.to || r.date <= f.to) && (!f.check || r.problems.length > 0)).reverse();
  const groups: { key: string; label: string; rows: LedgerRow[] }[] = [];
  for (const r of shown) {
    const g = fundGroup(r.date, by);
    if (groups.at(-1)?.key !== g.key) groups.push({ ...g, rows: [] });
    groups.at(-1)!.rows.push(r);
  }
  const active = Boolean(f.q || f.from || f.to || f.check || days);
  const link = (o: { by?: FundGroupBy; days?: number }) => {
    const d = o.days ?? days;
    return `/app/fund?${new URLSearchParams({ by: o.by ?? by, ...(f.q && { q: f.q }), ...(d ? { days: String(d) } : f.from ? { from: f.from } : {}), ...(f.to && !d && { to: f.to }), ...(f.check && { check: '1' }) })}`;
  };

  return (<>
    <h1>Household fund</h1>{tabs}
    {bad > 0 && <p className="alert" role="alert">That correction could not be read, so nothing changed. Write it as one line, for example: Balance as at 22 Dec 2026 = RM1522 - RM40 breakfast = RM1482</p>}
    {!rows.length ? (
      <section className="panel"><p className="muted">Nothing yet. Share a &quot;Balance as at&quot; message to your Duitrail shortcut, add one under Add, or paste one under Connect phone &gt; Try a message.
        Repeated lines are only counted once, so you can share the whole message every time.</p></section>
    ) : (<>
      {summary}
      {flagged.length > 0 && <p className="alert">{flagged.length} {flagged.length === 1 ? 'entry needs' : 'entries need'} a check. <Link href={`/app/fund?by=${by}&check=1`}>Show them</Link></p>}
      <section className="panel">
        <form method="get" className="bar">
          <input type="hidden" name="by" value={by} />
          <label className="grow">Search<input name="q" type="search" defaultValue={f.q} placeholder="For example petrol" maxLength={80} /></label>
          <button className="btn">Apply</button>
          <details style={{ flexBasis: '100%' }} open={Boolean(f.from || f.to || f.check)}>
            <summary className="filter-head"><b>More filters</b></summary>
            <div className="row filters">
              <label>From<input type="date" name="from" defaultValue={from} /></label>
              <label>To<input type="date" name="to" defaultValue={f.to} /></label>
              <label className="check"><input type="checkbox" name="check" value="1" defaultChecked={f.check} /> Only entries to check</label>
            </div>
          </details>
        </form>
        <nav className="seg" aria-label="Date range" style={{ marginTop: 12 }}>
          <Link href={link({ days: 0 })} aria-current={!days ? 'page' : undefined}>Any time</Link>
          {DAYS.map((n) => <Link key={n} href={link({ days: n })} aria-current={days === n ? 'page' : undefined}>{n} days</Link>)}
        </nav>
        {active && <p style={{ margin: '12px 0 0' }}><Link className="btn quiet" href={`/app/fund?by=${by}`}>Reset</Link></p>}
      </section>
      <section className="panel">
        <div className="head">
          <h2 style={{ margin: 0 }}>Entries</h2>
          <nav className="seg" aria-label="Group by">{BYS.map(([k, name]) => <Link key={k} href={link({ by: k })} aria-current={k === by ? 'page' : undefined}>{name}</Link>)}</nav>
        </div>
        <p className="muted" role="status">{shown.length === 0 ? 'No entries match these filters.'
          : `${shown.length} ${shown.length === 1 ? 'entry' : 'entries'}${active ? `, ${signed(shown.reduce((a, r) => a + change(r), 0))} in all` : ''}. Tap an entry to correct or remove it.`}</p>
        {groups.map((g) => (
          <details key={g.key} open>
            <summary className="filter-head"><b>{g.label}</b><span className="muted num">{g.rows.length} · {signed(g.rows.reduce((a, r) => a + change(r), 0))}</span></summary>
            {g.rows.map((r) => (
              <details className="item" key={`${r.id}-${r.line}`} open={bad === r.id}>
                <summary>
                  <strong>{r.items.map((i) => i.l || '(no label)').join(', ')}</strong>
                  <span className={`amt${change(r) > 0 ? ' pos' : ''}`}>{signed(change(r))}</span>
                  <span className="sub">{day(r.date)} · balance {rm(r.balanceCents)}
                    {r.sumsCents !== r.balanceCents && <span>(sums: {rm(r.sumsCents)})</span>}
                    {r.edited && <span className="chip">Edited</span>}
                    {r.problems.length > 0 && <span className="error">Check: {r.problems.join(' ')}</span>}</span>
                </summary>
                <div className="edit">
                  <form action={editFundEntry} id={`e${r.id}`}>
                    <input type="hidden" name="id" value={r.id} />
                    <label>Correct the line<textarea name="line" rows={3} required defaultValue={fundLine(r)} /></label>
                  </form>
                  <form action={deleteFundEntry} id={`d${r.id}`}><input type="hidden" name="id" value={r.id} /></form>
                  <div className="acts"><button className="btn" form={`e${r.id}`}>Save</button><button className="btn quiet danger del" form={`d${r.id}`}>Remove entry</button></div>
                </div>
              </details>))}
          </details>))}
      </section>
    </>)}
  </>);
}
