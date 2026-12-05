import { createPublicClient, formatUnits, http } from "viem";
import { sepolia } from "viem/chains";
import { aggregatorAbi } from "./abi";
import { cfg, type Addr } from "./config";

/** Server-side Sepolia client. RPC is configurable via SEPOLIA_RPC_URL. */
export const serverClient = createPublicClient({
  chain: sepolia,
  transport: http(process.env.SEPOLIA_RPC_URL || cfg.rpcUrl, { retryCount: 3, retryDelay: 400, timeout: 20_000 }),
});

export interface UsdQuote {
  usd: number | null;
  source: "stable_peg" | "chainlink_at_block" | "chainlink_latest" | "chainlink_latest_estimate" | "unavailable";
  updatedAt?: number;
}

const cache = new Map<string, { at: number; v: { price: number; updatedAt: number } }>();

async function readFeed(feed: Addr, blockNumber?: bigint) {
  const key = `${feed}:${blockNumber ?? "latest"}`;
  const hit = cache.get(key);
  if (hit && (blockNumber || Date.now() - hit.at < 30_000)) return hit.v;
  const [dec, round] = await Promise.all([
    serverClient.readContract({ address: feed, abi: aggregatorAbi, functionName: "decimals", blockNumber }),
    serverClient.readContract({ address: feed, abi: aggregatorAbi, functionName: "latestRoundData", blockNumber }),
  ]);
  const answer = round[1];
  if (answer <= BigInt(0)) throw new Error("oracle returned non-positive price");
  const v = { price: Number(formatUnits(answer, Number(dec))), updatedAt: Number(round[3]) };
  cache.set(key, { at: Date.now(), v });
  if (cache.size > 2000) cache.delete(cache.keys().next().value as string);
  return v;
}

/** USD value of one unit of a quote asset. USDC is assumed to be $1 (stable peg - labelled as such). */
export async function quoteUsd(quote: string, blockNumber?: number): Promise<UsdQuote> {
  const q = quote.toLowerCase();
  if (q === cfg.usdc.toLowerCase()) return { usd: 1, source: "stable_peg" };
  const feed = q === cfg.weth.toLowerCase() ? cfg.ethUsdFeed : cfg.wbtc && q === cfg.wbtc ? cfg.btcUsdFeed : undefined;
  if (!feed) return { usd: null, source: "unavailable" };
  try {
    if (blockNumber !== undefined) {
      try {
        const r = await readFeed(feed, BigInt(blockNumber));
        return { usd: r.price, source: "chainlink_at_block", updatedAt: r.updatedAt };
      } catch {
        const r = await readFeed(feed);
        return { usd: r.price, source: "chainlink_latest_estimate", updatedAt: r.updatedAt };
      }
    }
    const r = await readFeed(feed);
    return { usd: r.price, source: "chainlink_latest", updatedAt: r.updatedAt };
  } catch {
    return { usd: null, source: "unavailable" };
  }
}
