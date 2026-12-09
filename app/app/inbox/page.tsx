import { requireUser } from '@/lib/auth';
import { convertInbox, dismissMessage } from '@/lib/actions';
import { q } from '@/lib/db';

export const metadata = { title: 'Inbox' };

const guessAmount = (body: string) => body.match(/(?:RM|MYR)\s?([\d,]+(?:\.\d{1,2})?)/i)?.[1] ?? '';

export default async function Page({ searchParams }: { searchParams: Promise<{ done?: string; err?: string }> }) {
  const user = await requireUser();
  const { done, err } = await searchParams;
  const rows = await q<{ id: number; source: string; title: string; body: string }>(
    "select id, source, title, body from messages where user_id=$1 and status='unrecognised' order by id desc limit 100", [user.id]);
  const cats = await q<{ id: number; name: string }>('select id, name from categories where user_id=$1 order by name', [user.id]);
  return (<>
    <h1>Inbox</h1>
    {done && <p className="ok" role="status">{done}</p>}
    {err && <p className="error" role="alert">{err}</p>}
    <section className="panel">
      <p>Messages that did not match a known payment format. If one is a real payment, fill in the amount and who it was paid to, and tick <b>Learn this format</b>. Similar messages are then recorded for you. Promotions can be dismissed.</p>
      {rows.map((m) => (
        <div className="inbox-item" key={m.id}>
          <div className="muted">{m.source}</div>
          {m.title && <strong>{m.title}</strong>}
          <div>{m.body}</div>
          <form action={convertInbox} className="row">
            <input type="hidden" name="id" value={m.id} />
            <label>Amount (RM)<input name="amount" inputMode="decimal" defaultValue={guessAmount(m.body)} required /></label>
            <label>Paid to, as written above<input name="merchant" required /></label>
            <label>Category<select name="category"><option value="">Sort for me</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label>Type<select name="kind"><option value="spend">Spending</option><option value="income">Income</option><option value="transfer">Transfer</option><option value="refund">Refund</option></select></label>
            <label className="check"><input type="checkbox" name="learn" defaultChecked /> Learn this format</label>
            <button className="btn">Add transaction</button>
          </form>
          <form action={dismissMessage}><input type="hidden" name="id" value={m.id} /><button className="btn quiet">Dismiss</button></form>
        </div>))}
      {rows.length === 0 && <p className="ok">Nothing waiting.</p>}
    </section>
  </>);
}
