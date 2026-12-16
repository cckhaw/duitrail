import { requireUser } from '@/lib/auth';
import { convertInbox, convertInboxPoints, dismissMessage } from '@/lib/actions';
import { q } from '@/lib/db';
import Submit from '@/components/Submit';
import { TIMEZONE } from '@/lib/config';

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
  const rows = await q<{ id: number; source: string; title: string; body: string; at: string }>(
    `select id, source, title, body, to_char(received_at at time zone '${TIMEZONE}', 'DD Mon, HH12:MI AM') at from messages where user_id=$1 and status='unrecognised' order by id desc limit 100`, [user.id]);
  const programmes = await q<{ source: string }>('select distinct source from points where user_id=$1 order by source', [user.id]);
  const cats = await q<{ id: number; name: string }>('select id, name from categories where user_id=$1 order by name', [user.id]);
  const learn = (
    <label className="switch">
      <span>Learn this wording<small>Similar messages are then recorded for you.</small></span>
      <input type="checkbox" role="switch" name="learn" defaultChecked />
    </label>);
  return (<>
    <div className="head"><h1>Inbox</h1>{rows.length > 0 && <span className="muted">{rows.length} to review</span>}</div>
    {done && DONE[done] && <p className="banner" role="status">{DONE[done]}{more > 0 && ` ${more} similar message${more > 1 ? 's' : ''} in your inbox ${more > 1 ? 'were' : 'was'} added too.`}</p>}
    {err && ERR[err] && <p className="banner bad" role="alert">{ERR[err]}</p>}
    <p className="muted lead-in">Messages Duitrail could not read. Tell it what each one is once, and it learns the wording for next time.</p>
    {rows.map((m) => {
      const pts = Boolean(guessPoints(m.body)) && !guessAmount(m.body);
      return (
        <article className="msg" key={m.id}>
          <header><span className="chip">{m.source}</span><span className="muted">{m.at}</span></header>
          {m.title && <strong>{m.title}</strong>}
          <blockquote>{m.body}</blockquote>

          <div className="mode" role="radiogroup" aria-label="What is this message?">
            <input type="radio" name={`mode${m.id}`} id={`pay${m.id}`} className="m-pay" defaultChecked={!pts} />
            <label htmlFor={`pay${m.id}`}>Payment</label>
            <input type="radio" name={`mode${m.id}`} id={`pts${m.id}`} className="m-pts" defaultChecked={pts} />
            <label htmlFor={`pts${m.id}`}>Reward points</label>
          </div>

          <form action={convertInbox} className="pane pane-pay">
            <input type="hidden" name="id" value={m.id} />
            <div className="fields">
              <label>Amount (RM)<input name="amount" inputMode="decimal" defaultValue={guessAmount(m.body)} required /></label>
              <label>Type<select name="kind"><option value="spend">Spending</option><option value="income">Money in</option><option value="transfer">Own transfer</option><option value="refund">Refund</option></select></label>
              <label className="wide">Paid to<input name="merchant" required placeholder="Copy the name as written above" /></label>
              <label className="wide">Category<select name="category"><option value="">Sort for me</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            </div>
            {learn}
            <Submit className="btn block">Add transaction</Submit>
          </form>

          <form action={convertInboxPoints} className="pane pane-pts">
            <input type="hidden" name="id" value={m.id} />
            <div className="fields">
              <label>Points<input name="points" inputMode="numeric" defaultValue={guessPoints(m.body)} required /></label>
              <div className="field">
                <span className="lbl">Points were</span>
                <div className="mode small" role="radiogroup" aria-label="Points were">
                  <input type="radio" name="direction" value="earned" id={`e${m.id}`} defaultChecked /><label htmlFor={`e${m.id}`}>Earned</label>
                  <input type="radio" name="direction" value="used" id={`u${m.id}`} /><label htmlFor={`u${m.id}`}>Used</label>
                </div>
              </div>
              <label className="wide">Rewards programme<input name="source" list="programmes" required placeholder="For example Touch 'n Go" /></label>
            </div>
            {learn}
            <Submit className="btn block">Add points</Submit>
          </form>

          <form action={dismissMessage} className="dismiss"><input type="hidden" name="id" value={m.id} /><button className="btn quiet">Not a payment? Dismiss</button></form>
        </article>);
    })}
    <datalist id="programmes">{programmes.map((x) => <option key={x.source} value={x.source} />)}</datalist>
    {rows.length === 0 && <section className="panel empty"><b>All clear</b><p className="muted">Nothing is waiting for you.</p></section>}
  </>);
}
