import { sql } from "drizzle-orm";
import { db } from "@/db";
import { indexerStatus } from "@/lib/indexer";

export const dynamic = "force-dynamic";

const RES: Record<string, number> = { "1": 60, "5": 300, "15": 900, "30": 1800, "60": 3600, "240": 14400, "1D": 86400, "D": 86400 };

/**
 * OHLCV built ONLY from indexed swaps of the token's single launch pool. No synthetic candles, no gap filling:
 * intervals without trades are simply absent. Price is the pool execution price (before token tax).
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const token = (u.searchParams.get("token") || "").toLowerCase();
  const res = RES[u.searchParams.get("resolution") || "15"] ?? 900;
  const unit = u.searchParams.get("unit") === "quote" ? "quote" : "usd";
  const from = Number(u.searchParams.get("from") || 0);
  const to = Number(u.searchParams.get("to") || Math.floor(Date.now() / 1000) + 3600);
  if (!/^0x[0-9a-f]{40}$/.test(token)) return Response.json({ error: "invalid token" }, { status: 400 });
  const p = unit === "usd" ? sql`(price * quote_usd)` : sql`price`;
  const where = unit === "usd" ? sql`and quote_usd is not null` : sql``;
  const r = await db.execute(sql`
    select (floor(extract(epoch from ts) / ${res}) * ${res})::bigint as t,
      (array_agg(${p} order by block_number, log_index))[1] as o,
      max(${p}) as h, min(${p}) as l,
      (array_agg(${p} order by block_number desc, log_index desc))[1] as c,
      sum(token_amount) as vtoken, sum(quote_amount) as vquote,
      sum(quote_amount * coalesce(quote_usd, 0)) as vusd, count(*) as n
    from trades where token = ${token} and ts >= to_timestamp(${from}) and ts < to_timestamp(${to}) ${where}
    group by 1 order by 1 limit 5000`);
  const rows = ((r as any).rows ?? r) as any[]; // eslint-disable-line @typescript-eslint/no-explicit-any
  const bars = rows.map((x) => ({ time: Number(x.t) * 1000, open: Number(x.o), high: Number(x.h), low: Number(x.l), close: Number(x.c), volume: unit === "usd" ? Number(x.vusd) : Number(x.vquote), volumeToken: Number(x.vtoken), trades: Number(x.n) }));
  const first = await db.execute(sql`select min(extract(epoch from ts))::bigint as t from trades where token = ${token}`);
  const firstT = (((first as any).rows ?? first) as any[])[0]?.t; // eslint-disable-line @typescript-eslint/no-explicit-any
  const idx = await indexerStatus();
  return Response.json({ bars, unit, resolutionSeconds: res, firstTradeTime: firstT ? Number(firstT) * 1000 : null, noData: bars.length === 0, indexer: idx, serverTime: Date.now() });
}
