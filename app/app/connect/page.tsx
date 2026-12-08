import { headers } from 'next/headers';
import { KeyForm, TestForm } from '@/components/ConnectForms';
import { requireUser } from '@/lib/auth';
import { revokeKey, saveOwnNames } from '@/lib/actions';
import { q } from '@/lib/db';
import { TIMEZONE } from '@/lib/config';

export const metadata = { title: 'Connect phone' };

export default async function Page() {
  const user = await requireUser();
  const h = await headers();
  const url = `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}/api/v1/ingest`;
  const keys = await q(
    `select id, label, prefix, to_char(last_used_at at time zone '${TIMEZONE}', 'DD Mon, HH12:MI AM') used from api_keys where user_id=$1 and revoked_at is null order by id`, [user.id]);

  const send = (<>
    <li>Add <b>Get Contents of URL</b>. URL: <code>{url}</code></li>
    <li>Open its options. Method <b>POST</b>. Header <code>Authorization</code> with value <code>Bearer your-key</code>.</li>
  </>);

  return (<>
    <h1>Connect your iPhone</h1>
    <section className="panel"><h2>Your key</h2><KeyForm />
      <table style={{ marginTop: 14 }}><tbody>{keys.map((k: any) => <tr key={k.id}><td>{k.label} <code>{k.prefix}…</code></td><td className="muted">{k.used ? `Last used ${k.used}` : 'Not used yet'}</td><td><form action={revokeKey}><input type="hidden" name="id" value={k.id} /><button className="btn quiet danger">Revoke</button></form></td></tr>)}</tbody></table>
    </section>
    <div className="two">
      <section className="panel"><h2>Touch &apos;n Go eWallet</h2>
        <ol>
          <li>In Shortcuts, create an automation: <b>When I receive a notification from</b> TNG eWallet. Set it to run immediately.</li>
          {send}
          <li>Request body <b>JSON</b> with three text fields: <code>source</code> = <code>tng</code>, <code>title</code> = the notification Title, <code>body</code> = the notification Body.</li>
        </ol>
        <p className="muted">No filters and no pattern matching on the phone. Promotions are set aside by the server.</p>
      </section>
      <section className="panel"><h2>UOB text messages</h2>
        <ol>
          <li>Create an automation: <b>Message</b>. Leave sender empty, set <b>Message Contains</b> to <code>was made fr yr</code>. Set it to run immediately.</li>
          {send}
          <li>Request body <b>JSON</b>: <code>source</code> = <code>uob</code>, <code>body</code> = Shortcut Input (the message).</li>
        </ol>
        <p className="muted">That phrase keeps one-time codes and personal texts on your phone.</p>
      </section>
    </div>
    <section className="panel"><h2>Your own accounts</h2>
      <p>Payments to these names count as transfers, not spending. One name per line, as your bank prints it.</p>
      <form action={saveOwnNames} className="stack"><textarea name="own_names" rows={3} defaultValue={user.own_names} aria-label="Your names" /><div><button className="btn">Save names</button></div></form>
    </section>
    <section className="panel"><h2>Try a message</h2><p>Paste a real alert to check how it is read.</p><TestForm /></section>
  </>);
}
