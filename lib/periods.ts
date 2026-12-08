// All period maths happens on Malaysia calendar dates ("YYYY-MM-DD").
import { TIMEZONE, TZ_OFFSET } from './config.ts';

export type Period = 'day' | 'week' | 'month' | 'year';
export const PERIODS: Period[] = ['day', 'week', 'month', 'year'];

export const today = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(now);
const utc = (d: string) => new Date(d + 'T00:00:00Z');
const iso = (d: Date) => d.toISOString().slice(0, 10);
export const instant = (d: string) => `${d}T00:00:00${TZ_OFFSET}`;

export function startOf(p: Period, date: string) {
  const d = utc(date);
  if (p === 'week') d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); // Monday
  if (p === 'month') d.setUTCDate(1);
  if (p === 'year') d.setUTCMonth(0, 1);
  return iso(d);
}
export function shift(p: Period, start: string, n: number) {
  const d = utc(start);
  if (p === 'day') d.setUTCDate(d.getUTCDate() + n);
  if (p === 'week') d.setUTCDate(d.getUTCDate() + 7 * n);
  if (p === 'month') d.setUTCMonth(d.getUTCMonth() + n);
  if (p === 'year') d.setUTCFullYear(d.getUTCFullYear() + n);
  return iso(d);
}
const f = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o }).format(utc(d));
export function label(p: Period, start: string, short = false) {
  if (p === 'day') return f(start, short ? { day: 'numeric', month: 'short' } : { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  if (p === 'week') return short ? f(start, { day: 'numeric', month: 'short' }) : `${f(start, { day: 'numeric', month: 'short' })} to ${f(shift('day', start, 6), { day: 'numeric', month: 'short', year: 'numeric' })}`;
  if (p === 'month') return f(start, short ? { month: 'short' } : { month: 'long', year: 'numeric' });
  return start.slice(0, 4);
}
export const rm = (cents: number) => 'RM' + (cents / 100).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
