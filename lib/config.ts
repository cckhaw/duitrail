// Rename the product here. Everything else reads from this.
export const APP_NAME = 'Duitrail';
export const TIMEZONE = 'Asia/Kuala_Lumpur';
export const TZ_OFFSET = '+08:00';

export const DEFAULT_PAY = ['Cash', 'Maybank', 'Public Bank', 'Boost', 'ShopeePay', 'GrabPay', 'Card'];
/** The "Paid with" list: one name per line in settings, or the defaults when empty. */
export const payMethods = (raw: string) => { const l = raw.split('\n').map((x) => x.trim()).filter(Boolean); return l.length ? l : DEFAULT_PAY; };
/** Stored value: lower case, no spaces, so "Public Bank" matches older "publicbank" entries. */
export const paySlug = (m: string) => m.toLowerCase().replace(/\s+/g, '');
const AUTO: Record<string, string> = { tng: "Touch 'n Go", uob: 'UOB' };
export const payLabel = (list: string[], source: string) => AUTO[source] ?? list.find((m) => paySlug(m) === source) ?? source;
