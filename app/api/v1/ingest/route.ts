import { NextResponse } from 'next/server';
import { addManual, ingest, userForKey } from '@/lib/core';
import { toCents } from '@/lib/parsers';
import { q } from '@/lib/db';
import { isFundText } from '@/lib/fund';

export const runtime = 'nodejs';
const MAX_PER_HOUR = 300;
const reply = (status: number, body: object) => NextResponse.json(body, { status });

export async function POST(req: Request) {
  const key = req.headers.get('authorization')?.replace(/^(?:Bearer\s+)+/i, '').trim();
  const userId = key ? await userForKey(key) : null;
  if (!userId) return reply(401, { ok: false, message: 'Missing or invalid API key.' });

  const raw = await req.text();
  // A household fund message repeats its older lines, so it may run long.
  if (raw.length > (isFundText(raw) ? 20000 : 5000)) return reply(413, { ok: false, message: 'Request too large.' });
  let data: Record<string, unknown>;
  try { data = JSON.parse(raw); } catch {
    // A shortcut that sends the message as plain text is accepted too.
    if (!raw.trim()) return reply(400, { ok: false, message: 'Send a JSON body or the message text.' });
    data = { body: raw };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) data = { body: raw };
  const str = (k: string) => (typeof data?.[k] === 'string' || typeof data?.[k] === 'number' ? String(data[k]).trim() : '');

  const [{ n }] = await q<{ n: number }>("select count(*)::int n from messages where user_id=$1 and received_at > now() - interval '1 hour'", [userId]);
  if (n >= MAX_PER_HOUR) return reply(429, { ok: false, message: 'Too many messages this hour.' });

  // Shortcuts names a field after what it holds, so accept the usual names for the message text.
  const text = str('body') || str('File') || str('file') || str('text') || str('input') || str('message');
  if (text) {
    const r = await ingest(userId, { source: str('source'), title: str('title'), subtitle: str('subtitle'), body: text });
    return reply(200, { ok: true, ...r });
  }
  // Structured form for anything without a parser: { "amount": "12.50", "merchant": "…", "source": "boost" }
  const cents = toCents(str('amount').replace(/^(RM|MYR)\s*/i, ''));
  if (str('merchant') && Number.isFinite(cents) && cents > 0 && cents < 100_000_000) {
    await addManual(userId, { amountCents: cents, merchant: str('merchant'), source: str('source') || 'api' });
    return reply(200, { ok: true, status: 'saved', message: 'Recorded.' });
  }
  return reply(400, { ok: false, message: 'Send "body", or "amount" with "merchant".' });
}
