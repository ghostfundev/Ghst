"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { erc20Abi, formatUnits, parseUnits } from "viem";
import { useAccount, useReadContracts } from "wagmi";
import { devBuyAbi, factoryAbi } from "@/lib/abi";
import { cfg, CHAIN_ID, explorerTx, MAX_DEV_BUY_TOKENS, quoteByAddress, TOTAL_SUPPLY } from "@/lib/config";
import { fmtNum, timeAgo } from "@/lib/format";
import { useApi, useTx } from "@/lib/hooks";
import { LoadError } from "@/components/states";
import { TxStatus } from "@/components/TxStatus";
import { Addr, Badge, Button, ErrorBox, Field, Input, Notice, PageHeader, Panel, Skeleton } from "@/components/ui";

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function DevBuyPage() {
  const { address } = useParams<{ address: string }>();
  const t = address.toLowerCase() as `0x${string}`;
  const { address: me, chainId } = useAccount();
  const api = useApi<any>(`/api/tokens/${t}`, 8000);
  const reads = useReadContracts({ contracts: [{ address: cfg.devBuyController, abi: devBuyAbi, functionName: "info", args: [t] }, { address: cfg.factory, abi: factoryAbi, functionName: "launches", args: [t] }], query: { enabled: !!cfg.devBuyController, refetchInterval: 6000 } });
  const info = reads.data?.[0]?.result as readonly [string, string, number, bigint, bigint] | undefined;
  const launch = reads.data?.[1]?.result as readonly [string, string, string, string, string, number, bigint] | undefined;
  const status = ["NONE", "AVAILABLE", "COMPLETED", "SKIPPED"][info?.[2] ?? 0];
  const isCreator = !!me && !!info && me.toLowerCase() === info[0].toLowerCase();
  const quote = quoteByAddress(info?.[1]);
  const qDec = quote?.decimals ?? 18;
  const isEth = info?.[1]?.toLowerCase() === cfg.weth;
  const [amt, setAmt] = useState("");
  const [slip, setSlip] = useState("100");
  const tx = useTx();
  const live = api.data?.live;
  const buyBps = live?.buyTaxBps ?? api.data?.view?.buyTaxBps ?? 0;

  const wei = (() => { try { return amt ? parseUnits(amt, qDec) : BigInt(0); } catch { return BigInt(0); } })();
  const est = useMemo(() => {
    if (!live || !wei) return BigInt(0);
    const rT = BigInt(live.reserveToken), rQ = BigInt(live.reserveQuote);
    if (!rT || !rQ) return BigInt(0);
    const gross = (wei * BigInt(997) * rT) / (rQ * BigInt(1000) + wei * BigInt(997));
    return gross - (gross * BigInt(buyBps)) / BigInt(10000);
  }, [live, wei, buyBps]);
  const estN = Number(formatUnits(est, 18));
  const minOut = (est * BigInt(10000 - Number(slip || 0))) / BigInt(10000);

  const allow = useReadContracts({ contracts: me && info ? [{ address: info[1] as `0x${string}`, abi: erc20Abi, functionName: "allowance", args: [me, cfg.devBuyController!] }] : [], query: { enabled: !!me && !!info && !isEth, refetchInterval: 6000 } });
  const needApprove = !isEth && wei > ((allow.data?.[0]?.result as bigint | undefined) ?? BigInt(0));

  const buy = async () => {
    if (!info) return;
    if (needApprove) { const r = await tx.run(`Approve ${quote?.symbol}`, { address: info[1] as `0x${string}`, abi: erc20Abi, functionName: "approve", args: [cfg.devBuyController!, wei] }); if (r) allow.refetch(); return; }
    const r = await tx.run("Dev Buy", { address: cfg.devBuyController!, abi: devBuyAbi, functionName: "devBuy", args: [t, wei, minOut], value: isEth ? wei : BigInt(0) });
    if (r) { fetch("/api/indexer", { method: "POST" }); reads.refetch(); }
  };
  const skip = async () => { const r = await tx.run("Skip Dev Buy", { address: cfg.devBuyController!, abi: devBuyAbi, functionName: "skipDevBuy", args: [t] }); if (r) { fetch("/api/indexer", { method: "POST" }); reads.refetch(); } };

  if (!cfg.devBuyController) return <Panel><p className="text-[13px] text-muted">Dev Buy is not configured in this environment.</p></Panel>;
  if (reads.isLoading) return <Skeleton className="h-72 w-full" />;
  if (reads.isError) return <LoadError error={reads.error} onRetry={() => reads.refetch()} what="Dev Buy status" />;
  if (!info || info[2] === 0) return <Panel><ErrorBox>This token is not a launch handled by the Dev Buy controller.</ErrorBox></Panel>;
  const tradingOpen = launch?.[5] === 2;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Dev Buy" sub={<span>Optional initial purchase for the creator of <Addr a={t} n={6} />, capped at {MAX_DEV_BUY_TOKENS.toLocaleString()} tokens (4% of supply) of net tokens received. It executes as a real swap through the Uniswap V2 pool and is taxed like any buy.</span>} action={<Link className="btn btn-sm" href={`/launch/${t}`}>Lifecycle</Link>} />
      <Notice tone="up" title="This is not a trading lock">Public users can buy and sell as soon as liquidity exists. The 4% cap applies only to this designated Dev Buy - not to public buyers, wallets or transfers. Any later purchase by the creator wallet through the router is an ordinary trade and is never labelled Dev Buy.</Notice>
      <Panel title="Status">
        <div className="grid grid-cols-2 gap-5 text-[13px] md:grid-cols-4">
          <div><div className="label">State</div><div className="mt-1.5"><Badge tone={status === "COMPLETED" ? "up" : status === "AVAILABLE" ? "warn" : "neutral"}>{status}</Badge></div></div>
          <div><div className="label">Tokens bought</div><div className="mono mt-1.5">{fmtNum(Number(formatUnits(info[3], 18)), 2)}</div></div>
          <div><div className="label">Quote spent</div><div className="mono mt-1.5">{formatUnits(info[4], qDec)} {quote?.symbol}</div></div>
          <div><div className="label">Public trading</div><div className="mt-1.5"><Badge tone={tradingOpen ? "up" : "warn"}>{tradingOpen ? "active" : "awaiting liquidity"}</Badge></div></div>
        </div>
        {api.data?.devBuys?.length > 0 && <table className="tbl mt-5"><thead><tr><th>Event</th><th>Tx</th><th>When</th></tr></thead><tbody>{api.data.devBuys.map((d: any) => <tr key={d.id}><td>{d.kind}</td><td><a className="mono text-muted hover:text-fg" href={explorerTx(d.txHash)} target="_blank" rel="noreferrer">{d.txHash.slice(0, 12)}… ↗</a></td><td className="mono text-muted">{timeAgo(d.ts)}</td></tr>)}</tbody></table>}
      </Panel>
      {status === "AVAILABLE" && (
        <Panel title="Execute or skip">
          {!isCreator ? <Notice>Only the creator wallet can use or skip the Dev Buy.</Notice> : !tradingOpen ? <Notice>Initialise liquidity first (public trading opens at that moment). You can include the Dev Buy in that transaction.</Notice> : (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2"><Field label={`Pay (${isEth ? "ETH" : quote?.symbol})`}><Input inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^0-9.]/g, ""))} /></Field><Field label="Slippage (bps)"><Input value={slip} onChange={(e) => setSlip(e.target.value.replace(/\D/g, ""))} /></Field></div>
              <p className={`mono text-[12px] ${estN > MAX_DEV_BUY_TOKENS ? "text-down" : "text-muted"}`}>≈ {fmtNum(estN, 0)} net tokens ({((estN / TOTAL_SUPPLY) * 100).toFixed(3)}% of supply, cap 4%) at the current pool price.</p>
              {chainId !== CHAIN_ID && <ErrorBox>Switch your wallet to Ethereum Sepolia.</ErrorBox>}
              <div className="flex gap-3">
                <Button variant="primary" className="flex-1" disabled={!wei || chainId !== CHAIN_ID || estN > MAX_DEV_BUY_TOKENS} onClick={buy} loading={["awaiting_wallet", "submitted", "pending"].includes(tx.state.status)}>{needApprove ? `Approve ${quote?.symbol}` : "Execute Dev Buy"}</Button>
                <Button onClick={skip}>Skip Dev Buy</Button>
              </div>
              <TxStatus tx={tx.state} />
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
