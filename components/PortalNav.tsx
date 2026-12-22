'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const I = (d: string) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const ITEMS = [
  { href: '/app', label: 'Overview', icon: 'M4 20V10m6 10V4m6 16v-7m4 7H2' },
  { href: '/app/transactions', label: 'Transactions', short: 'History', icon: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01' },
  { href: '/app/fund', label: 'Household fund', short: 'Fund', icon: 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-5h4v5' },
  { href: '/app/categories', label: 'Categories', icon: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z' },
  { href: '/app/connect', label: 'Connect phone', short: 'Connect', icon: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm4 17h.01' },
  { href: '/app/inbox', label: 'Inbox', icon: 'M22 12h-6l-2 3h-4l-2-3H2m3.5-6.9L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.7 4H7.3a2 2 0 0 0-1.8 1.1z' },
  { href: '/app/settings', label: 'Settings', icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14.5 3h-4l-.4 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.400 7.400 0 0 0 0 2.400l-2 1.600 2 3.400 2.400-1a7 7 0 0 0 2 1.200l.4 2.600h4l.4-2.600a7 7 0 0 0 2-1.200l2.400 1 2-3.400-2-1.600c.1-.4.1-.8.1-1.200z' },
];

export default function PortalNav() {
  const path = usePathname();
  return (
    <nav className="tabbar wrap" aria-label="Main">
      {ITEMS.map((i) => {
        const on = i.href === '/app' ? path === '/app' : path.startsWith(i.href);
        return <Link key={i.href} href={i.href} aria-current={on ? 'page' : undefined}>{I(i.icon)}<span>{i.short ?? i.label}</span></Link>;
      })}
    </nav>
  );
}
