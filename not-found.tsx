import Link from "next/link";

export default function NotFound() {
  return (
    <div className="panel flex flex-col items-center justify-center gap-2 py-16 px-6 text-center">
      <p className="text-sm text-ink">Ticker not tracked</p>
      <p className="text-xs text-ink-faint max-w-sm">
        This symbol is not in the current universe. Use the search box or the watchlist to pick a
        tracked name.
      </p>
      <Link href="/" className="btn btn-accent mt-2">
        Back to overview
      </Link>
    </div>
  );
}
