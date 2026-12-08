import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { logout } from '@/lib/actions';
import { APP_NAME } from '@/lib/config';

export const dynamic = 'force-dynamic';
export default async function Portal({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="portal">
      <header><div className="wrap top">
        <Link href="/app" className="brand">{APP_NAME}</Link>
        <nav className="nav">
          <Link href="/app">Overview</Link><Link href="/app/transactions">Transactions</Link><Link href="/app/categories">Categories</Link>
          <Link href="/app/connect">Connect phone</Link><Link href="/app/inbox">Inbox</Link>
          <form action={logout}><button className="btn quiet" title={user.email}>Log out</button></form>
        </nav>
      </div></header>
      <main className="wrap">{children}</main>
    </div>
  );
}
