'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { endSession, requireUser, startSession } from './auth.ts';
import { addManual, addPointsManual,checkLogin, convertMessage, convertPoints, createApiKey, createUser, ingest, removePattern, removePoints, removeTransaction, throttled, updatePattern, updateTransaction } from './core.ts';
import { toCents, type Kind } from './parsers.ts';
import { TZ_OFFSET } from './config.ts';
import { q } from './db.ts';
import { addFundEntry, removeFundEntry, updateFundEntry } from './fund.ts';

export type State = { error?: string; ok?: string; key?: string };
const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const KINDS: Kind[] = ['spend', 'transfer', 'income', 'refund'];
const kindOf = (v: string): Kind => (KINDS.includes(v as Kind) ? (v as Kind) : 'spend');
const money = (v: string) => { const c = toCents(v); return Number.isFinite(c) && c > 0 && c < 100_000_000 ? c : null; };
const refresh = () => revalidatePath('/app', 'layout');
const clientIp = async () => ((await headers()).get('x-forwarded-for') ?? '').split(',')[0].trim();

export async function signup(_: State, f: FormData): Promise<State> {
  const [name, email, password] = [s(f, 'name'), s(f, 'email'), String(f.get('password') ?? '')];
  const code = process.env.SIGNUP_CODE;
  if (!code && process.env.VERCEL) return { error: 'Sign-up is closed until the owner sets an invite code.' };
  if (code && s(f, 'code') !== code) {
    if (await throttled('signup-code', await clientIp(), 10)) return { error: 'Too many tries. Wait 15 minutes, then try again.' };
    return { error: 'That invite code is not right.' };
  }
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return { error: 'Enter your name and a valid email.' };
  if (password.length < 10) return { error: 'Use a password of at least 10 characters.' };
  const id = await createUser(name, email, password);
  if (!id) return { error: 'That email already has an account. Log in instead.' };
  await startSession(id);
  redirect('/app/connect');
}
export async function login(_: State, f: FormData): Promise<State> {
  const r = await checkLogin(s(f, 'email'), String(f.get('password') ?? ''), await clientIp());
  if (r === 'locked') return { error: 'Too many tries. Wait 15 minutes, then try again.' };
  if (!r) return { error: 'Email or password is not right.' };
  await startSession(r);
  redirect('/app');
}
export async function logout() { await endSession(); redirect('/'); }

export async function newKey(_: State, f: FormData): Promise<State> {
  const u = await requireUser();
  const key = await createApiKey(u.id, s(f, 'label'));
  refresh();
  return { key };
}
export async function revokeKey(f: FormData) {
  const u = await requireUser();
  await q('update api_keys set revoked_at=now() where id=$1 and user_id=$2', [Number(s(f, 'id')), u.id]);
  refresh();
}
export async function testMessage(_: State, f: FormData): Promise<State> {
  const u = await requireUser();
  const body = s(f, 'body');
  if (!body) return { error: 'Paste a message first.' };
  const r = await ingest(u.id, { source: s(f, 'source'), title: s(f, 'title'), body });
  refresh();
  return { ok: r.message };
}
export async function saveOwnNames(f: FormData) {
  const u = await requireUser();
  await q('update users set own_names=$1 where id=$2', [s(f, 'own_names').slice(0, 500), u.id]);
  refresh();
}

export async function addTransaction(_: State, f: FormData): Promise<State> {
  const u = await requireUser();
  const cents = money(s(f, 'amount'));
  const date = s(f, 'date');
  if (!cents || !s(f, 'merchant') || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: 'Enter a date, what it was for, and an amount.' };
  await addManual(u.id, { amountCents: cents, merchant: s(f, 'merchant'), source: s(f, 'source') || 'cash',
    categoryId: Number(s(f, 'category')) || null, occurredAt: new Date(`${date}T12:00:00${TZ_OFFSET}`) });
  refresh();
  return { ok: 'Added.' };
}
export async function addPoints(_: State, f: FormData): Promise<State> {
  const u = await requireUser();
  const date = s(f, 'date');
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(date) && await addPointsManual(u.id, { source: s(f, 'source'), points: Number(s(f, 'points').replace(/,/g, '')), used: s(f, 'dir') === 'out',
    occurredAt: new Date(`${date}T12:00:00${TZ_OFFSET}`) });
  if (!ok) return { error: 'Enter a date, the programme, and a whole number of points.' };
  refresh();
  return { ok: 'Added.' };
}
export async function editTransaction(f: FormData) {
  const u = await requireUser();
  await updateTransaction(u.id, Number(s(f, 'id')), { categoryId: Number(s(f, 'category')) || null, kind: kindOf(s(f, 'kind')), remember: f.get('remember') === 'on', had: f.get('had') === '1' });
  refresh();
}
export async function deleteTransaction(f: FormData) {
  const u = await requireUser();
  await removeTransaction(u.id, Number(s(f, 'id')));
  refresh();
}

