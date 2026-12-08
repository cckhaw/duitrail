import Link from 'next/link';
import AuthForm from '@/components/AuthForm';
import { APP_NAME } from '@/lib/config';

export const metadata = { title: 'Create account' };
export const dynamic = 'force-dynamic';
export default function Page() {
  return (
    <main className="auth">
      <p><Link href="/" className="brand">{APP_NAME}</Link></p>
      <h2>Create account</h2>
      <AuthForm mode="signup" needsCode={Boolean(process.env.SIGNUP_CODE)} />
      <p style={{ marginTop: 18 }}>Have an account? <Link href="/login">Log in</Link></p>
    </main>
  );
}
