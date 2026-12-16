'use client';
import { useActionState } from 'react';
import { addTransaction, type State } from '@/lib/actions';
import { paySlug } from '@/lib/config';

export default function AddForm({ categories, today, methods }: { categories: { id: number; name: string }[]; today: string; methods: string[] }) {
  const [state, action, pending] = useActionState<State, FormData>(addTransaction, {});
  return (
    <form action={action}>
      <div className="fields">
        <label className="wide">What for<input name="merchant" required /></label>
        <label>Amount (RM)<input name="amount" inputMode="decimal" required /></label>
        <label>Date<input type="date" name="date" defaultValue={today} required /></label>
        <label>Paid with<select name="source">{methods.map((m) => <option key={m} value={paySlug(m)}>{m}</option>)}</select></label>
        <label>Category<select name="category"><option value="">Sort for me</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      </div>
      <button className="btn block" disabled={pending}>{pending ? 'Adding…' : 'Add payment'}</button>
      <span className={state.error ? 'error' : 'ok'} role="status">{state.error ?? state.ok}</span>
    </form>
  );
}
