'use client';
import { useState } from 'react';

/** One-tap copy, so nobody has to select text on a small screen. */
export default function Copy({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn quiet" onClick={async () => {
      try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1800); } catch { /* clipboard blocked */ }
    }}>{done ? 'Copied' : label}</button>
  );
}
