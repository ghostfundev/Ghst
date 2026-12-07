import { serverClient } from "@/lib/chain";
import { distributorAbi, tokenAbi, v3PoolAbi } from "@/lib/abi";
import { getTokenDetail } from "@/lib/queries";
import { indexerStatus } from "@/lib/indexer";

export const dynamic = "force-dynamic";

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function GET(_: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) return Response.json({ error: "invalid address" }, { status: 400 });
  const d = await getTokenDetail(address);
  if (!d) return Response.json({ error: "token not found in index" }, { status: 404 });
  const a = d.view.address as `0x${string}`;
  // Live on-chain read (source of truth). Falls back to indexed values when the RPC is unavailable.
  let live: any = null;
  try {
    const [buy, sell, trading, slot0, token0, dist] = await Promise.all([
      serverClient.readContract({ address: a, abi: tokenAbi, functionName: "buyTaxBps" }),
      serverClient.readContract({ address: a, abi: tokenAbi, functionName: "sellTaxBps" }),
      serverClient.readContract({ address: a, abi: tokenAbi, functionName: "tradingEnabled" }),
      serverClient.readContract({ address: d.view.pair as `0x${string}`, abi: v3PoolAbi, functionName: "slot0" }),
      serverClient.readContract({ address: d.view.pair as `0x${string}`, abi: v3PoolAbi, functionName: "token0" }),
      Promise.all(
        (["protocolAccrued", "creatorAccrued", "totalDistributed", "totalProtocol", "totalCreator", "totalBurned", "totalHolders", "undistributed"] as const).map((fn) =>
          serverClient.readContract({ address: d.token.feeDistributor as `0x${string}`, abi: distributorAbi, functionName: fn }),
        ),
      ),
    ]);
    // V3 has no reserves: expose constant-product-equivalent virtual reserves (1B tokens) at the pool price.
    const sq = slot0[0];
    let priceWad = (sq * sq * BigInt(10) ** BigInt(18)) >> BigInt(192);
    const t0 = (token0 as string).toLowerCase() === d.view.address;
    if (!t0 && priceWad > BigInt(0)) priceWad = (BigInt(10) ** BigInt(36)) / priceWad;
    live = {
      buyTaxBps: buy, sellTaxBps: sell, tradingEnabled: trading,
      reserveToken: (BigInt(10) ** BigInt(27)).toString(), reserveQuote: (priceWad * BigInt(10) ** BigInt(9)).toString(),
      sqrtPriceX96: sq.toString(), tick: Number(slot0[1]),
      fees: Object.fromEntries(["protocolAccrued", "creatorAccrued", "totalDistributed", "totalProtocol", "totalCreator", "totalBurned", "totalHolders", "undistributed"].map((k, i) => [k, dist[i].toString()])),
    };
  } catch {
    live = null;
  }
  return Response.json({ ...d, live, indexer: await indexerStatus(), serverTime: Date.now() });
}
