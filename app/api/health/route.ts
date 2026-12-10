import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

/** Used by the deploy check: answers 200 only when the database responds. */
export async function GET() {
  try { await q('select 1'); return new Response('ok'); } catch { return new Response('database unavailable', { status: 503 }); }
}
