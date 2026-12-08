import { requireUser } from '@/lib/auth';
import { dismissMessage } from '@/lib/actions';
import { q } from '@/lib/db';

export const metadata = { title: 'Inbox' };

export default async function Page() {
  const user = await requireUser();
  const rows = await q<{ id: number; source: string; title: string; body: string }>(
    "select id, source, title, body from messages where user_id=$1 and status='unrecognised' order by id desc limit 100", [user.id]);
  return (<>
    <h1>Inbox</h1>
    <section className="panel scroll">
      <p>Messages that did not match a known payment format. Promotions can be dismissed. If one is a real payment, add it by hand in Transactions, and use its wording to teach the app a new format.</p>
      <table><tbody>{rows.map((m) => <tr key={m.id}><td>{m.source}</td><td><strong>{m.title}</strong><div>{m.body}</div></td><td><form action={dismissMessage}><input type="hidden" name="id" value={m.id} /><button className="btn quiet">Dismiss</button></form></td></tr>)}</tbody></table>
      {rows.length === 0 && <p className="ok">Nothing waiting.</p>}
    </section>
  </>);
}
