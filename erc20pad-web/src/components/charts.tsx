"use client";
import { useEffect, useRef, useState } from "react";
import { useApi } from "@/lib/hooks";
import { createDatafeed } from "@/lib/datafeed";
import { fmtPrice, fmtUsd, timeAgo } from "@/lib/format";
import { Chips, DataStatus, Notice, Skeleton } from "./ui";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Account-level analytics line (cumulative realized PnL). This is NOT a price chart - price charts are TradingView only. */
export function LineChart({ series, height = 180, format = fmtUsd }: { series: { t: number; v: number }[]; height?: number; format?: (v: number) => string }) {
  if (series.length < 2) return <div className="flex items-center justify-center text-[12px] text-faint" style={{ height }}>Not enough closed trades to draw a series.</div>;
  const W = 800;
  const xs = series.map((s) => s.t);
  const ys = series.map((s) => s.v);
  const minY = Math.min(0, ...ys);
  const maxY = Math.max(0, ...ys);
  const x = (t: number) => ((t - xs[0]) / Math.max(1, xs[xs.length - 1] - xs[0])) * (W - 20) + 10;
  const y = (v: number) => height - 18 - ((v - minY) / Math.max(1e-12, maxY - minY)) * (height - 36);
  const d = series.map((s, i) => `${i ? "L" : "M"}${x(s.t).toFixed(1)},${y(s.v).toFixed(1)}`).join(" ");
  const last = ys[ys.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${height}`} className="w-full" role="img" aria-label="Cumulative realized PnL">
      <line x1="10" x2={W - 10} y1={y(0)} y2={y(0)} stroke="var(--line)" strokeDasharray="4 4" />
      <path d={`${d} L${x(xs[xs.length - 1])},${y(0)} L${x(xs[0])},${y(0)} Z`} fill={last >= 0 ? "var(--up)" : "var(--down)"} opacity="0.08" />
      <path d={d} fill="none" stroke={last >= 0 ? "var(--up)" : "var(--down)"} strokeWidth="1.8" />
      <text x="12" y="12" fill="var(--faint)" fontSize="10" fontFamily="monospace">{format(maxY)}</text>
      <text x="12" y={height - 4} fill="var(--faint)" fontSize="10" fontFamily="monospace">{format(minY)}</text>
    </svg>
  );
}

let libPromise: Promise<boolean> | null = null;
function loadLibrary(): Promise<boolean> {
  if (libPromise) return libPromise;
  libPromise = fetch("/charting_library/charting_library.standalone.js", { method: "HEAD" })
    .then((r) => {
      if (!r.ok || /text\/html/.test(r.headers.get("content-type") || "")) return false;
      return new Promise<boolean>((res) => {
        const s = document.createElement("script");
        s.src = "/charting_library/charting_library.standalone.js";
        s.onload = () => res(true);
        s.onerror = () => res(false);
        document.head.appendChild(s);
      });
    })
    .catch(() => false);
  return libPromise;
}

export function TVChart({ token, name, height = 520 }: { token: string; name: string; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [lib, setLib] = useState<"checking" | "ready" | "missing">("checking");
  const [unit, setUnit] = useState<"usd" | "quote">("usd");
  const [interval, setIntervalRes] = useState("15");
  const { data } = useApi<any>(`/api/candles?token=${token}&resolution=${interval}&unit=${unit}`, 10000);
  const widgetRef = useRef<any>(null);

  useEffect(() => {
    let cancelled = false;
    loadLibrary().then((ok) => !cancelled && setLib(ok ? "ready" : "missing"));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (lib !== "ready" || !ref.current) return;
    const TV = (window as any).TradingView;
    if (!TV?.widget) return;
    widgetRef.current?.remove?.();
    widgetRef.current = new TV.widget({
      container: ref.current, library_path: "/charting_library/", locale: "en", symbol: name, interval, fullscreen: false, autosize: true,
      datafeed: createDatafeed(token, name, unit), theme: document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark",
      disabled_features: ["use_localstorage_for_settings"], timezone: "Etc/UTC",
    });
    return () => {
      widgetRef.current?.remove?.();
      widgetRef.current = null;
    };
  }, [lib, token, name, unit, interval]);

  const age = data?.bars?.length ? data.bars[data.bars.length - 1].time : null;
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Chips items={[{ id: "usd", label: "USD" }, { id: "quote", label: "Quote" }]} value={unit} onChange={setUnit} />
          <Chips items={["1", "5", "15", "60", "240", "1D"].map((r) => ({ id: r, label: r === "1D" ? "1D" : r === "60" ? "1H" : r === "240" ? "4H" : `${r}m` }))} value={interval} onChange={setIntervalRes} />
        </div>
        <div className="flex items-center gap-2 text-[11.5px] text-faint">
          <DataStatus kind={data ? "indexed" : "unavailable"} />
          {age ? <span className="mono">last bar {timeAgo(age)}</span> : null}
        </div>
      </div>
      {lib === "checking" && <Skeleton className="w-full" />}
      {lib === "ready" && <div ref={ref} style={{ height }} className="neu-inset overflow-hidden" />}
      {lib === "missing" && (
        <div className="space-y-4">
          <Notice title="TradingView Advanced Charts library not installed">
            ERC20PAD renders its chart exclusively with TradingView. The Advanced Charts library is licensed software and cannot be bundled: request access at
            tradingview.com/advanced-charts, then copy its <span className="mono">charting_library</span> folder into <span className="mono">public/charting_library/</span>. The datafeed
            (<span className="mono">src/lib/datafeed.ts</span>) is ready and serves real indexed OHLCV from this pool. Until then the raw indexed OHLCV bars are listed below - no substitute chart is drawn.
          </Notice>
          <CandleTable bars={data?.bars} unit={unit} />
        </div>
      )}
    </div>
  );
}

function CandleTable({ bars, unit }: { bars?: { time: number; open: number; high: number; low: number; close: number; volume: number; trades: number }[]; unit: string }) {
  if (!bars) return <Skeleton className="h-40 w-full" />;
  if (!bars.length) return <div className="neu-inset px-4 py-10 text-center text-[12.5px] text-faint">No swaps indexed for this pool yet - there is no price history to chart.</div>;
  const p = (v: number) => (unit === "usd" ? fmtPrice(v) : fmtPrice(v, ""));
  return (
    <div className="max-h-72 overflow-auto neu-inset">
      <table className="tbl">
        <thead><tr><th>Time (UTC)</th><th className="num">Open</th><th className="num">High</th><th className="num">Low</th><th className="num">Close</th><th className="num">Volume</th></tr></thead>
        <tbody>
          {[...bars].reverse().slice(0, 60).map((b) => (
            <tr key={b.time}>
              <td className="mono text-muted">{new Date(b.time).toISOString().slice(0, 16).replace("T", " ")}</td>
              <td className="num">{p(b.open)}</td><td className="num">{p(b.high)}</td><td className="num">{p(b.low)}</td><td className="num">{p(b.close)}</td>
              <td className="num">{fmtUsd(b.volume)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
