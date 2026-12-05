"use client";
import Link from "next/link";
import { useState } from "react";
import { Addr, Button, Empty, Field, Input, Notice, PageHeader, Panel, Select, SkeletonRows } from "@/components/ui";
import { fmtNum, fmtPct, fmtUsd, isAddr, pnlColor, timeAgo } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import { DEFAULT_SETTINGS, KEYS, useLocalStore, type Settings } from "@/lib/store";
import type { TokenView } from "@/lib/queries";

/* eslint-disable @typescript-eslint/no-explicit-any */
function Row({ w, onRemove, onLabel }: { w: { address: string; label: string }; onRemove: () => void; onLabel: (l: string) => void }) {
  const { data } = useApi<any>(`/api/portfolio/${w.address}`, 30000);
  const T = data?.totals;
  return (
    <tr>
      <td><input className="field !h-8 !w-36" placeholder="label" value={w.label} onChange={(e) => onLabel(e.target.value)} /></td>
      <td><Link className="hover:underline" href={`/wallet/${w.address}`}><Addr a={w.address} link={false} /></Link></td>
      <td className={`num ${pnlColor(T?.realizedUsd)}`}>{T ? fmtUsd(T.realizedUsd) : "…"}</td>
      <td className={`num ${pnlColor(T?.unrealizedUsd)}`}>{T ? fmtUsd(T.unrealizedUsd) : "…"}</td>
      <td className="num">{T?.roi != null ? fmtPct(T.roi * 100) : "—"}</td>
      <td className="num">{T ? fmtUsd(T.volumeUsd) : "…"}</td>
      <td className="num">{data?.tradeCount ?? "…"}</td>
      <td><Button size="sm" variant="ghost" onClick={onRemove}>Remove</Button></td>
    </tr>
  );
}

export default function Wallets() {
  const [list, setList] = useLocalStore<{ address: string; label: string }[]>(KEYS.watchWallets, []);
  const [settings] = useLocalStore<Settings>(KEYS.settings, DEFAULT_SETTINGS);
  const [addr, setAddr] = useState("");
  const [label, setLabel] = useState("");
  const [tok, setTok] = useState("");
  const addrs = list.map((w) => w.address).join(",");
  const feed = useApi<any>(addrs ? `/api/trades?wallets=${addrs}&limit=40` : null, 15000);
  const all = useApi<any>("/api/trades?limit=200", 20000);
  const tokens = useApi<{ tokens: TokenView[] }>("/api/tokens", 30000);
  const early = useApi<any>(tok ? `/api/tokens/${tok}/trades?limit=200&order=asc` : null, 30000);
  const whales = (all.data?.trades ?? []).filter((t: any) => t.quoteUsd && t.quoteAmount * t.quoteUsd >= settings.largeTradeUsd);
  const firstBuyers = (() => {
    const seen = new Set<string>();
    const out: any[] = [];
    for (const t of early.data?.trades ?? []) if (t.side === "buy" && !t.isDevBuy && !seen.has(t.trader)) { seen.add(t.trader); out.push(t); if (out.length >= 15) break; }
    return out;
  })();
  return (
    <div className="space-y-6">
      <PageHeader title="Wallet tracker" sub="Track wallets and compare their real performance. Labels are yours alone and stored in this browser; ERC20PAD does not assign labels to wallets." />
      <Panel title="Add wallet">
        <div className="grid gap-3 md:grid-cols-[2fr_1fr_auto] md:items-end">
          <Field label="Address"><Input placeholder="0x…" value={addr} onChange={(e) => setAddr(e.target.value)} /></Field>
          <Field label="Label (private)"><Input value={label} onChange={(e) => setLabel(e.target.value)} /></Field>
          <Button variant="primary" disabled={!isAddr(addr) || list.some((w) => w.address === addr.toLowerCase())} onClick={() => { setList([...list, { address: addr.trim().toLowerCase(), label }]); setAddr(""); setLabel(""); }}>Track</Button>
        </div>
      </Panel>
      <Panel title="Performance comparison" pad={false}>
        {!list.length ? <Empty title="No tracked wallets">Add a wallet to compare realized/unrealized PnL, ROI and volume.</Empty> : (
          <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>Label</th><th>Wallet</th><th className="num">Realized</th><th className="num">Unrealized</th><th className="num">ROI</th><th className="num">Volume</th><th className="num">Trades</th><th /></tr></thead><tbody>
            {list.map((w) => <Row key={w.address} w={w} onRemove={() => setList(list.filter((x) => x.address !== w.address))} onLabel={(l) => setList(list.map((x) => (x.address === w.address ? { ...x, label: l } : x)))} />)}
          </tbody></table></div>
        )}
      </Panel>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Tracked wallet activity (buys & sells)" pad={false}>
          {feed.isLoading && addrs ? <SkeletonRows rows={3} /> : !feed.data?.trades?.length ? <Empty title="No activity">Only indexed swaps appear. Transfers and LP operations are not trades.</Empty> : <FeedTable rows={feed.data.trades} />}
        </Panel>
        <Panel title={`Whale activity (≥ ${fmtUsd(settings.largeTradeUsd)})`} pad={false}>
          {!whales.length ? <Empty title="No large swaps recently">Threshold is configurable in Settings.</Empty> : <FeedTable rows={whales.slice(0, 40)} />}
        </Panel>
      </div>
      <Panel title="Early buyer discovery">
        <Field label="Token"><Select value={tok} onChange={(e) => setTok(e.target.value)}><option value="">Select a token…</option>{(tokens.data?.tokens ?? []).map((t) => <option key={t.address} value={t.address}>{t.symbol} · {t.name}</option>)}</Select></Field>
        {tok && (!firstBuyers.length ? <p className="mt-4 text-[12.5px] text-faint">No public buys indexed yet (Dev Buy is excluded).</p> : <table className="tbl mt-4"><thead><tr><th>#</th><th>Wallet</th><th className="num">Tokens</th><th>When</th></tr></thead><tbody>{firstBuyers.map((t, i) => <tr key={t.id}><td className="mono text-faint">{i + 1}</td><td><Link className="hover:underline" href={`/wallet/${t.trader}`}><Addr a={t.trader} link={false} n={6} /></Link></td><td className="num">{fmtNum(t.tokenAmount, 2)}</td><td className="mono text-muted">{timeAgo(t.ts)}</td></tr>)}</tbody></table>)}
      </Panel>
      <Notice tone="neutral" title="Not available">Wallet interaction graphs are not implemented: they need full transaction-trace indexing, which this indexer does not perform. Holder concentration per token is on each token&apos;s Holders tab.</Notice>
    </div>
  );
}

function FeedTable({ rows }: { rows: any[] }) {
  return <div className="max-h-96 overflow-auto"><table className="tbl"><thead><tr><th>Wallet</th><th>Side</th><th>Token</th><th className="num">Value</th><th>When</th></tr></thead><tbody>{rows.map((t) => <tr key={t.id}><td><Link className="hover:underline" href={`/wallet/${t.trader}`}><Addr a={t.trader} link={false} /></Link></td><td className={t.side === "buy" ? "text-up" : "text-down"}>{t.side}</td><td><Link className="hover:underline" href={`/token/${t.token}`}>{t.symbol}</Link></td><td className="num">{t.quoteUsd ? fmtUsd(t.quoteAmount * t.quoteUsd) : "—"}</td><td className="mono text-muted">{timeAgo(t.ts)}</td></tr>)}</tbody></table></div>;
}
