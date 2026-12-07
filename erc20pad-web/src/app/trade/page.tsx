"use client";
import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { TVChart } from "@/components/charts";
import { ContractsBanner } from "@/components/status";
import { TradePanel } from "@/components/TradePanel";
import { Addr, Empty, Field, PageHeader, Panel, Select, Skeleton } from "@/components/ui";
import { fmtNum, fmtUsd, timeAgo } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { TokenView } from "@/lib/queries";

function Terminal() {
  const sp = useSearchParams();
  const router = useRouter();
  const list = useApi<{ tokens: TokenView[] }>("/api/tokens", 20000);
  const [search, setSearch] = useState("");
  const tokens = list.data?.tokens ?? [];
  const token = (sp.get("token") || tokens.find((t) => t.stage === "PUBLIC_TRADING_ACTIVE")?.address || "").toLowerCase();
  const view = tokens.find((t) => t.address === token);
  const trades = useApi<any>(token ? `/api/tokens/${token}/trades?limit=25` : null, 6000); // eslint-disable-line @typescript-eslint/no-explicit-any
  const filtered = useMemo(() => tokens.filter((t) => !search || (t.symbol + t.name + t.address).toLowerCase().includes(search.toLowerCase())), [tokens, search]);

  if (list.isLoading) return <Skeleton className="h-96 w-full" />;
  if (!tokens.length) return <><ContractsBanner /><Panel><Empty title="No tradable tokens yet">Launch a token or wait for the indexer to pick up launches from the chain.</Empty></Panel></>;
  return (
    <div className="space-y-5">
      <PageHeader title="Trade terminal" sub="Chart and order panel share one pool context: the token's single Uniswap V3 launch pool." />
      <ContractsBanner />
      <Panel>
        <div className="grid items-end gap-3 md:grid-cols-[1fr_2fr_auto]">
          <Field label="Find token"><input className="field" placeholder="Search name / symbol / address" value={search} onChange={(e) => setSearch(e.target.value)} /></Field>
          <Field label="Token / pair">
            <Select value={token} onChange={(e) => router.replace(`/trade?token=${e.target.value}`)}>
              {filtered.map((t) => <option key={t.address} value={t.address}>{t.symbol}/{t.quoteSymbol} · {t.name}{t.stage !== "PUBLIC_TRADING_ACTIVE" ? " (not live)" : ""}</option>)}
            </Select>
          </Field>
          {view && <div className="mono pb-2 text-[12px] text-muted">pool <Addr a={view.pair} /></div>}
        </div>
      </Panel>
      {view && (
        <div className="grid gap-5 xl:grid-cols-[1fr_390px]">
          <div className="space-y-5">
            <Panel title={`${view.symbol} / ${view.quoteSymbol} · pool ${view.pair.slice(0, 8)}…`}>
              <div className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-4">
                <div><div className="label">Price</div><div className="mono text-[18px]">{view.priceUsd !== null ? `$${view.priceUsd.toPrecision(4)}` : "—"}</div></div>
                <div><div className="label">24h volume</div><div className="mono text-[18px]">{fmtUsd(view.volume24hUsd)}</div></div>
                <div><div className="label">Liquidity</div><div className="mono text-[18px]">{fmtUsd(view.liquidityUsd)}</div></div>
                <div><div className="label">FDV</div><div className="mono text-[18px]">{fmtUsd(view.fdvUsd)}</div></div>
              </div>
              <TVChart token={view.address} name={`${view.symbol}/${view.quoteSymbol}`} />
            </Panel>
            <Panel title="Recent swaps" pad={false}>
              <div className="max-h-80 overflow-auto">
                <table className="tbl">
                  <thead><tr><th>Side</th><th className="num">Tokens</th><th className="num">Quote</th><th className="num">Price</th><th>Trader</th><th>Time</th></tr></thead>
                  <tbody>
                    {(trades.data?.trades ?? []).map((t: any) => ( // eslint-disable-line @typescript-eslint/no-explicit-any
                      <tr key={t.id}>
                        <td className={t.side === "buy" ? "text-up" : "text-down"}>{t.side}{t.isDevBuy ? " · dev buy" : ""}</td>
                        <td className="num">{fmtNum(t.tokenAmount, 2)}</td><td className="num">{fmtNum(t.quoteAmount, 5)} {view.quoteSymbol}</td>
                        <td className="num">{t.quoteUsd ? `$${(t.price * t.quoteUsd).toPrecision(3)}` : "—"}</td>
                        <td><Addr a={t.trader} /></td><td className="mono text-muted">{timeAgo(t.ts)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!trades.data?.trades?.length && <p className="px-5 py-8 text-center text-[12.5px] text-faint">No swaps indexed for this pool yet.</p>}
              </div>
            </Panel>
          </div>
          <TradePanel key={view.address} token={view.address} initialSide={sp.get("side") === "sell" ? "sell" : "buy"} />
        </div>
      )}
    </div>
  );
}

export default function TradePage() {
  return <Suspense fallback={<Skeleton className="h-96 w-full" />}><Terminal /></Suspense>;
}
