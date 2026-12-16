import Link from 'next/link';

/** Page links that keep whatever filters `href` already carries. */
export default function Pager({ page, pages, href }: { page: number; pages: number; href: (p: number) => string }) {
  if (pages < 2) return null;
  const near = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 2);
  return (
    <>
      <nav className="pager" aria-label="Pages">
        {page > 1 ? <Link href={href(1)} aria-label="First page">«</Link> : <span className="off">«</span>}
        {page > 1 ? <Link href={href(page - 1)}>Previous</Link> : <span className="off">Previous</span>}
        {near.map((n, i) => (<span key={n} style={{ display: 'contents' }}>
          {i > 0 && n - near[i - 1] > 1 && <span className="gap">…</span>}
          {n === page ? <span aria-current="page" className="now">{n}</span> : <Link href={href(n)}>{n}</Link>}
        </span>))}
        {page < pages ? <Link href={href(page + 1)}>Next</Link> : <span className="off">Next</span>}
        {page < pages ? <Link href={href(pages)} aria-label="Last page">»</Link> : <span className="off">»</span>}
      </nav>
      <p className="muted" style={{ textAlign: 'center', margin: '10px 0 0' }}>Page {page} of {pages}</p>
    </>
  );
}
