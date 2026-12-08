'use client';
import { useActionState } from 'react';
import { newKey, testMessage, type State } from '@/lib/actions';

export function KeyForm() {
  const [state, action, pending] = useActionState<State, FormData>(newKey, {});
  return (<>
    <form action={action} className="row"><label>Name this phone<input name="label" placeholder="My iPhone" /></label><button className="btn" disabled={pending}>Create key</button></form>
    {state.key && <div className="alert" style={{ marginTop: 14 }}>Copy this now. It is shown only once. In Shortcuts, the header value is the whole line:<pre>Bearer {state.key}</pre></div>}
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
