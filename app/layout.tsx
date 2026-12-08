import './globals.css';
import type { Metadata, Viewport } from 'next';
import { APP_NAME } from '@/lib/config';

export const metadata: Metadata = {
  title: { default: `${APP_NAME}: your spending, written down for you`, template: `%s | ${APP_NAME}` },
  description: 'Track DuitNow and eWallet spending automatically. Made for iPhone: it uses Shortcuts automations to read the payment alerts you already receive.',
  applicationName: APP_NAME,
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [{ url: '/favicon.svg', type: 'image/svg+xml' }, { url: '/favicon.ico', sizes: '48x48' }],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }],
  },
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: 'default' },
};
export const viewport: Viewport = {
  width: 'device-width', initialScale: 1, viewportFit: 'cover',
  themeColor: [{ media: '(prefers-color-scheme: light)', color: '#fff7ef' }, { media: '(prefers-color-scheme: dark)', color: '#0b0f19' }],
};
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en-MY"><body>{children}</body></html>;
}
