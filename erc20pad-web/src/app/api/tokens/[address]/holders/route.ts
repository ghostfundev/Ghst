import { holderBalances } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  const rows = await holderBalances(address.toLowerCase());
  const holders = rows
    .map((r) => ({ address: r.addr, balance: Number(BigInt(r.bal.split(".")[0])) / 1e18 }))
    .sort((a, b) => b.balance - a.balance);
  const sum = holders.reduce((s, h) => s + h.balance, 0);
  const top10 = holders.slice(0, 10).reduce((s, h) => s + h.balance, 0);
  return Response.json({
    holders: holders.slice(0, 200).map((h) => ({ ...h, pctOfHeld: sum ? (h.balance / sum) * 100 : 0 })),
    count: holders.length,
    top10Pct: sum ? (top10 / sum) * 100 : null,
    note: "Excludes the AMM pair, protocol contracts and burn addresses. Derived from indexed Transfer events.",
  });
}
