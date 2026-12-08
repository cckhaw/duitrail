import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/figtree';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import { APP_NAME } from '@/lib/config';

export const metadata: Metadata = { title: { default: `${APP_NAME}: your spending, written down for you`, template: `%s | ${APP_NAME}` },
  description: 'Track DuitNow and eWallet spending automatically from the alerts your iPhone already receives.' };
export const viewport: Viewport = { themeColor: '#e6f2ee' };
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en-MY"><body>{children}</body></html>;
}
