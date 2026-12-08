import { headers } from 'next/headers';
import { KeyForm, TestForm } from '@/components/ConnectForms';
import Copy from '@/components/Copy';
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
    <li>Add <b>Get Contents of URL</b>. URL: <code>{url}</code> <Copy text={url} label="Copy URL" /></li>
    <li>Open its options. Method <b>POST</b>. Header <code>Authorization</code> with value <code>Bearer your-key</code>.</li>
  </>);

  const icloud = (v?: string) => (v?.startsWith('https://www.icloud.com/shortcuts/') ? v : '');
  const tngLink = icloud(process.env.SHORTCUT_URL_TNG);
  const uobLink = icloud(process.env.SHORTCUT_URL_UOB);
  const allLink = icloud(process.env.SHORTCUT_URL);
  // One shortcut per payment channel when both are published, else the single shared one.
  const links: { name: string; href: string; run: string }[] = tngLink && uobLink
    ? [{ name: "Touch 'n Go", href: tngLink, run: "Duitrail Touch 'n Go" }, { name: 'UOB', href: uobLink, run: 'Duitrail UOB' }]
    : allLink ? [{ name: 'Duitrail', href: allLink, run: 'Duitrail' }] : [];
  const shortcut = links.length > 0;

  return (<>
    <h1>Connect your iPhone</h1>
    <section className="panel"><h2>Quick setup</h2>
      <ol>
        <li><b>Create a key</b> below and tap Copy.</li>
        <li><b>Add the shortcut{links.length > 1 ? 's' : ''}.</b> {shortcut
          ? <>Open this page on your iPhone, tap {links.length > 1 ? 'each button' : 'the button'}, and paste your key when it asks. <div className="actions" style={{ marginTop: 10 }}>{links.map((l) => <a key={l.name} className="btn" href={l.href}>{links.length > 1 ? `Add ${l.name}` : 'Add to Shortcuts'}</a>)}</div></>
          : <>The one-tap shortcut is coming soon. For now, use the manual steps further down.</>}</li>
        {shortcut && <li><b>Create the automations.</b> {links.length > 1
          ? <>Touch &apos;n Go: <b>When I receive a notification from</b> TNG eWallet, then <b>Run Shortcut</b> {links[0].run}. UOB: <b>Message</b> contains <code>was made fr yr</code>, then <b>Run Shortcut</b> {links[1].run}. Set both to run immediately.</>
          : <>One for Touch &apos;n Go notifications and one for UOB texts. Each only needs <b>Run Shortcut</b> set to {links[0].run}, with the notification or message as input.</>}</li>}
      </ol>
      {shortcut && <p className="muted" style={{ marginBottom: 0 }}>Apple does not let a link create automations, so the last step is always done in the Shortcuts app.</p>}
    </section>
    <section className="panel"><h2>Your key</h2><KeyForm />
      <table style={{ marginTop: 14 }}><tbody>{keys.map((k: any) => <tr key={k.id}><td>{k.label} <code>{k.prefix}…</code></td><td className="muted">{k.used ? `Last used ${k.used}` : 'Not used yet'}</td><td><form action={revokeKey}><input type="hidden" name="id" value={k.id} /><button className="btn quiet danger">Revoke</button></form></td></tr>)}</tbody></table>
    </section>
    <div className="two">
      <section className="panel"><h2>Manual setup: Touch &apos;n Go eWallet</h2>
        <ol>
          <li>In Shortcuts, create an automation: <b>When I receive a notification from</b> TNG eWallet. Set it to run immediately.</li>
          {send}
          <li>Request body <b>JSON</b> with three text fields: <code>source</code> = <code>tng</code>, <code>title</code> = the notification Title, <code>body</code> = the notification Body.</li>
        </ol>
        <p className="muted">No filters and no pattern matching on the phone. Promotions are set aside by the server.</p>
      </section>
      <section className="panel"><h2>Manual setup: UOB text messages</h2>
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
