import { desc, gt, inArray, and, eq } from "drizzle-orm";
import { db } from "@/db";
import { tokens, trades } from "@/db/schema";

export const dynamic = "force-dynamic";

/** Recent swaps by wallets (used by wallet tracker, copy-trade watcher and alerts). Real indexed swaps only. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const wallets = (u.searchParams.get("wallets") || "").split(",").map((s) => s.trim().toLowerCase()).filter((s) => /^0x[0-9a-f]{40}$/.test(s)).slice(0, 50);
  const since = u.searchParams.get("since");
  const limit = Math.min(Number(u.searchParams.get("limit") || 100), 300);
  const conds = [];
  if (wallets.length) conds.push(inArray(trades.trader, wallets));
  if (since && !Number.isNaN(Date.parse(since))) conds.push(gt(trades.ts, new Date(since)));
  const rows = await db.select({ t: trades, symbol: tokens.symbol, name: tokens.name }).from(trades).leftJoin(tokens, eq(tokens.address, trades.token)).where(conds.length ? and(...conds) : undefined).orderBy(desc(trades.blockNumber), desc(trades.logIndex)).limit(limit);
  return Response.json({ trades: rows.map((r) => ({ ...r.t, symbol: r.symbol, name: r.name })) });
}
