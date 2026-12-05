import { asc } from "drizzle-orm";
import { db } from "@/db";
import { trades } from "@/db/schema";

/**
 * FIFO accounting over the on-chain trade ledger (DEX swaps only).
 *  - Plain transfers, airdrops and LP operations are NOT treated as purchases or sales.
 *  - Tokens that reach a wallet through such transfers have no cost basis in this ledger. When a sell exceeds the
 *    FIFO inventory, the unmatched portion is EXCLUDED from realized PnL and the wallet is flagged `incomplete`.
 *  - Taxes are implicit: buys use net tokens received, sells use gross tokens sent; the quote amount is real cash flow.
 *  - Gas is reported separately (ETH), never mixed into trade PnL.
 *  - Trades with no USD price (oracle unavailable) are counted but excluded from USD figures and flagged.
 */
export interface TradeRow {
  txHash: string;
  logIndex: number;
  blockNumber: number;
  ts: Date;
  token: string;
  trader: string;
  side: string;
  tokenAmount: number;
  quoteAmount: number;
  price: number;
  quoteUsd: number | null;
  usdSource: string | null;
  taxTokens: number;
  gasEth: number;
  isDevBuy: boolean;
}

export interface ClosedTrade {
  ts: Date;
  token: string;
  qty: number;
  proceedsUsd: number;
  costUsd: number;
  pnlUsd: number;
  roi: number;
  txHash: string;
}

export interface Position {
  token: string;
  qtyHeld: number;
  costBasisUsd: number;
  avgEntryUsd: number | null;
  realizedUsd: number;
  buys: number;
  sells: number;
  boughtUsd: number;
  soldUsd: number;
  unmatchedSellQty: number;
  firstTradeAt: Date;
  lastTradeAt: Date;
  status: "open" | "closed";
}

export interface PnlResult {
  positions: Position[];
  closed: ClosedTrade[];
  totals: {
    realizedUsd: number;
    boughtUsd: number;
    soldUsd: number;
    volumeUsd: number;
    buyCount: number;
    sellCount: number;
    gasEth: number;
    unmatchedSells: number;
    missingUsdTrades: number;
    estimatedUsdTrades: number;
  };
}

export function fifo(rows: TradeRow[]): PnlResult {
  const sorted = [...rows].sort((a, b) => a.blockNumber - b.blockNumber || a.logIndex - b.logIndex);
  const lots = new Map<string, { qty: number; cost: number }[]>();
  const pos = new Map<string, Position>();
  const closed: ClosedTrade[] = [];
  const totals = { realizedUsd: 0, boughtUsd: 0, soldUsd: 0, volumeUsd: 0, buyCount: 0, sellCount: 0, gasEth: 0, unmatchedSells: 0, missingUsdTrades: 0, estimatedUsdTrades: 0 };

  for (const t of sorted) {
    const p =
      pos.get(t.token) ??
      ({ token: t.token, qtyHeld: 0, costBasisUsd: 0, avgEntryUsd: null, realizedUsd: 0, buys: 0, sells: 0, boughtUsd: 0, soldUsd: 0, unmatchedSellQty: 0, firstTradeAt: t.ts, lastTradeAt: t.ts, status: "open" } as Position);
    pos.set(t.token, p);
    p.lastTradeAt = t.ts;
    totals.gasEth += t.gasEth;
    const usd = t.quoteUsd === null ? null : t.quoteAmount * t.quoteUsd;
    if (usd === null) totals.missingUsdTrades++;
    if (t.usdSource === "chainlink_latest_estimate") totals.estimatedUsdTrades++;
    const q = lots.get(t.token) ?? [];
    lots.set(t.token, q);

    if (t.side === "buy") {
      p.buys++;
      totals.buyCount++;
      if (usd !== null) {
        p.boughtUsd += usd;
        totals.boughtUsd += usd;
        totals.volumeUsd += usd;
      }
      q.push({ qty: t.tokenAmount, cost: usd ?? 0 });
    } else {
      p.sells++;
      totals.sellCount++;
      if (usd !== null) {
        p.soldUsd += usd;
        totals.soldUsd += usd;
        totals.volumeUsd += usd;
      }
      let remaining = t.tokenAmount;
      let costConsumed = 0;
      let matched = 0;
      while (remaining > 1e-12 && q.length) {
        const lot = q[0];
        const take = Math.min(lot.qty, remaining);
        const c = lot.qty > 0 ? (lot.cost * take) / lot.qty : 0;
        costConsumed += c;
        matched += take;
        lot.qty -= take;
        lot.cost -= c;
        remaining -= take;
        if (lot.qty <= 1e-12) q.shift();
      }
      if (remaining > 1e-9) {
        p.unmatchedSellQty += remaining;
        totals.unmatchedSells++;
      }
      if (matched > 0 && usd !== null) {
        const proceeds = usd * (matched / t.tokenAmount);
        const pnl = proceeds - costConsumed;
        p.realizedUsd += pnl;
        totals.realizedUsd += pnl;
        closed.push({ ts: t.ts, token: t.token, qty: matched, proceedsUsd: proceeds, costUsd: costConsumed, pnlUsd: pnl, roi: costConsumed > 0 ? pnl / costConsumed : 0, txHash: t.txHash });
      }
    }
  }
  for (const [token, p] of pos) {
    const q = lots.get(token) ?? [];
    p.qtyHeld = q.reduce((s, l) => s + l.qty, 0);
    p.costBasisUsd = q.reduce((s, l) => s + l.cost, 0);
    p.avgEntryUsd = p.qtyHeld > 0 ? p.costBasisUsd / p.qtyHeld : null;
    p.status = p.qtyHeld > 1e-9 ? "open" : "closed";
  }
  return { positions: [...pos.values()], closed, totals };
}

