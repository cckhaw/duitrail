'use client';
import { useActionState } from 'react';
import { addTransaction, type State } from '@/lib/actions';

export default function AddForm({ categories, today }: { categories: { id: number; name: string }[]; today: string }) {
  const [state, action, pending] = useActionState<State, FormData>(addTransaction, {});
  return (
    <form action={action} className="row">
      <label>Date<input type="date" name="date" defaultValue={today} required /></label>
      <label>What for<input name="merchant" required /></label>
      <label>Amount (RM)<input name="amount" inputMode="decimal" required /></label>
      <label>Paid with<select name="source"><option value="cash">Cash</option><option value="maybank">Maybank</option><option value="publicbank">Public Bank</option><option value="boost">Boost</option><option value="shopeepay">ShopeePay</option><option value="grabpay">GrabPay</option><option value="card">Card</option></select></label>
      <label>Category<select name="category"><option value="">Sort for me</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <button className="btn" disabled={pending}>Add</button>
      <span className={state.error ? 'error' : 'ok'} role="status">{state.error ?? state.ok}</span>
    </form>
  );
}
