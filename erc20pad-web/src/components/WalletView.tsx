"use client";
import Link from "next/link";
import { erc20Abi, formatEther, formatUnits } from "viem";
import { useQuery } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";
import { cfg } from "@/lib/config";
import { fmtNum, fmtPct, fmtPrice, fmtUsd, pnlColor, timeAgo } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import { LoadError } from "./states";
import { LineChart } from "./charts";
import { Addr, Badge, Empty, Notice, Panel, Skeleton, SkeletonRows, Stat } from "./ui";

/* eslint-disable @typescript-eslint/no-explicit-any */
export function useChainBalances(address?: string) {
  const client = usePublicClient();
  return useQuery({
    queryKey: ["bal", address],
    enabled: !!address && !!client,
    refetchInterval: 20000,
    queryFn: async () => {
      const a = address as `0x${string}`;
      const eth = await client!.getBalance({ address: a });
      const read = async (t?: `0x${string}`, d = 18) => {
        if (!t) return null;
        try { return Number(formatUnits((await client!.readContract({ address: t, abi: erc20Abi, functionName: "balanceOf", args: [a] })) as bigint, d)); } catch { return null; }
      };
      return { eth: Number(formatEther(eth)), usdc: await read(cfg.usdc, 6), wbtc: await read(cfg.wbtc, 8) };
    },
  });
}

export function WalletBalances({ address }: { address: string }) {
  const b = useChainBalances(address);
  const prices = useApi<any>("/api/prices", 60000);
  const rows = [["ETH", b.data?.eth, prices.data?.ethUsd], ["USDC", b.data?.usdc, 1], ["WBTC", b.data?.wbtc, prices.data?.btcUsd]] as const;
  return (
    <Panel title="On-chain balances (live RPC)">
      {b.isLoading ? <Skeleton className="h-16 w-full" /> : (
        <div className="grid grid-cols-3 gap-5">
          {rows.map(([s, v, p]) => (
            <Stat key={s} label={s} value={v === null || v === undefined ? "n/a" : fmtNum(v, 5)} sub={v != null && p ? fmtUsd(v * p) : s === "WBTC" && !cfg.wbtc ? "no WBTC configured" : undefined} />
          ))}
        </div>
      )}
    </Panel>
  );
}