export async function addCategory(f: FormData) {
  const u = await requireUser();
  if (s(f, 'name')) await q('insert into categories (user_id, name) values ($1,$2) on conflict do nothing', [u.id, s(f, 'name').slice(0, 40)]);
  refresh();
}
export async function saveCategory(f: FormData) {
  const u = await requireUser();
  const id = Number(s(f, 'id'));
  if (f.get('intent') === 'delete') await q('delete from categories where id=$1 and user_id=$2', [id, u.id]);
  else await q('update categories set budget_cents=$1 where id=$2 and user_id=$3', [money(s(f, 'budget')), id, u.id]);
  refresh();
}
export async function addRule(f: FormData) {
  const u = await requireUser();
  const keyword = s(f, 'keyword').toLowerCase().slice(0, 120);
  const cat = Number(s(f, 'category'));
  const own = await q('select 1 from categories where id=$1 and user_id=$2', [cat, u.id]);
  if (keyword.length < 2 || !own.length) return;
  await q('insert into rules (user_id, keyword, category_id) values ($1,$2,$3) on conflict (user_id, keyword) do update set category_id=excluded.category_id', [u.id, keyword, cat]);
  await q('update transactions set category_id=$1 where user_id=$2 and category_id is null and kind in (\'spend\',\'refund\') and strpos(lower(merchant), $3) > 0', [cat, u.id, keyword]);
  refresh();
}
export async function deleteRule(f: FormData) {
  const u = await requireUser();
  await q('delete from rules where id=$1 and user_id=$2', [Number(s(f, 'id')), u.id]);
  refresh();
}
export async function dismissMessage(f: FormData) {
  const u = await requireUser();
  await q("update messages set status='dismissed' where id=$1 and user_id=$2", [Number(s(f, 'id')), u.id]);
  refresh();
}
const inboxResult = (r: { error?: string; ok?: string; more?: number }): never =>
  redirect(`/app/inbox?${r.error ? `err=${r.error}` : `done=${r.ok}${r.more ? `&n=${Math.min(r.more, 99)}` : ''}`}`);

export async function convertInboxPoints(f: FormData) {
  const u = await requireUser();
  const r = await convertPoints(u.id, Number(s(f, 'id')), { points: s(f, 'points'), source: s(f, 'source'), used: s(f, 'direction') === 'used', learn: f.get('learn') === 'on' });
  refresh();
  inboxResult(r);
}
export async function deletePoints(f: FormData) {
  const u = await requireUser();
  await removePoints(u.id, Number(s(f, 'id')));
  refresh();
}

export async function convertInbox(f: FormData) {
  const u = await requireUser();
  const r = await convertMessage(u.id, Number(s(f, 'id')), { amount: s(f, 'amount'), merchant: s(f, 'merchant'), kind: kindOf(s(f, 'kind')),
    categoryId: Number(s(f, 'category')) || null, learn: f.get('learn') === 'on' });
  refresh();
  inboxResult(r);
}
export async function savePattern(f: FormData) {
  const u = await requireUser();
  await updatePattern(u.id, Number(s(f, 'id')), { kind: s(f, 'kind'), label: s(f, 'label') });
  refresh();
}
export async function deletePattern(f: FormData) {
  const u = await requireUser();
  await removePattern(u.id, Number(s(f, 'id')));
  refresh();
}
export async function savePayMethods(f: FormData) {
  const u = await requireUser();
  const seen = new Set<string>();
  const list = s(f, 'methods').split('\n').map((x) => x.trim().slice(0, 30)).filter((x) => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase())).slice(0, 20);
  await q('update users set pay_methods=$1 where id=$2', [list.join('\n'), u.id]);
  refresh();
}

export async function deleteFundEntry(f: FormData) {
  const u = await requireUser();
  await removeFundEntry(u.id, Number(s(f, 'id')));
  refresh();
}
export async function editFundEntry(f: FormData) {
  const u = await requireUser();
  const ok = await updateFundEntry(u.id, Number(s(f, 'id')), s(f, 'line'));
  refresh();
  redirect(ok ? '/app/fund' : `/app/fund?bad=${Number(s(f, 'id'))}`);
}
export async function addFund(_: State, f: FormData): Promise<State> {
  const u = await requireUser();
  const cents = money(s(f, 'amount').replace(/^(RM|MYR)\s*/i, ''));
  if (!cents) return { error: 'Enter an amount, for example 40 or 12.50.' };
  const r = await addFundEntry(u.id, { date: s(f, 'date'), cents: s(f, 'kind') === 'in' ? cents : -cents, label: s(f, 'label') });
  if (r === 'invalid') return { error: 'Pick a date and enter an amount.' };
  refresh();
  return r === 'added' ? { ok: 'Added.' } : { error: 'That entry is already recorded.' };
}
