import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { logout } from '@/lib/actions';
import { APP_NAME } from '@/lib/config';
import PortalNav from '@/components/PortalNav';

export const dynamic = 'force-dynamic';
export default async function Portal({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="portal">
      <header className="bar"><div className="wrap top">
        <Link href="/app" className="brand">{APP_NAME}</Link>
        <form action={logout}><button className="btn quiet" title={user.email}>Log out</button></form>
      </div></header>
      <PortalNav />
      <main className="wrap">{children}</main>
    </div>
  );
}
