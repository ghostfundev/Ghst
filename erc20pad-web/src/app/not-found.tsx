import Link from "next/link";

export default function NotFound() {
  return (
    <div className="neu mx-auto max-w-lg p-8 text-center">
      <div className="mono text-[40px] font-bold tracking-tight text-faint">404</div>
      <div className="mt-2 text-[15px] font-semibold">This page does not exist</div>
      <p className="mx-auto mt-2 max-w-sm text-[12.5px] leading-relaxed text-muted">
        The link may be wrong, or the page may have moved. Nothing here is broken - just missing.
      </p>
      <div className="mt-5 flex justify-center gap-3">
        <Link className="btn btn-primary" href="/explore">Explore tokens</Link>
        <Link className="btn" href="/">Home</Link>
      </div>
    </div>
  );
}