export function WalletView({ address, sections = ["totals", "positions", "series", "trades"], showBalances = true }: { address: string; sections?: string[]; showBalances?: boolean }) {
  const { data, isLoading, error, refetch } = useApi<any>(`/api/portfolio/${address}`, 20000);
  if (isLoading) return <div className="space-y-5"><Skeleton className="h-28 w-full" /><SkeletonRows /></div>;
  if (error) return <LoadError error={error} onRetry={() => refetch()} what="wallet analytics" />;
  if (!data) return <Panel><Empty title="No analytics for this wallet">Nothing has been indexed for this address yet.</Empty></Panel>;
  const T = data.totals;
  const open = data.positions.filter((p: any) => p.status === "open");
  const closed = data.positions.filter((p: any) => p.status === "closed");
  const alloc = open.filter((p: any) => p.valueUsd).map((p: any) => ({ s: p.symbol, v: p.valueUsd as number }));
  const totalAlloc = alloc.reduce((s: number, a: any) => s + a.v, 0);
  const has = (s: string) => sections.includes(s);
  return (
    <div className="space-y-5">
      {data.ens && <div className="mono text-[13px] text-muted">ENS: {data.ens}</div>}
      {data.flags.length > 0 && <Notice title="Incomplete or estimated data">{data.flags.map((f: string) => <div key={f} className="mono mt-1 text-[11.5px]">• {f}</div>)}</Notice>}
      {showBalances && <WalletBalances address={address} />}
      {has("totals") && (
        <Panel>
          <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
            <Stat label="Realized PnL" value={fmtUsd(T.realizedUsd)} tone={pnlColor(T.realizedUsd)} sub="FIFO, closed sells" />
            <Stat label="Unrealized PnL" value={fmtUsd(T.unrealizedUsd)} tone={pnlColor(T.unrealizedUsd)} sub="vs live pool price" />
            <Stat label="Total PnL" value={fmtUsd(T.totalPnlUsd)} tone={pnlColor(T.totalPnlUsd)} sub={`ROI ${T.roi === null ? "—" : fmtPct(T.roi * 100)}`} />
            <Stat label="Token holdings" value={fmtUsd(T.holdingsValueUsd)} sub="on-chain balances × pool price" />
            <Stat label="Bought" value={fmtUsd(T.boughtUsd)} sub={`${T.buyCount} buys`} />
            <Stat label="Sold" value={fmtUsd(T.soldUsd)} sub={`${T.sellCount} sells`} />
            <Stat label="Win rate" value={T.winRate === null ? "—" : `${(T.winRate * 100).toFixed(0)}%`} sub={`${T.closedTrades} closed lots`} />
            <Stat label="Gas (separate)" value={`${T.gasEth.toFixed(5)} ETH`} sub={T.gasUsdEstimate ? `≈ ${fmtUsd(T.gasUsdEstimate)} est.` : undefined} />
          </div>
        </Panel>
      )}
      {has("series") && <Panel title="Cumulative realized PnL (USD)"><LineChart series={data.series} /></Panel>}
      {has("allocation") && (
        <Panel title="Portfolio allocation (open positions)">
          {totalAlloc ? <div className="space-y-3">{alloc.map((a: any) => <div key={a.s}><div className="mb-1 flex justify-between text-[12.5px]"><span>{a.s}</span><span className="mono">{((a.v / totalAlloc) * 100).toFixed(1)}% · {fmtUsd(a.v)}</span></div><div className="h-1.5 rounded-full bg-line"><div className="h-1.5 rounded-full bg-fg/70" style={{ width: `${(a.v / totalAlloc) * 100}%` }} /></div></div>)}</div> : <p className="text-[12.5px] text-faint">No open priced positions.</p>}
        </Panel>
      )}
      {has("positions") && (
        <>
          <Panel title={`Open positions · ${open.length}`} pad={false}>
            {!open.length ? <Empty title="No open positions">Positions come from indexed swaps of ERC20PAD tokens only.</Empty> : <PositionTable rows={open} />}
          </Panel>
          {has("closed") && <Panel title={`Closed positions · ${closed.length}`} pad={false}>{!closed.length ? <Empty title="No closed positions" /> : <PositionTable rows={closed} />}</Panel>}
        </>
      )}
      {has("bestworst") && (
        <div className="grid gap-5 md:grid-cols-2">
          {[["Best trades", data.best], ["Worst trades", data.worst]].map(([t, rows]: any) => (
            <Panel key={t} title={t} pad={false}>
              {!rows.length ? <Empty title="No closed trades" /> : <table className="tbl"><thead><tr><th>Token</th><th className="num">PnL</th><th className="num">ROI</th><th>When</th></tr></thead><tbody>{rows.map((c: any) => <tr key={c.txHash + c.token}><td><Link className="mono text-muted hover:text-fg" href={`/token/${c.token}`}>{c.token.slice(0, 8)}…</Link></td><td className={`num ${pnlColor(c.pnlUsd)}`}>{fmtUsd(c.pnlUsd)}</td><td className="num">{fmtPct(c.roi * 100)}</td><td className="mono text-muted">{timeAgo(c.ts)}</td></tr>)}</tbody></table>}
            </Panel>
          ))}
        </div>
      )}
      {has("accumulation") && (
        <Panel title="Accumulation / distribution (7 days, swap flow)" pad={false}>
          {!data.accumulation.length ? <Empty title="No swap activity in 7 days" /> : <table className="tbl"><thead><tr><th>Token</th><th className="num">Net tokens</th><th>Signal</th></tr></thead><tbody>{data.accumulation.map((a: any) => <tr key={a.token}><td><Link className="hover:underline" href={`/token/${a.token}`}>{a.symbol}</Link></td><td className="num">{fmtNum(a.netTokens7d, 2)}</td><td><Badge tone={a.signal === "accumulating" ? "up" : a.signal === "distributing" ? "down" : "neutral"}>{a.signal}</Badge></td></tr>)}</tbody></table>}
        </Panel>
      )}
      {has("favorites") && data.favorites.length > 0 && <Panel title="Favourite tokens (by trade count)"><div className="flex flex-wrap gap-2">{data.favorites.map((f: any) => <Link key={f.token} className="btn btn-sm" href={`/token/${f.token}`}>{f.symbol} · {f.trades}</Link>)}</div></Panel>}
      {has("trades") && (
        <Panel title="Trade history" pad={false}>
          {!data.recent.length ? <Empty title="No indexed swaps for this wallet" /> : <div className="max-h-[480px] overflow-auto"><table className="tbl"><thead><tr><th>Side</th><th>Token</th><th className="num">Tokens</th><th className="num">Price</th><th className="num">Value</th><th>When</th></tr></thead><tbody>{data.recent.map((t: any) => <tr key={t.txHash + t.logIndex}><td className={t.side === "buy" ? "text-up" : "text-down"}>{t.side}{t.isDevBuy ? " · dev buy" : ""}</td><td><Link className="hover:underline" href={`/token/${t.token}`}>{t.symbol}</Link></td><td className="num">{fmtNum(t.tokenAmount, 2)}</td><td className="num">{t.quoteUsd ? fmtPrice(t.price * t.quoteUsd) : "—"}</td><td className="num">{t.quoteUsd ? fmtUsd(t.quoteAmount * t.quoteUsd) : "—"}</td><td className="mono text-muted">{timeAgo(t.ts)}</td></tr>)}</tbody></table></div>}
        </Panel>
      )}
      {has("created") && data.created.length > 0 && <Panel title="Tokens created"><div className="flex flex-wrap gap-2">{data.created.map((c: any) => <Link key={c.address} href={`/token/${c.address}`} className="btn btn-sm">{c.symbol}</Link>)}</div></Panel>}
    </div>
  );
}

function PositionTable({ rows }: { rows: any[] }) {
  return (
    <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>Token</th><th className="num">Held (ledger)</th><th className="num">Avg entry</th><th className="num">Cost basis</th><th className="num">Value</th><th className="num">Realized</th><th className="num">Unrealized</th><th>Data</th></tr></thead><tbody>
      {rows.map((p) => (
        <tr key={p.token}>
          <td><Link className="font-medium hover:underline" href={`/token/${p.token}`}>{p.symbol}</Link></td>
          <td className="num">{fmtNum(p.qtyHeld, 2)}</td><td className="num">{p.avgEntryUsd ? fmtPrice(p.avgEntryUsd) : "—"}</td><td className="num">{fmtUsd(p.costBasisUsd)}</td><td className="num">{fmtUsd(p.valueUsd)}</td>
          <td className={`num ${pnlColor(p.realizedUsd)}`}>{fmtUsd(p.realizedUsd)}</td><td className={`num ${pnlColor(p.unrealizedUsd)}`}>{fmtUsd(p.unrealizedUsd)}</td>
          <td>{p.ledgerComplete ? <Badge tone="up">complete</Badge> : <Badge tone="warn">incomplete</Badge>}</td>
        </tr>
      ))}
    </tbody></table></div>
  );
}

export function AddrLink({ a }: { a: string }) {
  return <Addr a={a} />;
}
