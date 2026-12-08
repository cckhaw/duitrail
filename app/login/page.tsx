import Link from 'next/link';
import AuthForm from '@/components/AuthForm';
import { APP_NAME } from '@/lib/config';

export const metadata = { title: 'Log in' };
export const dynamic = 'force-dynamic';
export default function Page() {
  return (
    <main className="auth">
      <p><Link href="/" className="brand">{APP_NAME}</Link></p>
      <h2>Log in</h2>
      <AuthForm mode="login" needsCode={Boolean(process.env.SIGNUP_CODE)} />
      <p style={{ marginTop: 18 }}>New here? <Link href="/signup">Create account</Link></p>
    </main>
  );
}
