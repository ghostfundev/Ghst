import { sql } from "drizzle-orm";
import { db } from "@/db";
import { indexerStatus } from "@/lib/indexer";
import { getTokenViews } from "@/lib/queries";

export const dynamic = "force-dynamic";

const rows = (r: unknown) => ((r as { rows?: unknown[] }).rows ?? r) as Record<string, string>[];

export async function GET() {
  const [views, fees, daily, traders, idx] = await Promise.all([
    getTokenViews(),
    db.execute(sql`select kind, count(*)::int as n, coalesce(sum(amount),0)::text as amt from fee_events group by kind`),
    db.execute(sql`select date_trunc('day', ts) as d, count(*)::int as n, coalesce(sum(quote_amount*coalesce(quote_usd,0)),0) as vol from trades group by 1 order by 1 desc limit 30`),
    db.execute(sql`select count(distinct trader)::int as n from trades`),
    indexerStatus(),
  ]);
  const f = Object.fromEntries(rows(fees).map((r) => [r.kind, { count: Number(r.n), amount: r.amt }]));
  return Response.json({
    tokens: views.length,
    active: views.filter((v) => v.stage === "PUBLIC_TRADING_ACTIVE").length,
    volume24hUsd: views.reduce((s, v) => s + v.volume24hUsd, 0),
    volumeTotalUsd: views.reduce((s, v) => s + v.volumeTotalUsd, 0),
    liquidityUsd: views.reduce((s, v) => s + (v.liquidityUsd ?? 0), 0),
    traders: Number(rows(traders)[0]?.n ?? 0),
    trades: views.reduce((s, v) => s + v.tradesTotal, 0),
    launchFeesWei: f.launch_fee?.amount ?? "0",
    launchFeeCount: f.launch_fee?.count ?? 0,
    distributions: f.distributed?.count ?? 0,
    daily: rows(daily).map((r) => ({ day: r.d, trades: Number(r.n), volumeUsd: Number(r.vol) })).reverse(),
    indexer: idx,
  });
}
