/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * TradingView datafeed backed by the ERC20PAD indexer (/api/candles).
 * TradingView is the chart FRONTEND only; every bar originates from indexed Uniswap V2 swaps of the token's single
 * launch pool. No synthetic candles, no fabricated volume, no gap filling.
 */
const SUPPORTED = ["1", "5", "15", "60", "240", "1D"];

async function candles(token: string, resolution: string, unit: string, from?: number, to?: number) {
  const q = new URLSearchParams({ token, resolution, unit });
  if (from) q.set("from", String(from));
  if (to) q.set("to", String(to));
  const r = await fetch(`/api/candles?${q}`);
  if (!r.ok) throw new Error("candles request failed");
  return (await r.json()) as { bars: { time: number; open: number; high: number; low: number; close: number; volume: number }[]; noData: boolean };
}

export function createDatafeed(token: string, name: string, unit: "usd" | "quote") {
  const subs = new Map<string, ReturnType<typeof setInterval>>();
  return {
    onReady: (cb: any) =>
      setTimeout(() => cb({ supported_resolutions: SUPPORTED, supports_marks: false, supports_timescale_marks: false, supports_time: true, exchanges: [], symbols_types: [] }), 0),
    searchSymbols: (_i: string, _e: string, _t: string, cb: any) => cb([]),
    resolveSymbol: async (_s: string, onResolve: any, onError: any) => {
      try {
        const r = await candles(token, "60", unit);
        const last = r.bars[r.bars.length - 1]?.close ?? 1e-6;
        const digits = Math.min(18, Math.max(4, Math.ceil(-Math.log10(last)) + 4));
        onResolve({
          name, ticker: token, description: `${name} · Uniswap V2 pool (Sepolia)`, type: "crypto", session: "24x7", timezone: "Etc/UTC",
          exchange: "Uniswap V2 · Sepolia", listed_exchange: "Uniswap V2 · Sepolia", format: "price", minmov: 1, pricescale: Math.pow(10, digits),
          has_intraday: true, has_daily: true, has_weekly_and_monthly: false, supported_resolutions: SUPPORTED, volume_precision: 2, data_status: "streaming",
        });
      } catch {
        onError("The chart data could not be loaded. It will retry automatically.");
      }
    },
    getBars: async (_s: any, resolution: string, p: any, onResult: any, onError: any) => {
      try {
        const r = await candles(token, resolution, unit, p.from, p.to);
        onResult(r.bars, { noData: r.bars.length === 0 });
      } catch {
        onError("The chart data could not be loaded. It will retry automatically.");
      }
    },
    subscribeBars: (_s: any, resolution: string, onTick: any, uid: string) => {
      const iv = setInterval(async () => {
        try {
          const r = await candles(token, resolution, unit, Math.floor(Date.now() / 1000) - 86400 * 2);
          const b = r.bars[r.bars.length - 1];
          if (b) onTick(b);
        } catch {
          /* retry next poll */
        }
      }, 5000);
      subs.set(uid, iv);
    },
    unsubscribeBars: (uid: string) => {
      clearInterval(subs.get(uid));
      subs.delete(uid);
    },
  };
}