export async function loadTrades(): Promise<TradeRow[]> {
  const r = await db.select().from(trades).orderBy(asc(trades.blockNumber), asc(trades.logIndex)).limit(100000);
  return r as TradeRow[];
}

export function groupBy<T>(rows: T[], key: (r: T) => string) {
  const m = new Map<string, T[]>();
  for (const r of rows) {
    const k = key(r);
    const a = m.get(k);
    if (a) a.push(r);
    else m.set(k, [r]);
  }
  return m;
}

/** Cumulative realized PnL series (USD) from closed trades. */
export function pnlSeries(closed: ClosedTrade[]) {
  let cum = 0;
  return [...closed]
    .sort((a, b) => a.ts.getTime() - b.ts.getTime())
    .map((c) => {
      cum += c.pnlUsd;
      return { t: c.ts.getTime(), v: cum };
    });
}

export type Timeframe = "24h" | "7d" | "30d" | "all";
const TF_MS: Record<Timeframe, number> = { "24h": 86400e3, "7d": 7 * 86400e3, "30d": 30 * 86400e3, all: Infinity };

export interface LeaderRow {
  address: string;
  realizedPnlUsd: number;
  roi: number | null;
  volumeUsd: number;
  buyVolumeUsd: number;
  sellVolumeUsd: number;
  winRate: number | null;
  trades: number;
  consistency: number | null;
  closedTrades: number;
  tokensTraded: number;
  flags: string[];
}

/**
 * Transparent formulas (documented on /docs):
 *  realizedPnl  = sum of FIFO realized PnL (USD) of sells inside the window
 *  roi          = realizedPnl / FIFO cost basis consumed by those sells
 *  winRate      = profitable sells / sells with a matched cost basis
 *  consistency  = profitable active days / active days (days with >=1 matched sell), needs >= 3 active days
 *  Insufficient history: < 3 trades in window. Incomplete: sells exceeding ledger inventory (transfers in).
 */
export function buildLeaderboard(all: TradeRow[], tf: Timeframe): LeaderRow[] {
  const cutoff = TF_MS[tf] === Infinity ? 0 : Date.now() - TF_MS[tf];
  const out: LeaderRow[] = [];
  for (const [addr, rows] of groupBy(all, (t) => t.trader)) {
    const res = fifo(rows);
    const inWin = rows.filter((t) => t.ts.getTime() >= cutoff);
    if (!inWin.length) continue;
    const closed = res.closed.filter((c) => c.ts.getTime() >= cutoff);
    const usd = (t: TradeRow) => (t.quoteUsd === null ? 0 : t.quoteAmount * t.quoteUsd);
    const buyV = inWin.filter((t) => t.side === "buy").reduce((s, t) => s + usd(t), 0);
    const sellV = inWin.filter((t) => t.side === "sell").reduce((s, t) => s + usd(t), 0);
    const pnl = closed.reduce((s, c) => s + c.pnlUsd, 0);
    const cost = closed.reduce((s, c) => s + c.costUsd, 0);
    const wins = closed.filter((c) => c.pnlUsd > 0).length;
    const days = new Map<string, number>();
    for (const c of closed) {
      const d = c.ts.toISOString().slice(0, 10);
      days.set(d, (days.get(d) ?? 0) + c.pnlUsd);
    }
    const flags: string[] = [];
    if (inWin.length < 3) flags.push("insufficient_history");
    if (res.totals.unmatchedSells > 0) flags.push("incomplete_ledger");
    if (res.totals.missingUsdTrades > 0) flags.push("missing_usd_prices");
    if (res.totals.estimatedUsdTrades > 0) flags.push("estimated_usd_prices");
    out.push({
      address: addr, realizedPnlUsd: pnl, roi: cost > 0 ? pnl / cost : null, volumeUsd: buyV + sellV, buyVolumeUsd: buyV, sellVolumeUsd: sellV,
      winRate: closed.length ? wins / closed.length : null, trades: inWin.length,
      consistency: days.size >= 3 ? [...days.values()].filter((v) => v > 0).length / days.size : null,
      closedTrades: closed.length, tokensTraded: new Set(inWin.map((t) => t.token)).size, flags,
    });
  }
  return out;
}
