import { buildLeaderboard, loadTrades, type Timeframe } from "@/lib/pnl";

export const dynamic = "force-dynamic";

const CATS = ["buyers", "sellers", "volume", "profitable", "roi", "consistent"] as const;

export async function GET(req: Request) {
  const u = new URL(req.url);
  const tf = (["24h", "7d", "30d", "all"].includes(u.searchParams.get("tf") || "") ? u.searchParams.get("tf") : "all") as Timeframe;
  const cat = (CATS as readonly string[]).includes(u.searchParams.get("cat") || "") ? u.searchParams.get("cat")! : "profitable";
  const all = await loadTrades();
  let rows = buildLeaderboard(all, tf);
  const key: Record<string, (r: (typeof rows)[number]) => number | null> = {
    buyers: (r) => r.buyVolumeUsd, sellers: (r) => r.sellVolumeUsd, volume: (r) => r.volumeUsd,
    profitable: (r) => (r.closedTrades ? r.realizedPnlUsd : null), roi: (r) => r.roi, consistent: (r) => r.consistency,
  };
  const k = key[cat];
  // Rankings never include wallets with insufficient data for that metric
  rows = rows.filter((r) => k(r) !== null && (cat === "buyers" || cat === "sellers" || cat === "volume" || !r.flags.includes("insufficient_history")));
  rows.sort((a, b) => (k(b) as number) - (k(a) as number));
  return Response.json({ tf, cat, rows: rows.slice(0, 100), totalTraders: new Set(all.map((t) => t.trader)).size, serverTime: Date.now() });
}
