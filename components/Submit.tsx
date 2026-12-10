'use client';
import { useFormStatus } from 'react-dom';

/** A submit button that locks while the form is sending, so a double tap cannot send twice. */
export default function Submit({ children, className = 'btn' }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return <button className={className} disabled={pending}>{pending ? 'Saving…' : children}</button>;
}
