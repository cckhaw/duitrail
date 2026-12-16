import { requireUser } from '@/lib/auth';
import { deletePattern, savePattern, savePayMethods } from '@/lib/actions';
import { payMethods } from '@/lib/config';
import { q } from '@/lib/db';

export const metadata = { title: 'Settings' };

const TYPES: [string, string][] = [['spend', 'Spending'], ['transfer', 'Own transfer'], ['income', 'Money in'], ['refund', 'Refund'], ['points', 'Points earned'], ['pointsout', 'Points used']];

export default async function Page() {
  const user = await requireUser();
  const patterns = await q<{ id: number; template: string; kind: string; label: string }>('select id, template, kind, label from patterns where user_id=$1 order by id desc', [user.id]);
  return (<>
    <h1>Settings</h1>
    <section className="panel"><h2>Learned messages</h2>
      <p className="muted">Messages you converted in the Inbox with learning on. Each one is matched against new messages, newest first. Change what it does, or remove it and the next similar message goes back to the Inbox.</p>
      {patterns.length === 0 ? <p>Nothing learned yet. Convert a message in the <a href="/app/inbox">Inbox</a> with “Learn this wording” on.</p> : patterns.map((p) => (
        <form key={`${p.id}-${p.kind}-${p.label}`} action={savePattern} className="msg" style={{ marginBottom: 12 }}>
          <input type="hidden" name="id" value={p.id} />
          <blockquote>{p.template}</blockquote>
          <div className="fields one">
            <label>Treat as<select name="kind" defaultValue={p.kind}>{TYPES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label>Programme (points only)<input name="label" defaultValue={p.label} maxLength={60} /></label>
          </div>
          <div className="acts" style={{ display: 'flex', gap: 10 }}>
            <button className="btn">Save</button>
            <button className="btn quiet danger" formAction={deletePattern} style={{ marginLeft: 'auto' }}>Remove</button>
          </div>
        </form>))}
    </section>
    <section className="panel"><h2>Paid with choices</h2>
      <p className="muted">The list shown when you add a transaction by hand. One per line. Clear it to go back to the standard list. Past transactions keep their old label.</p>
      <form action={savePayMethods} className="stack"><textarea name="methods" rows={6} defaultValue={payMethods(user.pay_methods).join('\n')} aria-label="Paid with choices" /><div><button className="btn">Save choices</button></div></form>
    </section>
  </>);
}
