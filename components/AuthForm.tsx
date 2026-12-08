'use client';
import { useActionState } from 'react';
import { login, signup, type State } from '@/lib/actions';

export default function AuthForm({ mode, needsCode }: { mode: 'login' | 'signup'; needsCode?: boolean }) {
  const [state, action, pending] = useActionState<State, FormData>(mode === 'login' ? login : signup, {});
  return (
    <form action={action} className="stack">
      {mode === 'signup' && <label>Name, as your bank spells it<input name="name" required autoComplete="name" /></label>}
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>Password<input name="password" type="password" required minLength={mode === 'signup' ? 10 : 1} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
      {mode === 'signup' && needsCode && <label>Invite code<input name="code" required /></label>}
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="btn" disabled={pending}>{mode === 'login' ? 'Log in' : 'Create account'}</button>
    </form>
  );
}
