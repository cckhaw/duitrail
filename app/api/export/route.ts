import { currentUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { TIMEZONE } from '@/lib/config';

export async function GET() {
  const user = await currentUser();
  if (!user) return new Response('Sign in first', { status: 401 });
  const rows = await q(
    `select to_char(t.occurred_at at time zone '${TIMEZONE}', 'YYYY-MM-DD HH24:MI') date, t.merchant, (t.amount_cents/100.0)::numeric(12,2)::text amount,
     t.kind, coalesce(c.name,'') category, t.source, t.method, coalesce(t.reference,'') reference
     from transactions t left join categories c on c.id=t.category_id where t.user_id=$1 order by t.occurred_at desc`, [user.id]);
  const head = ['date', 'merchant', 'amount', 'kind', 'category', 'source', 'method', 'reference'];
  // Prefix formula characters so a spreadsheet never executes message text.
  const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`;
  const csv = [head.join(','), ...rows.map((r: any) => head.map((h) => cell(String(r[h]))).join(','))].join('\r\n');
  return new Response(csv, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="spending.csv"' } });
}
