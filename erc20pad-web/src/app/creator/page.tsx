"use client";
import Link from "next/link";
import { useState } from "react";
import { formatUnits } from "viem";
import { useAccount } from "wagmi";
import { distributorAbi, tokenAbi } from "@/lib/abi";
import { explorerAddr, MAX_TAX_BPS } from "@/lib/config";
import { fmtNum, fmtUsd } from "@/lib/format";
import { useApi, useTx } from "@/lib/hooks";
import { TxStatus } from "@/components/TxStatus";
import { Addr, Badge, Button, Empty, Field, Input, Panel, PageHeader, Skeleton, Stat } from "@/components/ui";
import { ContractsBanner } from "@/components/status";
import type { TokenView } from "@/lib/queries";

/* eslint-disable @typescript-eslint/no-explicit-any */
const t18 = (x?: string) => (x ? fmtNum(Number(formatUnits(BigInt(x), 18)), 2) : "—");

function CreatorToken({ v }: { v: TokenView }) {
  const { data } = useApi<any>(`/api/tokens/${v.address}`, 10000);
  const tx = useTx();
  const [buy, setBuy] = useState("");
  const [sell, setSell] = useState("");
  const live = data?.live;
  const f = live?.fees;
  const dist = data?.token?.feeDistributor as `0x${string}` | undefined;
  const curBuy = live?.buyTaxBps ?? v.buyTaxBps, curSell = live?.sellTaxBps ?? v.sellTaxBps;
  const nb = buy === "" ? curBuy : Math.round(Number(buy) * 100), ns = sell === "" ? curSell : Math.round(Number(sell) * 100);
  const valid = nb <= curBuy && ns <= curSell && nb >= 0 && ns >= 0 && (nb !== curBuy || ns !== curSell);
  const refresh = () => { fetch("/api/indexer", { method: "POST" }); };
  return (
    <Panel title={<span>{v.symbol} · {v.name} <Badge tone={v.stage === "PUBLIC_TRADING_ACTIVE" ? "up" : "warn"}>{v.stage === "PUBLIC_TRADING_ACTIVE" ? "live" : "awaiting liquidity"}</Badge></span>} action={<div className="flex gap-2"><Link className="btn btn-sm" href={`/token/${v.address}`}>Token</Link><Link className="btn btn-sm" href={`/launch/${v.address}/dev-buy`}>Dev Buy</Link></div>}>
      <div className="grid grid-cols-2 gap-6 md:grid-cols-5">
        <Stat label="Price" value={v.priceUsd !== null ? `$${v.priceUsd.toPrecision(3)}` : "—"} />
        <Stat label="Liquidity" value={fmtUsd(v.liquidityUsd)} />
        <Stat label="Volume 24h / total" value={`${fmtUsd(v.volume24hUsd)}`} sub={`${fmtUsd(v.volumeTotalUsd)} total`} />
        <Stat label="Holders" value={v.holders || "—"} />
        <Stat label="Trades" value={v.tradesTotal} />
      </div>
      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <div className="neu-inset space-y-3 p-4">
          <div className="label">Fees (live from FeeDistributor)</div>
          {f ? <div className="grid grid-cols-2 gap-4"><Stat label="Creator withdrawable" value={t18(f.creatorAccrued)} /><Stat label="Awaiting distribution" value={t18(f.undistributed)} /><Stat label="Holder rewards paid in" value={t18(f.totalHolders)} /><Stat label="Burned" value={t18(f.totalBurned)} /></div> : <Skeleton className="h-16 w-full" />}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={!dist} onClick={async () => { (await tx.run("Distribute fees", { address: dist!, abi: distributorAbi, functionName: "distribute" })) && refresh(); }}>Distribute</Button>
            <Button size="sm" variant="primary" disabled={!dist || !f || f.creatorAccrued === "0"} onClick={async () => { (await tx.run("Withdraw creator fees", { address: dist!, abi: distributorAbi, functionName: "claimCreator" })) && refresh(); }}>Withdraw creator fees</Button>
          </div>
          <p className="text-[11px] text-faint">Fees are denominated in {v.symbol}. distribute() is permissionless; withdrawals pay only the creator wallet. Protocol share (10%) goes to the immutable treasury.</p>
        </div>
        <div className="neu-inset space-y-3 p-4">
          <div className="label">Tax configuration</div>
          <div className="mono text-[13px]">Buy {curBuy / 100}% · Sell {curSell / 100}% · cap {MAX_TAX_BPS / 100}%</div>
          <div className="grid grid-cols-2 gap-3"><Field label="New buy %"><Input inputMode="decimal" placeholder={String(curBuy / 100)} value={buy} onChange={(e) => setBuy(e.target.value.replace(/[^0-9.]/g, ""))} /></Field><Field label="New sell %"><Input inputMode="decimal" placeholder={String(curSell / 100)} value={sell} onChange={(e) => setSell(e.target.value.replace(/[^0-9.]/g, ""))} /></Field></div>
          <Button size="sm" disabled={!valid} onClick={async () => { (await tx.run("Reduce taxes", { address: v.address as `0x${string}`, abi: tokenAbi, functionName: "reduceTaxes", args: [nb, ns] })) && refresh(); }}>Lower taxes</Button>
          <p className="text-[11px] text-faint">The contract only allows lowering. Increases revert on-chain.</p>
        </div>
      </div>
      <TxStatus tx={tx.state} />
      <p className="mt-4 text-[11.5px] text-faint">Contracts: token <Addr a={v.address} /> · pool <Addr a={v.pair} /> · distributor {data?.token ? <a className="mono underline underline-offset-4" href={explorerAddr(data.token.feeDistributor)} target="_blank" rel="noreferrer">view ↗</a> : "…"} · LP locked in LiquidityManager.</p>
    </Panel>
  );
}

export default function Creator() {
  const { address } = useAccount();
  const { data, isLoading } = useApi<{ tokens: TokenView[] }>("/api/tokens", 15000);
  const mine = (data?.tokens ?? []).filter((t) => address && t.creator === address.toLowerCase());
  return (
    <div className="space-y-6">
      <PageHeader title="Creator dashboard" sub="Every figure is indexed from, or read live from, the chain. You can only do what the contracts allow: lower taxes, distribute fees, withdraw the creator allocation, use or skip the Dev Buy." />
      <ContractsBanner />
      {!address ? <Panel><Empty title="Connect the creator wallet" /></Panel> : isLoading ? <Skeleton className="h-64 w-full" /> : !mine.length ? <Panel><Empty title="No tokens launched from this wallet" action={<Link className="btn btn-primary" href="/create">Create a token</Link>}>Tokens launched but not yet indexed appear after the indexer catches up.</Empty></Panel> : mine.map((t) => <CreatorToken key={t.address} v={t} />)}
    </div>
  );
}
