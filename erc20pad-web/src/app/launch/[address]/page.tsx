"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { formatUnits, keccak256, parseUnits, toBytes } from "viem";
import { useAccount, useReadContracts, useSignMessage } from "wagmi";
import { devBuyAbi, factoryAbi, tokenAbi } from "@/lib/abi";
import { cfg, CHAIN_ID, MAX_DEV_BUY_TOKENS, START_FDV_USD, TOTAL_SUPPLY, explorerTx } from "@/lib/config";
import { friendlyError } from "@/lib/errors";
import { fmtNum } from "@/lib/format";
import { useApi, useTx } from "@/lib/hooks";
import { KEYS, readStore } from "@/lib/store";
import { LoadError } from "@/components/states";
import { TxStatus } from "@/components/TxStatus";
import { Addr, Badge, Button, ErrorBox, Field, Input, Notice, PageHeader, Panel, Skeleton } from "@/components/ui";
import type { Draft } from "../../create/page";

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function LaunchLifecycle() {
  const { address: token } = useParams<{ address: string }>();
  const t = token.toLowerCase() as `0x${string}`;
  const { address: me, chainId } = useAccount();
  const draft = useMemo(() => (typeof window === "undefined" ? undefined : readStore<Record<string, Draft>>(KEYS.drafts, {})[t]), [t]);
  const api = useApi<any>(`/api/tokens/${t}`, 8000);
  const reads = useReadContracts({
    contracts: [
      { address: cfg.factory, abi: factoryAbi, functionName: "launches", args: [t] },
      { address: cfg.devBuyController, abi: devBuyAbi, functionName: "info", args: [t] },
      { address: t, abi: tokenAbi, functionName: "tradingEnabled" },
      { address: t, abi: tokenAbi, functionName: "buyTaxBps" },
    ],
    query: { enabled: !!cfg.factory, refetchInterval: 6000 },
  });
  const launch = reads.data?.[0]?.result as readonly [string, string, string, string, string, number, bigint] | undefined;
  const devInfo = reads.data?.[1]?.result as readonly [string, string, number, bigint, bigint] | undefined;
  const buyBps = Number(reads.data?.[3]?.result ?? 0);
  const stage = launch?.[5] ?? 0;
  const creator = launch?.[0]?.toLowerCase();
  const isCreator = !!me && me.toLowerCase() === creator;

  const prices = useApi<{ ethUsd?: number }>("/api/prices", 30000);
  const ethUsd = prices.data?.ethUsd;
  const [devOn, setDevOn] = useState(draft?.devBuyOn ?? false);
  const [dev, setDev] = useState(draft?.devBuy ?? "");
  const [skip, setSkip] = useState(!(draft?.devBuyOn ?? false));
  const [slip, setSlip] = useState("100");
  const tx = useTx();
  const metaTx = useSignMessage();
  const [metaMsg, setMetaMsg] = useState("");

  const devN = Number(dev || 0) * (devOn ? 1 : 0);
  const startPriceUsd = START_FDV_USD / TOTAL_SUPPLY;
  const est = useMemo(() => (devN && ethUsd ? (devN * ethUsd) / startPriceUsd * (1 - buyBps / 10000) : 0), [devN, ethUsd, buyBps, startPriceUsd]);
  const devWei = (() => { try { return devOn && dev ? parseUnits(dev, 18) : BigInt(0); } catch { return BigInt(0); } })();
  const minDev = devWei > BigInt(0) ? (BigInt(Math.floor(est)) * BigInt(10) ** BigInt(18) * BigInt(10000 - Number(slip || 0))) / BigInt(10000) : BigInt(0);

  const init = async () => {
    if (!launch) return;
    const r = await tx.run("Initialize pool & open public trading", { address: cfg.factory!, abi: factoryAbi, functionName: "initializeLiquidity", args: [t, devWei, minDev, devWei === BigInt(0) && skip], value: devWei });
    if (r) {
      fetch("/api/indexer", { method: "POST" }).catch(() => {});
      reads.refetch();
    }
  };

  const publishMeta = async () => {
    if (!draft) return;
    const raw = { description: draft.description, website: draft.website, twitter: draft.twitter, telegram: draft.telegram, other: draft.other, logo: draft.logo };
    const message = `ERC20PAD token metadata\ntoken:${t}\npayload:${keccak256(toBytes(JSON.stringify(raw)))}`;
    setMetaMsg("");
    try {
      const signature = await metaTx.signMessageAsync({ message });
      const r = await fetch(`/api/tokens/${t}/metadata`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...raw, signature }) });
      setMetaMsg(r.ok ? "Metadata saved." : "The metadata could not be published. You can try again - your token is unaffected.");
      api.refetch();
    } catch (e) { setMetaMsg(friendlyError(e, "The signature was not completed, so nothing was published.")); }
  };

  const steps = [
    ["CREATED / DEPLOYED", stage >= 1, api.data?.token?.createdTx ? <a key="t" className="underline underline-offset-4" href={explorerTx(api.data.token.createdTx)} target="_blank" rel="noreferrer">tx {api.data.token.createdTx.slice(0, 10)}… ↗</a> : "verified on-chain via factory.launches()"],
    ["POOL_INITIALIZED", stage >= 2, "token-only ask position at the fixed $5k FDV, LP locked forever"],
    ["PUBLIC_TRADING_ACTIVE", stage >= 2, "anyone can buy & sell - independent of Dev Buy"],
    [`DEV_BUY: ${["—", "AVAILABLE", "COMPLETED", "SKIPPED"][devInfo?.[2] ?? 0]}`, (devInfo?.[2] ?? 0) >= 2, "optional, capped at 4% of supply, never gates trading"],
  ] as const;

  if (!cfg.factory) return <Panel><p className="text-[13px] text-muted">Launching is not configured in this environment.</p></Panel>;
  if (reads.isLoading) return <Skeleton className="h-80 w-full" />;
  if (reads.isError) return <LoadError error={reads.error} onRetry={() => reads.refetch()} what="launch status" />;
  if (!launch || stage === 0) return <Panel><ErrorBox>This address is not a launch of the configured TokenFactory.</ErrorBox></Panel>;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={`Launch · ${api.data?.view?.symbol ?? t.slice(0, 8)}`} sub={<span>Token <Addr a={t} n={6} /> · creator <Addr a={creator} n={6} />. Every stage below is read from the chain, not from the database.</span>} action={<div className="flex gap-2"><Link className="btn btn-sm" href={`/token/${t}`}>Token page</Link><Link className="btn btn-sm" href={`/launch/${t}/dev-buy`}>Dev Buy</Link></div>} />
      <Panel title="Lifecycle">
        <ol className="space-y-4">{steps.map(([k, done, d]) => <li key={k} className="flex gap-4"><span className={`mt-1.5 h-2.5 w-2.5 rounded-full ${done ? "bg-up" : "bg-line"}`} /><div><div className="mono text-[12.5px]">{k}</div><div className="text-[12px] text-muted">{d}</div></div></li>)}</ol>
        <p className="mt-4 text-[11.5px] text-faint">Launch is a multi-transaction flow, not atomic. DEV_BUY_COMPLETED / SKIPPED are not prerequisites for PUBLIC_TRADING_ACTIVE.</p>
      </Panel>

      {stage === 1 && (
        <Panel title="Transaction 2 · Open trading">
          {!isCreator ? <Notice>Only the creator wallet can open trading. Connect <Addr a={creator} n={6} />.</Notice> : (
            <div className="space-y-4">
              <div className="neu-inset p-3 text-[12px] text-muted">No liquidity deposit: the pool opens at the fixed <b className="text-fg">$5,000 FDV</b> with a token-only ask position. LP is locked forever.</div>
              <label className="flex items-center gap-3 text-[13px]"><input type="checkbox" checked={devOn} onChange={(e) => setDevOn(e.target.checked)} /> Dev Buy now (executes in the same tx, right after trading opens)</label>
              {devOn && <div className="grid gap-4 sm:grid-cols-2"><Field label="Dev Buy payment (ETH)"><Input inputMode="decimal" value={dev} onChange={(e) => setDev(e.target.value.replace(/[^0-9.]/g, ""))} /></Field><Field label="Slippage (bps)"><Input inputMode="numeric" value={slip} onChange={(e) => setSlip(e.target.value.replace(/\D/g, ""))} /></Field></div>}
              {devOn && <p className={`mono text-[12px] ${est > MAX_DEV_BUY_TOKENS ? "text-down" : "text-muted"}`}>≈ {ethUsd ? `${fmtNum(est, 0)} net tokens (${((est / TOTAL_SUPPLY) * 100).toFixed(3)}% of supply; cap 4%). Min ${fmtNum(Number(formatUnits(minDev, 18)), 0)}.` : "waiting for the ETH price…"}</p>}
              {!devOn && <label className="flex items-center gap-3 text-[13px]"><input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)} /> Record Dev Buy as skipped (you can leave it available instead)</label>}
              <div className="neu-inset p-3 text-[12px] text-muted">Total sent: <b className="mono text-fg">{formatUnits(devWei, 18)} ETH</b> + gas.</div>
              {chainId !== CHAIN_ID && <ErrorBox>Switch your wallet to Ethereum Sepolia.</ErrorBox>}
              <Button variant="primary" size="lg" className="w-full" disabled={chainId !== CHAIN_ID || est > MAX_DEV_BUY_TOKENS} loading={["awaiting_wallet", "submitted", "pending"].includes(tx.state.status)} onClick={init}>Open trading</Button>
              <TxStatus tx={tx.state} />
            </div>
          )}
        </Panel>
      )}
      {stage === 2 && <Panel title="Live"><Notice tone="up" title="Public trading is active">The pool is open and tradable by everyone. <Link href={`/trade?token=${t}`} className="underline underline-offset-4">Open the terminal</Link>.</Notice></Panel>}

      {isCreator && draft && !api.data?.metadata && (
        <Panel title="Token metadata">
          <p className="mb-4 text-[12.5px] text-muted">Publish name/description/links/logo. You sign a message (no gas, no transaction); the server verifies the signer is the on-chain creator.</p>
          {!api.data?.view && <p className="mb-3 text-[12px] text-warn">Indexer has not picked up this token yet - metadata can still be published; it attaches once indexed.</p>}
          <Button loading={metaTx.isPending} onClick={publishMeta}>Sign & publish metadata</Button>
          {metaMsg && <p className="mt-3 text-[12px] text-muted">{metaMsg}</p>}
        </Panel>
      )}
      <div className="flex items-center justify-between text-[12px] text-faint"><span>Status of indexer for this token: {api.data?.view ? <Badge tone="up">indexed</Badge> : <Badge tone="warn">not yet indexed</Badge>}</span><Button size="sm" onClick={() => { fetch("/api/indexer", { method: "POST" }).then(() => api.refetch()); }}>Refresh index</Button></div>
    </div>
  );
}
