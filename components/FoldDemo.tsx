'use client';
import { useEffect, useState } from 'react';

/** Animated fold/unfold of a foldable iPhone, drawn to the same scale as the other device frames. */
export default function FoldDemo() {
  const [open, setOpen] = useState(false);
  const [auto, setAuto] = useState(true);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const m = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => { setStill(m.matches); if (m.matches) setAuto(false); };
    sync(); m.addEventListener('change', sync);
    return () => m.removeEventListener('change', sync);
  }, []);
  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => setOpen((o) => !o), 3200);
    return () => clearInterval(t);
  }, [auto]);

  return (
    <div className="foldwrap">
      <div>
        <figure className={`dev foldx${open ? ' is-open' : ''}`}>
          <div className="screen">
            <img className="a" src="/screens/cover-overview.jpg" width="858" height="1394" alt="Duitrail overview on the folded cover screen" loading="lazy" />
            <img className="b" src="/screens/open-overview.jpg" width="1858" height="1394" alt="Duitrail overview on the unfolded inner screen" loading="lazy" />
          </div>
          <figcaption>{open ? 'Foldable iPhone, unfolded' : 'Foldable iPhone, folded'}</figcaption>
        </figure>
      </div>
      <div className="foldctl">
        <button className="btn" type="button" aria-pressed={open} onClick={() => { setAuto(false); setOpen((o) => !o); }}>{open ? 'Fold it' : 'Unfold it'}</button>
        {!still && <button className="btn ghost" type="button" aria-pressed={auto} onClick={() => setAuto((a) => !a)}>{auto ? 'Pause' : 'Play'}</button>}
      </div>
    </div>
  );
}
