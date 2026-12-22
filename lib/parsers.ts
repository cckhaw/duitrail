import { TZ_OFFSET } from './config.ts';

export type Kind = 'spend' | 'transfer' | 'income' | 'refund';
export type Incoming = { source?: string; title?: string; subtitle?: string; body: string };
export type Parsed =
  | { type: 'txn'; source: string; method: string; kind: Kind; amountCents: number; merchant: string; reference?: string; occurredAt?: Date }
  | { type: 'points'; source: string; points: number }
  | { type: 'sensitive'; source: string }
  | { type: 'unrecognised'; source: string };

/** One parser per bank or wallet. To support a new app, add an entry to PARSERS. */
export type Parser = { id: string; label: string; detect: (m: Incoming) => boolean; parse: (m: Incoming) => Parsed | null };

export const toCents = (s: string) => Math.round(parseFloat(s.replace(/,/g, '')) * 100);
const AMOUNT = String.raw`(?:RM|MYR)\s?([\d,]+(?:\.\d{1,2})?)`;
const clean = (s: string) => s.replace(/\s+/g, ' ').replace(/[\s.,;:]+$/, '').trim();

/** Never keep account or card numbers. */
export const maskNumbers = (s: string) =>
  s.replace(/(A\/C|account|card)(\s*(?:no\.?)?\s*)[*xX]*\d[\d*xX -]{2,}\d/gi, '$1$2****');

/** One-time codes must never be stored. */
const isSensitive = (t: string) => /\b(OTP|TAC|one[- ]time (pass|pin)|verification code|secure ?code|do not share)\b/i.test(t);

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function smsDate(d: string, mon: string, y: string, h: string, min: string, ap: string): Date | undefined {
  const month = MONTHS.indexOf(mon.toLowerCase());
  if (month < 0) return undefined;
  const hour = (Number(h) % 12) + (ap.toUpperCase() === 'PM' ? 12 : 0);
  const p = (n: number | string) => String(n).padStart(2, '0');
  const date = new Date(`${y}-${p(month + 1)}-${p(d)}T${p(hour)}:${min}:00${TZ_OFFSET}`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

const uob: Parser = {
  id: 'uob', label: 'UOB',
  detect: (m) => /\bUOB\s*:/i.test(m.body),
  parse: (m) => {
    // "RM0 UOB:" is the free-SMS marker, not an amount. Drop everything up to "UOB:".
    const text = clean(m.body.replace(/^[\s\S]*?\bUOB\s*:\s*/i, ''));
    const amount = text.match(/\bMYR\s?([\d,]+\.\d{2})/i);
    const made = text.match(/^(.*?)(?:\s+for\s+MYR\s?[\d,.]+)?\s+was made\b/i);
    const to = text.match(/\bto\s+(.+?)\s+on\s+(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})\s+(\d{1,2}):(\d{2})\s*([AP]M)/i);
    if (!amount || !made || !to) return null;
    const merchant = clean(to[1].replace(/,\s*[A-Za-z0-9 ]{2,20}?\s+A\/C\s*\S+$/i, ''));
    return {
      type: 'txn', source: 'uob', method: clean(made[1].replace(/\s+Payment$/i, '')), kind: 'spend',
      amountCents: toCents(amount[1]), merchant, occurredAt: smsDate(to[2], to[3], to[4], to[5], to[6], to[7]),
    };
  },
};

/** A shortcut may send title and body as one block of text, which repeats the merchant name. */
export function tidyMerchant(raw: string) {
  const name = clean(raw).replace(/^Payment To:\s*/i, '');
  const w = name.split(' ');
  for (let k = 1; k <= w.length / 2; k++) {
    if (w.length % k === 0 && w.every((x, i) => x.toLowerCase() === w[i % k].toLowerCase())) return w.slice(0, k).join(' ');
  }
  return name;
}

const tng: Parser = {
  id: 'tng', label: "Touch 'n Go eWallet",
  detect: (m) => /^(tng|touch)/i.test(m.source ?? '') || /TNG eWallet/i.test(m.body)
    // plain text from a shortcut may carry no title or source
    || /^You(?: have|'ve|’ve)? (?:successfully )?(?:paid|transferred|received) (?:RM|MYR)/i.test(clean(m.body)),
  parse: (m) => {
    const title = clean(m.title ?? '');
    const body = clean(m.body);
    const points = body.match(/(?:received|earned)\s+([\d,]+)\s+points?\b/i);
    if (points) return { type: 'points', source: 'tng', points: Number(points[1].replace(/,/g, '')) };

    const reference = body.match(/Reference No\.?\s*:?\s*([A-Z0-9]{6,})/i)?.[1];
    const method = /duitnow/i.test(`${title} ${body}`) ? 'DuitNow' : 'eWallet';
    const txn = (kind: Kind, amount: string, merchant: string): Parsed =>
      ({ type: 'txn', source: 'tng', method, kind, amountCents: toCents(amount), merchant: tidyMerchant(merchant), reference });
    let x: RegExpMatchArray | null;

    // "SAMPLE PARKING KUALA LUMPUR: RM18.00 has been deducted from your TNG eWallet."
    if ((x = body.match(new RegExp(String.raw`^(?:(.+?):\s*)?${AMOUNT} has been deducted`, 'i'))))
      return txn('spend', x[2], x[1] || title.replace(/^Payment To:\s*/i, '') || 'Unknown');
    // "You have paid RM0.90 for X." / "to X." / "at X"
    if ((x = body.match(new RegExp(String.raw`^You(?: have|'ve|’ve)? (?:successfully )?(paid|transferred) ${AMOUNT}(?: (?:for|to|at) (.+?))?(?:\.\s|\.?$| (?:on|via|from) )`, 'i'))))
      return txn('spend', x[2], x[3] || 'Unknown');
    if ((x = body.match(new RegExp(String.raw`refund(?:ed)?\b.*?${AMOUNT}|${AMOUNT}.*?\brefunded`, 'i'))))
      return txn('refund', x[1] ?? x[2], title || 'Refund');
    if ((x = body.match(new RegExp(String.raw`(?:reload(?:ed)?|top(?:ped)?[ -]?up)\b.*?${AMOUNT}`, 'i'))))
      return txn('transfer', x[1], 'eWallet reload');
    if ((x = body.match(new RegExp(String.raw`^You(?: have|'ve|’ve)? received ${AMOUNT}(?: from (.+?))?(?:\.\s|\.?$)`, 'i'))))
      return txn('income', x[1], x[2] || 'Unknown');
    return null;
  },
};

export const PARSERS: Parser[] = [uob, tng];

export function parseMessage(m: Incoming): Parsed {
  const text = `${m.title ?? ''} ${m.subtitle ?? ''} ${m.body}`;
  const parser = PARSERS.find((p) => p.detect(m));
  const source = parser?.id ?? (clean(m.source ?? '').toLowerCase().slice(0, 30) || 'unknown');
  if (isSensitive(text)) return { type: 'sensitive', source };
  return parser?.parse(m) ?? { type: 'unrecognised', source };
}
