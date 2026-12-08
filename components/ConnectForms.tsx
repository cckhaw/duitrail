'use client';
import { useActionState } from 'react';
import Copy from './Copy';
import { newKey, testMessage, type State } from '@/lib/actions';

export function KeyForm() {
  const [state, action, pending] = useActionState<State, FormData>(newKey, {});
  return (<>
    <form action={action} className="row"><label>Name this phone<input name="label" placeholder="My iPhone" /></label><button className="btn" disabled={pending}>Create key</button></form>
    {state.key && <div className="alert" style={{ marginTop: 14 }}>
      <p style={{ margin: '0 0 8px' }}>Your key is shown only once. Tap Copy, then paste it when the shortcut asks for it.</p>
      <pre>{state.key}</pre>
      <div className="actions" style={{ margin: 0 }}><Copy text={state.key} label="Copy key" /><Copy text={`Bearer ${state.key}`} label="Copy as header value" /></div>
    </div>}
  </>);
}
export function TestForm() {
  const [state, action, pending] = useActionState<State, FormData>(testMessage, {});
  return (
    <form action={action} className="stack">
      <div className="row"><label>Came from<select name="source"><option value="tng">Touch &apos;n Go notification</option><option value="uob">UOB text message</option></select></label><label>Notification title (optional)<input name="title" /></label></div>
      <label>Message<textarea name="body" rows={3} required /></label>
      <div><button className="btn" disabled={pending}>Record this message</button> <span className={state.error ? 'error' : 'ok'} role="status">{state.error ?? state.ok}</span></div>
    </form>
  );
}
