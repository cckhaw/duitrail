import { requireUser } from '@/lib/auth';
import { convertInbox, convertInboxPoints, dismissMessage } from '@/lib/actions';
import { q } from '@/lib/db';
import Submit from '@/components/Submit';

export const metadata = { title: 'Inbox' };

// The page words the banner, so a link cannot put its own text on the screen.
const DONE: Record<string, string> = {
  added: 'Added.',
  learned: 'Added. Learned this format. New messages like it will be recorded automatically.',
  ptsadded: 'Reward points added.',
  ptslearned: 'Reward points added. Learned this format. New messages like it will be recorded automatically.',
  ptsnolearn: 'Reward points added, but not learned. The number of points must appear in the message exactly as typed, with some other wording around it.',
  nolearn: 'Added, but not learned. The amount and name must appear in the message exactly as typed, with some other wording around them.',
};
const ERR: Record<string, string> = { ptsinvalid: 'Enter the number of points and the name of the rewards programme.', invalid: 'Enter the amount and who it was paid to.', gone: 'That message is no longer in your inbox.' };

const guessPoints = (body: string) => body.match(/([\d,]+)\s*(?:bonus\s+|reward\s+)?(?:points?|pts)\b/i)?.[1] ?? '';
const guessAmount = (body: string) => body.match(/(?:RM|MYR)\s?([\d,]+(?:\.\d{1,2})?)/i)?.[1] ?? '';

export default async function Page({ searchParams }: { searchParams: Promise<{ done?: string; err?: string; n?: string }> }) {
  const user = await requireUser();
  const { done, err, n } = await searchParams;
  const more = Math.min(Number(n) || 0, 99);
  const rows = await q<{ id: number; source: string; title: string; body: string }>(
    "select id, source, title, body from messages where user_id=$1 and status='unrecognised' order by id desc limit 100", [user.id]);
  const programmes = await q<{ source: string }>('select distinct source from points where user_id=$1 order by source', [user.id]);
  const cats = await q<{ id: number; name: string }>('select id, name from categories where user_id=$1 order by name', [user.id]);
  return (<>
    <h1>Inbox</h1>
    {done && DONE[done] && <p className="ok" role="status">{DONE[done]}{more > 0 && ` ${more} similar message${more > 1 ? 's' : ''} in your inbox ${more > 1 ? 'were' : 'was'} added too.`}</p>}
    {err && ERR[err] && <p className="error" role="alert">{ERR[err]}</p>}
    <section className="panel">
      <p>Messages that did not match a known payment format. If one is a real payment, fill in the amount and who it was paid to, and tick <b>Learn this format</b>. Reward points messages have their own form under <b>It is reward points</b>. Similar messages are then recorded for you. Promotions can be dismissed.</p>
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
            <Submit>Add transaction</Submit>
          </form>
          <details>
            <summary>It is reward points</summary>
            <form action={convertInboxPoints} className="row" style={{ marginTop: 10 }}>
              <input type="hidden" name="id" value={m.id} />
              <label>Points<input name="points" inputMode="numeric" defaultValue={guessPoints(m.body)} required /></label>
              <label>Rewards programme<input name="source" list="programmes" placeholder="For example Touch 'n Go" required /></label>
              <label>Points were<select name="direction"><option value="earned">Earned</option><option value="used">Used</option></select></label>
              <label className="check"><input type="checkbox" name="learn" defaultChecked /> Learn this format</label>
              <Submit>Add points</Submit>
            </form>
          </details>
          <form action={dismissMessage}><input type="hidden" name="id" value={m.id} /><button className="btn quiet">Dismiss</button></form>
        </div>))}
      <datalist id="programmes">{programmes.map((x) => <option key={x.source} value={x.source} />)}</datalist>
      {rows.length === 0 && <p className="ok">Nothing waiting.</p>}
    </section>
  </>);
}
