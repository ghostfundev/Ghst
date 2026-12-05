import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { tokens, trades } from "@/db/schema";
import { serverClient } from "./chain";
import { fifo, pnlSeries, type TradeRow } from "./pnl";
import { getTokenViews } from "./queries";

/* eslint-disable @typescript-eslint/no-explicit-any */

export async function resolveEns(address: string): Promise<string | null> {
  try {
    const p = serverClient.getEnsName({ address: address as `0x${string}` });
    return await Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), 2500))]);
  } catch {
    return null;
  }
}

export async function buildWalletProfile(address: string, withEns = false) {
  const a = address.toLowerCase();
  const [rows, views, balR, created] = await Promise.all([
    db.select().from(trades).where(eq(trades.trader, a)).orderBy(trades.blockNumber, trades.logIndex) as Promise<TradeRow[]>,
    getTokenViews(),
    db.execute(sql`select token, sum(delta)::text as bal from (
        select token, value as delta from transfers where to_addr = ${a}
        union all select token, -value as delta from transfers where from_addr = ${a}) x group by token having sum(delta) > 0`),
    db.select().from(tokens).where(eq(tokens.creator, a)).orderBy(desc(tokens.createdAt)),
  ]);
  const view = new Map(views.map((v) => [v.address, v]));
  const res = fifo(rows);
  const balances = new Map<string, number>(((balR as any).rows ?? balR).map((r: any) => [r.token, Number(BigInt(String(r.bal).split(".")[0])) / 1e18]));

  const positions = res.positions.map((p) => {
    const v = view.get(p.token);
    const price = v?.priceUsd ?? null;
    const unrealized = price !== null ? p.qtyHeld * price - p.costBasisUsd : null;
    const onChain = balances.get(p.token) ?? 0;
    return { ...p, symbol: v?.symbol ?? "?", name: v?.name ?? "", priceUsd: price, valueUsd: price !== null ? p.qtyHeld * price : null, unrealizedUsd: unrealized, onChainBalance: onChain, ledgerComplete: p.unmatchedSellQty === 0 && Math.abs(onChain - p.qtyHeld) <= Math.max(1e-6, onChain * 1e-6) };
  });
  const holdings = [...balances.entries()].map(([token, balance]) => {
    const v = view.get(token);
    return { token, symbol: v?.symbol ?? "?", balance, priceUsd: v?.priceUsd ?? null, valueUsd: v?.priceUsd != null ? balance * v.priceUsd : null, inLedger: positions.some((p) => p.token === token) };
  });
  const unrealized = positions.reduce((s, p) => s + (p.unrealizedUsd ?? 0), 0);
  const costBasisOpen = positions.reduce((s, p) => s + p.costBasisUsd, 0);
  const holdingsValue = holdings.reduce((s, h) => s + (h.valueUsd ?? 0), 0);
  const ethUsd = views.find((v) => v.quoteSymbol === "WETH")?.quoteUsd ?? null;
  const gasUsd = ethUsd !== null ? res.totals.gasEth * ethUsd : null;
  const totalPnl = res.totals.realizedUsd + unrealized;
  const invested = res.totals.boughtUsd;

  const flags: string[] = [];
  if (res.totals.unmatchedSells > 0) flags.push("incomplete_ledger: some sells exceed swap-bought inventory (tokens arrived by transfer); those portions are excluded from realized PnL");
  if (res.totals.missingUsdTrades > 0) flags.push("missing_usd_prices: some trades had no USD oracle price and are excluded from USD totals");
  if (res.totals.estimatedUsdTrades > 0) flags.push("estimated_usd_prices: some trades use the latest oracle price instead of the price at the trade block");
  if (positions.some((p) => !p.ledgerComplete)) flags.push("balance_mismatch: on-chain balance differs from swap ledger (transfers/airdrops are not counted as trades)");

  const sevenDays = Date.now() - 7 * 86400e3;
  const flow = new Map<string, number>();
  for (const t of rows) if (t.ts.getTime() >= sevenDays) flow.set(t.token, (flow.get(t.token) ?? 0) + (t.side === "buy" ? t.tokenAmount : -t.tokenAmount));
  const accumulation = [...flow.entries()].map(([token, net]) => ({ token, symbol: view.get(token)?.symbol ?? "?", netTokens7d: net, signal: net > 0 ? "accumulating" : net < 0 ? "distributing" : "flat" }));
  const tokenCount = new Map<string, number>();
  for (const t of rows) tokenCount.set(t.token, (tokenCount.get(t.token) ?? 0) + 1);
  const favorites = [...tokenCount.entries()].sort((x, y) => y[1] - x[1]).slice(0, 5).map(([token, n]) => ({ token, symbol: view.get(token)?.symbol ?? "?", trades: n }));
  const closedSorted = [...res.closed].sort((x, y) => y.pnlUsd - x.pnlUsd);
  const wins = res.closed.filter((c) => c.pnlUsd > 0).length;

  return {
    address: a,
    ens: withEns ? await resolveEns(a) : null,
    positions,
    holdings,
    totals: {
      ...res.totals, unrealizedUsd: unrealized, totalPnlUsd: totalPnl, gasUsdEstimate: gasUsd, holdingsValueUsd: holdingsValue, costBasisOpenUsd: costBasisOpen,
      roi: invested > 0 ? totalPnl / invested : null, winRate: res.closed.length ? wins / res.closed.length : null, closedTrades: res.closed.length,
    },
    best: closedSorted.slice(0, 5),
    worst: closedSorted.slice(-5).reverse(),
    series: pnlSeries(res.closed),
    recent: [...rows].reverse().slice(0, 100).map((r) => ({ ...r, symbol: view.get(r.token)?.symbol ?? "?" })),
    accumulation,
    favorites,
    created: created.map((c) => ({ address: c.address, symbol: c.symbol, name: c.name })),
    flags,
    tradeCount: rows.length,
  };
}
