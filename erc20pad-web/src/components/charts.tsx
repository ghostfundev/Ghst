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

/** Open-source fallback chart (lightweight-charts). Bars come from /api/candles; API times are ms, the library wants seconds. */
function LWChart({ token, unit, interval, height }: { token: string; unit: "usd" | "quote"; interval: string; height: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [empty, setEmpty] = useState(false);

  useEffect(() => {
    let disposed = false;
    let chart: any = null;
    let candles: any = null;
    let volume: any = null;
    let timer: ReturnType<typeof setInterval> | null = null;

    const load = async () => {
      try {
        const from = Math.floor(Date.now() / 1000) - 86400 * 30;
        const r = await fetch(`/api/candles?token=${token}&resolution=${interval}&unit=${unit}&from=${from}`);
        if (!r.ok) return;
        const j = await r.json();
        const bars = (j.bars || []) as { time: number; open: number; high: number; low: number; close: number; volume: number }[];
        if (disposed || !candles || !volume) return;
        setEmpty(bars.length === 0);
        const last = bars[bars.length - 1];
        if (last && last.close > 0) {
          const digits = Math.min(18, Math.max(4, Math.ceil(-Math.log10(last.close)) + 4));
          candles.applyOptions({ priceFormat: { type: "price", precision: digits, minMove: Math.pow(10, -digits) } });
        }
        candles.setData(bars.map((b) => ({ time: Math.floor(b.time / 1000), open: b.open, high: b.high, low: b.low, close: b.close })));
        volume.setData(bars.map((b) => ({ time: Math.floor(b.time / 1000), value: b.volume, color: b.close >= b.open ? "rgba(34,197,94,0.35)" : "rgba(239,68,68,0.35)" })));
        chart?.timeScale().fitContent();
      } catch {
        /* keep the previous render */
      }
    };

    (async () => {
      const lw: any = await import("lightweight-charts");
      if (disposed || !box.current) return;
      chart = lw.createChart(box.current, {
        height,
        autoSize: true,
        layout: { background: { type: lw.ColorType.Solid, color: "transparent" }, textColor: "#8b95a5" },
        grid: { vertLines: { color: "rgba(148,163,184,0.10)" }, horzLines: { color: "rgba(148,163,184,0.10)" } },
        rightPriceScale: { borderColor: "rgba(148,163,184,0.25)" },
        timeScale: { borderColor: "rgba(148,163,184,0.25)", timeVisible: true, secondsVisible: false },
        crosshair: { mode: lw.CrosshairMode.Normal },
      });
      candles = chart.addCandlestickSeries({ upColor: "#22c55e", downColor: "#ef4444", borderVisible: false, wickUpColor: "#22c55e", wickDownColor: "#ef4444" });
      volume = chart.addHistogramSeries({ priceFormat: { type: "volume" }, priceScaleId: "" });
      volume.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
      await load();
      timer = setInterval(load, 10000);
    })();

    return () => {
      disposed = true;
      if (timer) clearInterval(timer);
      chart?.remove();
    };
  }, [token, unit, interval, height]);

  return (
    <div className="relative">
      <div ref={box} style={{ height }} className="neu-inset overflow-hidden" />
      {empty && <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[12.5px] text-faint">No swaps indexed for this pool yet.</div>}
    </div>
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
          <Notice title="TradingView Advanced Charts not installed - using lightweight-charts">
            This pool&apos;s real indexed OHLCV is charted with <b>lightweight-charts</b> (TradingView&apos;s open-source library, Apache-2.0).
            To switch to Advanced Charts, request access at tradingview.com/advanced-charts and copy its <span className="mono">charting_library</span> folder
            into <span className="mono">public/charting_library/</span> - the app picks it up automatically. No synthetic candles, no gap filling.
          </Notice>
          <LWChart token={token} unit={unit} interval={interval} height={height} />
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
