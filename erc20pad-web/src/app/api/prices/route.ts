import { quoteUsd } from "@/lib/chain";
import { cfg } from "@/lib/config";

export const dynamic = "force-dynamic";

/** Live Chainlink USD prices read from the chain (never hardcoded). */
export async function GET() {
  const [eth, btc] = await Promise.all([quoteUsd(cfg.weth), cfg.wbtc ? quoteUsd(cfg.wbtc) : Promise.resolve({ usd: null, source: "unavailable" as const })]);
  return Response.json({ ethUsd: eth.usd, ethUpdatedAt: eth.updatedAt ?? null, btcUsd: btc.usd, usdc: 1, usdcSource: "stable peg assumption", serverTime: Date.now() });
}
