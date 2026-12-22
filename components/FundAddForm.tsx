'use client';
import { useActionState } from 'react';
import { addFund, type State } from '@/lib/actions';

export default function FundAddForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState<State, FormData>(addFund, {});
  return (
    <form action={action}>
      <div className="fields">
        <label className="wide">What for<input name="label" maxLength={80} placeholder="For example petrol or rental" /></label>
        <label>Money<select name="kind" defaultValue="out"><option value="out">Out of the fund</option><option value="in">Into the fund</option></select></label>
        <label>Amount (RM)<input name="amount" inputMode="decimal" required /></label>
        <label className="wide">Date<input type="date" name="date" defaultValue={today} required /></label>
      </div>
      <button className="btn block" disabled={pending} style={{ marginTop: 14 }}>{pending ? 'Adding…' : 'Add entry'}</button>
      <span className={state.error ? 'error' : 'ok'} role="status">{state.error ?? state.ok}</span>
    </form>
  );
}
