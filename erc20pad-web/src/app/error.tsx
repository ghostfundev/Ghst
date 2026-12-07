"use client";
import { useEffect } from "react";

/** Route-level error UI. The raw error stays in the console; users get a plain explanation and a way back. */
export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error); // eslint-disable-line no-console
  }, [error]);
  return (
    <div role="alert" className="neu mx-auto max-w-lg p-8 text-center">
      <div className="text-[15px] font-semibold">This page could not be loaded</div>
      <p className="mx-auto mt-2 max-w-sm text-[12.5px] leading-relaxed text-muted">
        Something unexpected happened. Your wallet and funds are not affected. You can try again, or go back to a working page.
      </p>
      <div className="mt-5 flex justify-center gap-3">
        <button className="btn btn-primary" onClick={reset}>Try again</button>
        <a className="btn" href="/">Home</a>
      </div>
    </div>
  );
}
