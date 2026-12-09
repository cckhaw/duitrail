import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { q } from './db.ts';
import { sha } from './core.ts';

const COOKIE = 'session';
const DAYS = 30;

export async function startSession(userId: number) {
  const token = randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + DAYS * 864e5);
  await q('insert into sessions (token_hash, user_id, expires_at) values ($1,$2,$3)', [sha(token), userId, expires.toISOString()]);
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production' && !process.env.INSECURE_COOKIE, sameSite: 'lax', expires, path: '/' });
}
export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await q('delete from sessions where token_hash=$1', [sha(token)]);
  jar.delete(COOKIE);
}
export async function currentUser() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [u] = await q<{ id: number; name: string; email: string; own_names: string; pay_methods: string }>(
    'select u.id, u.name, u.email, u.own_names, u.pay_methods from sessions s join users u on u.id=s.user_id where s.token_hash=$1 and s.expires_at > now()', [sha(token)]);
  return u ?? null;
}
export async function requireUser() {
  return (await currentUser()) ?? redirect('/login');
}
