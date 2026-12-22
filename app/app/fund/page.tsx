import { requireUser } from '@/lib/auth';
import { deleteFundEntry, editFundEntry } from '@/lib/actions';
import { fundLedger, fundLine } from '@/lib/fund';
import { rm, today } from '@/lib/periods';
import FundAddForm from '@/components/FundAddForm';

export const metadata = { title: 'Household fund' };

const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export default async function Page({ searchParams }: { searchParams: Promise<{ bad?: string }> }) {
  const user = await requireUser();
  const bad = Number((await searchParams).bad);
  const { rows, balanceCents, sumsCents } = await fundLedger(user.id);
  const flagged = rows.filter((r) => r.problems.length);
  return (<>
    <h1>Household fund</h1>
    {bad > 0 && <p className="alert" role="alert">That correction could not be read, so nothing changed. Write it as one line, for example: Balance as at 22 Dec 2026 = RM1522 - RM40 breakfast = RM1482</p>}
    {!rows.length ? (
      <section className="panel"><p className="muted">Nothing yet. Share a &quot;Balance as at&quot; message to your Duitrail shortcut, or paste one under Connect phone &gt; Try a message.
        Repeated lines are only counted once, so you can share the whole message every time.</p></section>
    ) : (<>
      <section className="panel">
        <p className="muted">Balance in the latest update</p>
        <p className="total-big num">{rm(balanceCents ?? 0)}</p>
        {sumsCents !== balanceCents
          ? <p className="alert">Adding up every line gives <strong>{rm(sumsCents ?? 0)}</strong>, a difference of {rm(Math.abs((sumsCents ?? 0) - (balanceCents ?? 0)))}.</p>
          : <p className="ok">Every line adds up.</p>}
      </section>
      {flagged.length > 0 && <section className="panel" style={{ marginTop: 18 }}>
        <h2>To check</h2>
        <ul>{flagged.map((r) => <li key={r.id}><strong>{day(r.date)}:</strong> {r.problems.join(' ')}</li>)}</ul>
      </section>}
      <section className="panel" style={{ marginTop: 18 }}>
        <h2>Entries</h2>
        <p className="muted">Tap an entry to correct its date, amounts, labels or balance. Your corrections and removals stay as they are when a later message repeats that line.</p>
        {[...rows].reverse().map((r) => {
          const change = r.items.reduce((a, i) => a + i.c, 0);
          return (
            <details className="item" key={`${r.id}-${r.line}`} open={bad === r.id}>
              <summary>
                <strong>{r.items.map((i) => i.l || '(no label)').join(', ')}</strong>
                <span className={`amt${change > 0 ? ' pos' : ''}`}>{change < 0 ? '−' : '+'}{rm(Math.abs(change))}</span>
                <span className="sub">{day(r.date)} · balance {rm(r.balanceCents)}
                  {r.sumsCents !== r.balanceCents && <span>(sums: {rm(r.sumsCents)})</span>}
                  {r.edited && <span className="chip">Edited</span>}
                  {r.problems.length > 0 && <span className="error">Check</span>}</span>
              </summary>
              <div className="edit">
                <form action={editFundEntry} id={`e${r.id}`}>
                  <input type="hidden" name="id" value={r.id} />
                  <label>Correct the line<textarea name="line" rows={3} required defaultValue={fundLine(r)} /></label>
                </form>
                <form action={deleteFundEntry} id={`d${r.id}`}><input type="hidden" name="id" value={r.id} /></form>
                <div className="acts"><button className="btn" form={`e${r.id}`}>Save</button><button className="btn quiet danger del" form={`d${r.id}`}>Remove entry</button></div>
              </div>
            </details>);
        })}
      </section>
    </>)}
    <section className="panel" style={{ marginTop: 18 }}>
      <h2>Add an entry</h2>
      <p className="muted">It starts from the balance of the entry before its date. If a shared message later has the same step, it is counted as already recorded.</p>
      <FundAddForm today={today()} />
    </section>
  </>);
}
