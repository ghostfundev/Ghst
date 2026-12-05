"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { CopyConfig } from "@/components/AlertEngine";
import { Badge, Button, Empty, Field, Input, Notice, PageHeader, Panel, Select } from "@/components/ui";
import { fmtPct, fmtUsd, isAddr, pnlColor, short, timeAgo } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import { KEYS, useLocalStore, type Notice as N } from "@/lib/store";

/* eslint-disable @typescript-eslint/no-explicit-any */
const NEW = (leader: string): CopyConfig => ({ leader: leader.toLowerCase(), label: "", enabled: true, mode: "fixed", amount: 50, maxPerTokenUsd: 200, maxTotalUsd: 1000, maxTradeUsd: 100, dailyLossUsd: 100, maxSlippageBps: 100, minLiquidityUsd: 1000, minVolumeUsd: 100, sides: "buy", tokenFilter: [] });

function Inner() {
  const sp = useSearchParams();
  const [cfgs, setCfgs] = useLocalStore<CopyConfig[]>(KEYS.copy, []);
  const [notices] = useLocalStore<N[]>(KEYS.notices, []);
  const [input, setInput] = useState("");
  const lb = useApi<any>("/api/leaderboard?tf=all&cat=profitable", 60000);
  useEffect(() => { const l = sp.get("leader"); if (l && isAddr(l) && !cfgs.some((c) => c.leader === l.toLowerCase())) setCfgs([...cfgs, NEW(l)]); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [sp]);
  const follow = (a: string) => !cfgs.some((c) => c.leader === a.toLowerCase()) && setCfgs([...cfgs, NEW(a)]);
  const upd = (leader: string, patch: Partial<CopyConfig>) => setCfgs(cfgs.map((c) => (c.leader === leader ? { ...c, ...patch } : c)));
  const signals = notices.filter((n) => n.kind === "copy_signal");
  return (
    <div className="space-y-6">
      <PageHeader title="Copy trading" sub="Mode: watch-and-notify. Leader swaps are detected from indexed on-chain events and turned into signals; you review and sign each trade yourself." action={<Button variant="sell" disabled={!cfgs.some((c) => c.enabled)} onClick={() => setCfgs(cfgs.map((c) => ({ ...c, enabled: false })))}>Emergency stop (all)</Button>} />
      <Notice title="Why not automatic execution?" tone="warn">Automatic copy trading must sign transactions on your behalf. That requires a non-custodial smart account with session keys or a relayer holding delegated authority - infrastructure that has not been built or audited here. ERC20PAD will never ask for a seed phrase, never custody funds and never pretend to auto-execute. The safe functional alternative is implemented: real leader detection + notifications with a one-click deep link into the terminal. Your limits below are applied as signal filters now and are the spec for future guarded execution.</Notice>

      <Panel title="Discover traders (ranked by realized PnL)" pad={false}>
        {!lb.data?.rows?.length ? <Empty title="No ranked traders yet">Leaders appear once wallets have at least 3 indexed trades.</Empty> : (
          <table className="tbl"><thead><tr><th>Trader</th><th className="num">Realized PnL</th><th className="num">ROI</th><th className="num">Win rate</th><th className="num">Trades</th><th /></tr></thead><tbody>
            {lb.data.rows.slice(0, 10).map((r: any) => <tr key={r.address}><td><Link className="mono hover:underline" href={`/trader/${r.address}`}>{short(r.address, 5)}</Link></td><td className={`num ${pnlColor(r.realizedPnlUsd)}`}>{fmtUsd(r.realizedPnlUsd)}</td><td className="num">{r.roi === null ? "—" : fmtPct(r.roi * 100)}</td><td className="num">{r.winRate === null ? "—" : `${(r.winRate * 100).toFixed(0)}%`}</td><td className="num">{r.trades}</td><td><Button size="sm" disabled={cfgs.some((c) => c.leader === r.address)} onClick={() => follow(r.address)}>{cfgs.some((c) => c.leader === r.address) ? "Following" : "Follow"}</Button></td></tr>)}
          </tbody></table>
        )}
        <div className="flex gap-2 border-t border-line p-4"><Input placeholder="Follow any wallet 0x…" value={input} onChange={(e) => setInput(e.target.value)} /><Button disabled={!isAddr(input)} onClick={() => { follow(input); setInput(""); }}>Follow</Button></div>
      </Panel>

      <div className="space-y-4">
        {!cfgs.length ? <Panel><Empty title="Not following anyone">Follow a trader above to configure per-trader limits.</Empty></Panel> : cfgs.map((c) => (
          <Panel key={c.leader} title={<span>{c.label || short(c.leader, 6)} <Badge tone={c.enabled ? "up" : "neutral"}>{c.enabled ? "active" : "paused"}</Badge></span>} action={<div className="flex gap-2"><Button size="sm" onClick={() => upd(c.leader, { enabled: !c.enabled })}>{c.enabled ? "Pause" : "Resume"}</Button><Button size="sm" variant="ghost" onClick={() => setCfgs(cfgs.filter((x) => x.leader !== c.leader))}>Unfollow</Button></div>}>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Label"><Input value={c.label} onChange={(e) => upd(c.leader, { label: e.target.value })} /></Field>
              <Field label="Sizing"><Select value={c.mode} onChange={(e) => upd(c.leader, { mode: e.target.value as any })}><option value="fixed">Fixed amount ($)</option><option value="percent">% of leader trade</option></Select></Field>
              <Field label={c.mode === "fixed" ? "Amount $" : "Percent %"}><Input inputMode="decimal" value={c.amount} onChange={(e) => upd(c.leader, { amount: Number(e.target.value) || 0 })} /></Field>
              <Field label="Copy"><Select value={c.sides} onChange={(e) => upd(c.leader, { sides: e.target.value as any })}><option value="buy">Buys only</option><option value="both">Buys & sells</option></Select></Field>
              <Field label="Max per token $"><Input inputMode="decimal" value={c.maxPerTokenUsd} onChange={(e) => upd(c.leader, { maxPerTokenUsd: Number(e.target.value) || 0 })} /></Field>
              <Field label="Max overall exposure $"><Input inputMode="decimal" value={c.maxTotalUsd} onChange={(e) => upd(c.leader, { maxTotalUsd: Number(e.target.value) || 0 })} /></Field>
              <Field label="Max trade size $"><Input inputMode="decimal" value={c.maxTradeUsd} onChange={(e) => upd(c.leader, { maxTradeUsd: Number(e.target.value) || 0 })} /></Field>
              <Field label="Daily loss limit $"><Input inputMode="decimal" value={c.dailyLossUsd} onChange={(e) => upd(c.leader, { dailyLossUsd: Number(e.target.value) || 0 })} /></Field>
              <Field label="Max slippage (bps)"><Input inputMode="numeric" value={c.maxSlippageBps} onChange={(e) => upd(c.leader, { maxSlippageBps: Number(e.target.value) || 0 })} /></Field>
              <Field label="Min liquidity $"><Input inputMode="decimal" value={c.minLiquidityUsd} onChange={(e) => upd(c.leader, { minLiquidityUsd: Number(e.target.value) || 0 })} /></Field>
              <Field label="Min 24h volume $"><Input inputMode="decimal" value={c.minVolumeUsd} onChange={(e) => upd(c.leader, { minVolumeUsd: Number(e.target.value) || 0 })} /></Field>
              <Field label="Token allowlist (comma, empty = all)"><Input value={c.tokenFilter.join(",")} onChange={(e) => upd(c.leader, { tokenFilter: e.target.value.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean) })} /></Field>
            </div>
          </Panel>
        ))}
      </div>

      <Panel title="Signal / execution history" pad={false}>
        {!signals.length ? <Empty title="No signals yet">A signal is created only for a real indexed buy/sell swap by a followed wallet that passes your filters. Transfers, liquidity operations and other contract calls are never copied. There are no failed executions because nothing is executed automatically.</Empty> : (
          <ul className="divide-y divide-line">{signals.map((n) => <li key={n.id} className="flex items-center justify-between px-5 py-3 text-[12.5px]"><span>{n.title}<span className="mono ml-3 text-faint">{timeAgo(n.ts)}</span></span>{n.href && <Link className="btn btn-sm" href={n.href}>Review trade</Link>}</li>)}</ul>
        )}
      </Panel>
    </div>
  );
}

export default function CopyTrading() {
  return <Suspense><Inner /></Suspense>;
}
