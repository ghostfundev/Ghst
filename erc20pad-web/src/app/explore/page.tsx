"use client";
import { useMemo, useState } from "react";
import { IndexerBadge, ContractsBanner } from "@/components/status";
import { TokenTable } from "@/components/TokenTable";
import { Chips, Field, Input, PageHeader, Panel, Select, SkeletonRows } from "@/components/ui";
import { useApi } from "@/lib/hooks";
import type { TokenView } from "@/lib/queries";

const SECTIONS = [
  ["live", "Live launches"], ["recent", "Recently launched"], ["trending", "Trending"], ["new", "New pairs"], ["gainers", "Gainers"], ["losers", "Losers"],
  ["volume", "Highest volume"], ["liquidity", "Highest liquidity"], ["holders", "Most holders"], ["active", "Most active"], ["completed", "Completed launches"],
] as const;
type Sec = (typeof SECTIONS)[number][0];

export default function Explore() {
  const { data, isLoading } = useApi<{ tokens: TokenView[] }>("/api/tokens", 15000);
  const [sec, setSec] = useState<Sec>("live");
  const [q, setQ] = useState("");
  const [pair, setPair] = useState("");
  const [status, setStatus] = useState("");
  const [minLiq, setMinLiq] = useState("");
  const [minVol, setMinVol] = useState("");
  const [minHold, setMinHold] = useState("");
  const [maxAgeH, setMaxAgeH] = useState("");
  const [fdvMin, setFdvMin] = useState("");
  const [fdvMax, setFdvMax] = useState("");
  const [minChange, setMinChange] = useState("");

  const rows = useMemo(() => {
    let r = data?.tokens ?? [];
    const s = q.trim().toLowerCase();
    if (s) r = r.filter((t) => [t.name, t.symbol, t.address, t.creator].some((x) => x.toLowerCase().includes(s)));
    if (pair) r = r.filter((t) => t.quoteSymbol === pair);
    if (status) r = r.filter((t) => t.stage === status);
    const num = (v: string) => (v === "" ? null : Number(v));
    if (num(minLiq) !== null) r = r.filter((t) => (t.liquidityUsd ?? 0) >= num(minLiq)!);
    if (num(minVol) !== null) r = r.filter((t) => t.volume24hUsd >= num(minVol)!);
    if (num(minHold) !== null) r = r.filter((t) => t.holders >= num(minHold)!);
    if (num(maxAgeH) !== null) r = r.filter((t) => Date.now() - new Date(t.createdAt).getTime() <= num(maxAgeH)! * 3600e3);
    if (num(fdvMin) !== null) r = r.filter((t) => (t.fdvUsd ?? 0) >= num(fdvMin)!);
    if (num(fdvMax) !== null) r = r.filter((t) => t.fdvUsd !== null && t.fdvUsd <= num(fdvMax)!);
    if (num(minChange) !== null) r = r.filter((t) => (t.change24h ?? -Infinity) >= num(minChange)!);
    const by = (f: (t: TokenView) => number) => [...r].sort((a, b) => f(b) - f(a));
    switch (sec) {
      case "live": return r.filter((t) => t.stage === "PUBLIC_TRADING_ACTIVE");
      case "recent": return by((t) => +new Date(t.createdAt));
      case "new": return by((t) => +new Date(t.createdAt)).filter((t) => Date.now() - +new Date(t.createdAt) < 7 * 86400e3);
      case "trending": return by((t) => t.volume24hUsd).filter((t) => t.volume24hUsd > 0);
      case "gainers": return by((t) => t.change24h ?? -Infinity).filter((t) => (t.change24h ?? 0) > 0);
      case "losers": return by((t) => -(t.change24h ?? Infinity)).filter((t) => (t.change24h ?? 0) < 0);
      case "volume": return by((t) => t.volumeTotalUsd);
      case "liquidity": return by((t) => t.liquidityUsd ?? -1);
      case "holders": return by((t) => t.holders);
      case "active": return by((t) => t.trades24h);
      case "completed": return r.filter((t) => t.stage === "PUBLIC_TRADING_ACTIVE" && t.devBuyStatus !== "AVAILABLE");
    }
  }, [data, sec, q, pair, status, minLiq, minVol, minHold, maxAgeH, fdvMin, fdvMax, minChange]);

  return (
    <div>
      <PageHeader title="Explore" sub="Every row is an indexed launch with a real pool. Market cap is intentionally not shown: circulating supply cannot be verified on-chain for these tokens, so FDV (price × current supply) is used." action={<IndexerBadge />} />
      <ContractsBanner />
      <div className="mt-6 flex flex-wrap gap-2">
        <Chips items={SECTIONS.map(([id, label]) => ({ id, label }))} value={sec} onChange={setSec} />
      </div>
      <Panel className="mt-5">
        <div className="grid gap-3 md:grid-cols-4 lg:grid-cols-6">
          <div className="md:col-span-2"><Field label="Search"><Input placeholder="Name, symbol, contract or creator wallet" value={q} onChange={(e) => setQ(e.target.value)} /></Field></div>
          <Field label="Pair"><Select value={pair} onChange={(e) => setPair(e.target.value)}><option value="">Any</option><option>WETH</option><option>USDC</option><option>WBTC</option></Select></Field>
          <Field label="Launch status"><Select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Any</option><option value="PUBLIC_TRADING_ACTIVE">Trading live</option><option value="DEPLOYED">Deployed, no liquidity</option></Select></Field>
          <Field label="Min liquidity $"><Input inputMode="decimal" value={minLiq} onChange={(e) => setMinLiq(e.target.value)} /></Field>
          <Field label="Min 24h volume $"><Input inputMode="decimal" value={minVol} onChange={(e) => setMinVol(e.target.value)} /></Field>
          <Field label="Min holders"><Input inputMode="numeric" value={minHold} onChange={(e) => setMinHold(e.target.value)} /></Field>
          <Field label="Max age (hours)"><Input inputMode="numeric" value={maxAgeH} onChange={(e) => setMaxAgeH(e.target.value)} /></Field>
          <Field label="FDV min $"><Input inputMode="decimal" value={fdvMin} onChange={(e) => setFdvMin(e.target.value)} /></Field>
          <Field label="FDV max $"><Input inputMode="decimal" value={fdvMax} onChange={(e) => setFdvMax(e.target.value)} /></Field>
          <Field label="Min 24h change %"><Input inputMode="decimal" value={minChange} onChange={(e) => setMinChange(e.target.value)} /></Field>
        </div>
      </Panel>
      <Panel className="mt-5" pad={false} title={`${rows.length} token${rows.length === 1 ? "" : "s"}`}>
        {isLoading ? <SkeletonRows rows={6} /> : <TokenTable tokens={rows} empty="No token matches this section and these filters." />}
      </Panel>
    </div>
  );
}
