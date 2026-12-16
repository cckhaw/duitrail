'use client';
import { useActionState } from 'react';
import { addPoints, type State } from '@/lib/actions';

export default function AddPointsForm({ programmes, today }: { programmes: string[]; today: string }) {
  const [state, action, pending] = useActionState<State, FormData>(addPoints, {});
  return (
    <form action={action}>
      <div className="fields">
        <label className="wide">Programme<input name="source" list="programmes" placeholder="For example Shopee Coins" required maxLength={60} /></label>
        <datalist id="programmes">{programmes.map((p) => <option key={p} value={p} />)}</datalist>
        <label>Points<input name="points" inputMode="numeric" required /></label>
        <label>Date<input type="date" name="date" defaultValue={today} required /></label>
        <div className="field wide"><span className="lbl">Points were</span>
          <div className="mode small" role="radiogroup" aria-label="Points were">
            <input type="radio" name="dir" value="in" id="dir-in" defaultChecked /><label htmlFor="dir-in">Earned</label>
            <input type="radio" name="dir" value="out" id="dir-out" /><label htmlFor="dir-out">Used</label>
          </div>
        </div>
      </div>
      <button className="btn block" disabled={pending}>{pending ? 'Adding…' : 'Add points'}</button>
      <span className={state.error ? 'error' : 'ok'} role="status">{state.error ?? state.ok}</span>
    </form>
  );
}
