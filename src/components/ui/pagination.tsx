import Link from "next/link";

/** Prev / current / next pager. `label` is the "page" word, e.g. "Page". */
export function Pagination({ href, page, pages, hasNext: hn, prev, next, label }: {
  href: (p: number) => string; page: number; pages?: number; hasNext?: boolean; prev: string; next: string; label?: string;
}) {
  const hasNext = hn ?? (pages === undefined ? true : page < pages);
  const btn = "inline-flex h-10 items-center rounded-xl border border-border bg-surface px-4 text-sm font-semibold";
  return (
    <nav className="flex items-center justify-center gap-3" aria-label="pagination">
      {page > 1 ? <Link href={href(page - 1)} className={`${btn} hover:border-accent`}>{prev}</Link> : <span className={`${btn} opacity-50`}>{prev}</span>}
      <span className="text-sm text-muted">{label ? `${label} ` : ""}{page}{pages ? ` / ${pages}` : ""}</span>
      {hasNext ? <Link href={href(page + 1)} className={`${btn} hover:border-accent`}>{next}</Link> : <span className={`${btn} opacity-50`}>{next}</span>}
    </nav>
  );
}
