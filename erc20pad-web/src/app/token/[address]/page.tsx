"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { formatUnits } from "viem";
import { useAccount } from "wagmi";
import { TVChart } from "@/components/charts";
import { LoadError } from "@/components/states";
import { WatchStar } from "@/components/TokenTable";
import { TradePanel } from "@/components/TradePanel";
import { Addr, Badge, Chips, DataStatus, Empty, Notice, Panel, Skeleton, SkeletonRows, Stat, TokenLogo } from "@/components/ui";
import { explorerAddr, explorerTx, MAX_DEV_BUY_TOKENS, PROTOCOL_BPS, TOTAL_SUPPLY } from "@/lib/config";
import { fmtNum, fmtPct, fmtPrice, fmtUsd, pnlColor, timeAgo } from "@/lib/format";
import { useApi } from "@/lib/hooks";

/* eslint-disable @typescript-eslint/no-explicit-any */
const TABS = [["overview", "Overview"], ["trade", "Trade"], ["chart", "Chart"], ["holders", "Holders"], ["transactions", "Transactions"], ["tokenomics", "Tokenomics"], ["launch", "Launch information"]] as const;
type Tab = (typeof TABS)[number][0];

export default function TokenPage() {
  const { address } = useParams<{ address: string }>();
  const { address: me } = useAccount();
  const [tab, setTab] = useState<Tab>("overview");
  const { data, isLoading, error, refetch } = useApi<any>(`/api/tokens/${address}`, 10000);
  if (isLoading) return <div className="space-y-4"><Skeleton className="h-20 w-full" /><Skeleton className="h-96 w-full" /></div>;
  if (error) return <LoadError error={error} onRetry={() => refetch()} what="this token" />;
  if (!data?.view) return <Panel><Empty title="Token not found">Only tokens launched through the ERC20PAD factory and indexed from the chain appear here.</Empty></Panel>;
  const v = data.view, meta = data.metadata, live = data.live;
  const isCreator = me?.toLowerCase() === v.creator;
  const buy = (live?.buyTaxBps ?? v.buyTaxBps) / 100, sell = (live?.sellTaxBps ?? v.sellTaxBps) / 100;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <TokenLogo logo={v.logo} symbol={v.symbol} size={56} />
          <div>
            <h1 className="flex flex-wrap items-center gap-3 text-[24px] font-semibold tracking-tight">{v.name} <span className="mono text-muted">${v.symbol}</span> <WatchStar token={v.address} /></h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-muted">
              <span className="mono"><Addr a={v.address} n={6} /></span>
              <Badge tone={v.stage === "PUBLIC_TRADING_ACTIVE" ? "up" : "warn"}>{v.stage === "PUBLIC_TRADING_ACTIVE" ? "trading live" : "awaiting liquidity"}</Badge>
              <DataStatus kind={live ? "live" : "indexed"} />
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          {isCreator && <Link href={`/launch/${v.address}`} className="btn btn-sm">Creator lifecycle</Link>}
          <Link href={`/trade?token=${v.address}`} className="btn btn-sm btn-primary">Open terminal</Link>
        </div>
      </div>

      <div className="overflow-x-auto"><Chips items={TABS.map(([id, label]) => ({ id, label }))} value={tab} onChange={setTab} /></div>

      {tab === "overview" && (
        <div className="grid gap-5 lg:grid-cols-3">
          <Panel className="lg:col-span-2">
            <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
              <Stat label="Price" value={fmtPrice(v.priceUsd)} sub={v.priceSource} />
              <Stat label="24h change" value={fmtPct(v.change24h)} tone={pnlColor(v.change24h)} />
              <Stat label="FDV" value={fmtUsd(v.fdvUsd)} sub="price × current supply" />
              <Stat label="Market cap" value="—" sub="unavailable: circulating supply not verifiable" />
              <Stat label="Liquidity" value={fmtUsd(v.liquidityUsd)} sub={v.quoteReserve !== null ? `${fmtNum(v.quoteReserve, 4)} ${v.quoteSymbol} × 2` : "no pool reserves"} />
              <Stat label="Volume 24h" value={fmtUsd(v.volume24hUsd)} sub={`${v.trades24h} trades`} />
              <Stat label="Holders" value={v.holders || "—"} sub="excl. pool & protocol" />
              <Stat label="Buy / sell tax" value={`${buy}% / ${sell}%`} sub={live ? "read live from contract" : "indexed"} />
            </div>
            {v.priceUsd === null && <div className="mt-5"><Notice>No price yet: the pool has no initialised reserves or the quote-asset USD price is unavailable.</Notice></div>}
          </Panel>
          <Panel title="Details">
            <dl className="space-y-3 text-[12.5px]">
              {[["Contract", <Addr key="a" a={v.address} n={6} />], ["Pool (Uniswap V2)", <Addr key="p" a={v.pair} n={6} />], ["Quote asset", `${v.quoteSymbol}`], ["Creator", <Addr key="c" a={v.creator} n={6} />], ["Launched", new Date(v.createdAt).toUTCString()], ["Price & chart source", "Pool " + v.pair.slice(0, 8) + "… only"]].map(([k, val]: any) => (
                <div key={k} className="flex justify-between gap-4"><dt className="text-faint">{k}</dt><dd className="mono text-right">{val}</dd></div>
              ))}
            </dl>
            {meta && (
              <div className="mt-5 border-t border-line pt-4 text-[12.5px]">
                {meta.description && <p className="mb-3 leading-relaxed text-muted">{meta.description}</p>}
                <div className="flex flex-wrap gap-2">{[["Website", meta.website], ["X", meta.twitter], ["Telegram", meta.telegram], ["Link", meta.other]].filter(([, u]) => u).map(([l, u]: any) => <a key={l} className="btn btn-sm" href={u} target="_blank" rel="noreferrer noopener">{l} ↗</a>)}</div>
                <p className="mt-3 text-[11px] text-faint">Creator-supplied, off-chain, signature-verified. Not endorsed by ERC20PAD.</p>
              </div>
            )}
          </Panel>
          <Panel title="Dev Buy" className="lg:col-span-3">
            <p className="mb-3 text-[12.5px] text-muted">Status <Badge tone={v.devBuyStatus === "COMPLETED" ? "up" : "neutral"}>{v.devBuyStatus.toLowerCase()}</Badge> · Cap {MAX_DEV_BUY_TOKENS.toLocaleString()} tokens (4% of supply) applies <b>only</b> to the creator&apos;s designated Dev Buy. Public trading is never gated by it.</p>
            {data.devBuys.length ? (
              <table className="tbl"><thead><tr><th>Event</th><th className="num">Quote spent</th><th className="num">Tokens received (net)</th><th>Tx</th><th>When</th></tr></thead><tbody>
                {data.devBuys.map((d: any) => <tr key={d.id}><td>{d.kind}</td><td className="num">{d.quoteSpent ? `${fmtNum(Number(formatUnits(BigInt(d.quoteSpent), v.quoteDecimals)), 6)} ${v.quoteSymbol}` : "—"}</td><td className="num">{d.tokensReceived ? fmtNum(Number(formatUnits(BigInt(d.tokensReceived), 18)), 2) : "—"}</td><td><a className="mono text-muted hover:text-fg" href={explorerTx(d.txHash)} target="_blank" rel="noreferrer">{d.txHash.slice(0, 10)}… ↗</a></td><td className="mono text-muted">{timeAgo(d.ts)}</td></tr>)}
              </tbody></table>
            ) : <p className="text-[12.5px] text-faint">No Dev Buy event recorded for this token.</p>}
          </Panel>
        </div>
      )}

      {tab === "trade" && (
        <div className="grid gap-5 xl:grid-cols-[1fr_390px]">
          <Panel title="Pool chart"><TVChart token={v.address} name={`${v.symbol}/${v.quoteSymbol}`} height={460} /></Panel>
          <TradePanel token={v.address} />
        </div>
      )}
      {tab === "chart" && <Panel><TVChart token={v.address} name={`${v.symbol}/${v.quoteSymbol}`} height={640} /></Panel>}
      {tab === "holders" && <Holders address={v.address} symbol={v.symbol} />}
      {tab === "transactions" && <Txs address={v.address} v={v} fees={data.feeEvents} />}
      {tab === "tokenomics" && <Tokenomics v={v} live={live} />}
      {tab === "launch" && <LaunchInfo v={v} data={data} />}
    </div>
  );
}

function Holders({ address, symbol }: { address: string; symbol: string }) {
  const { data, isLoading } = useApi<any>(`/api/tokens/${address}/holders`, 30000);
  return (
    <Panel title={`Holders${data ? ` · ${data.count}` : ""}`} pad={false} action={data?.top10Pct != null ? <span className="mono text-[11.5px] text-muted">top 10 hold {data.top10Pct.toFixed(1)}%</span> : undefined}>
      {isLoading ? <SkeletonRows /> : !data?.holders?.length ? <Empty title="No holders indexed">Holder balances are derived from indexed Transfer events.</Empty> : (
        <div className="max-h-[520px] overflow-auto"><table className="tbl"><thead><tr><th>#</th><th>Wallet</th><th className="num">Balance</th><th className="num">% of held</th></tr></thead><tbody>
          {data.holders.map((h: any, i: number) => <tr key={h.address}><td className="mono text-faint">{i + 1}</td><td><Link href={`/wallet/${h.address}`} className="mono text-muted hover:text-fg">{h.address}</Link></td><td className="num">{fmtNum(h.balance, 2)} {symbol}</td><td className="num">{h.pctOfHeld.toFixed(2)}%</td></tr>)}
        </tbody></table><p className="px-5 py-3 text-[11px] text-faint">{data.note}</p></div>
      )}
    </Panel>
  );
}

function Txs({ address, v, fees }: { address: string; v: any; fees: any[] }) {
  const { data, isLoading } = useApi<any>(`/api/tokens/${address}/trades?limit=100`, 8000);
  return (
    <div className="space-y-5">
      <Panel title="Swaps (indexed from pool events)" pad={false}>
        {isLoading ? <SkeletonRows /> : !data?.trades?.length ? <Empty title="No swaps yet" /> : (
          <div className="max-h-[520px] overflow-auto"><table className="tbl"><thead><tr><th>Side</th><th className="num">Tokens (net)</th><th className="num">{v.quoteSymbol}</th><th className="num">Tax</th><th>Trader</th><th>Tx</th><th>When</th></tr></thead><tbody>
            {data.trades.map((t: any) => <tr key={t.id}><td className={t.side === "buy" ? "text-up" : "text-down"}>{t.side}{t.isDevBuy ? " · dev buy" : ""}</td><td className="num">{fmtNum(t.tokenAmount, 2)}</td><td className="num">{fmtNum(t.quoteAmount, 5)}</td><td className="num">{fmtNum(t.taxTokens, 2)}</td><td><Link className="mono text-muted hover:text-fg" href={`/trader/${t.trader}`}>{t.trader.slice(0, 8)}…</Link></td><td><a className="mono text-muted hover:text-fg" href={explorerTx(t.txHash)} target="_blank" rel="noreferrer">{t.txHash.slice(0, 8)}… ↗</a></td><td className="mono text-muted">{timeAgo(t.ts)}</td></tr>)}
          </tbody></table></div>
        )}
      </Panel>
      <Panel title="Protocol events (liquidity, fee distribution, rewards)" pad={false}>
        {!fees.length ? <Empty title="No events" /> : <div className="max-h-80 overflow-auto"><table className="tbl"><thead><tr><th>Event</th><th>Tx</th><th>When</th></tr></thead><tbody>{fees.map((f: any) => <tr key={f.id}><td>{f.kind.replace(/_/g, " ")}</td><td><a className="mono text-muted hover:text-fg" href={explorerTx(f.txHash)} target="_blank" rel="noreferrer">{f.txHash.slice(0, 10)}… ↗</a></td><td className="mono text-muted">{timeAgo(f.ts)}</td></tr>)}</tbody></table></div>}
      </Panel>
    </div>
  );
}

function Tokenomics({ v, live }: { v: any; live: any }) {
  const rem = 100 - PROTOCOL_BPS / 100;
  const parts = [["Protocol (fixed, immutable)", PROTOCOL_BPS / 100], ["Creator", (rem * v.creatorBps) / 10000], ["Burn", (rem * v.burnBps) / 10000], ["Holders", (rem * v.holderBps) / 10000]];
  const f = live?.fees;
  const t = (x?: string) => (x ? fmtNum(Number(formatUnits(BigInt(x), 18)), 2) : "—");
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel title="Supply">
        <div className="grid grid-cols-2 gap-5"><Stat label="Initial & max supply" value={TOTAL_SUPPLY.toLocaleString()} sub="fixed, 18 decimals, no mint function" /><Stat label="Burned" value={fmtNum(v.burned, 2)} sub="via tax burn allocation" /><Stat label="Current supply" value={fmtNum(v.circulatingSupply, 2)} /><Stat label="Pool tokens" value={v.tokenReserve ? fmtNum(v.tokenReserve, 0) : "—"} sub="real reserve" /></div>
        <p className="mt-5 text-[12px] leading-relaxed text-muted">100% of supply was paired into the pool at launch and LP tokens are locked in the LiquidityManager (no withdrawal function). The creator holds no pre-allocation; the only creator purchase path is the capped, on-pool Dev Buy.</p>
      </Panel>
      <Panel title="Tax split of every collected tax">
        <div className="space-y-3">{parts.map(([k, p]: any) => <div key={k}><div className="mb-1 flex justify-between text-[12.5px]"><span>{k}</span><span className="mono">{p.toFixed(1)}%</span></div><div className="h-1.5 rounded-full bg-line"><div className="h-1.5 rounded-full bg-fg/70" style={{ width: `${p}%` }} /></div></div>)}</div>
        <p className="mt-4 text-[11.5px] text-faint">Creator/Burn/Holders are percentages of the 90% remainder: {v.creatorBps / 100}% / {v.burnBps / 100}% / {v.holderBps / 100}%.</p>
      </Panel>
      <Panel title="Fee accounting (live from FeeDistributor)">
        {f ? <div className="grid grid-cols-2 gap-5"><Stat label="Total distributed" value={t(f.totalDistributed)} /><Stat label="Awaiting distribution" value={t(f.undistributed)} /><Stat label="Protocol" value={t(f.totalProtocol)} /><Stat label="Creator" value={t(f.totalCreator)} /><Stat label="Burned" value={t(f.totalBurned)} /><Stat label="Holder rewards" value={t(f.totalHolders)} /></div> : <p className="text-[12.5px] text-faint">Live chain read unavailable.</p>}
        <p className="mt-4 text-[11.5px] text-faint">Tax is collected in token units. Anyone can call distribute(); rounding dust favours holders.</p>
      </Panel>
      <Panel title="Contract permissions">
        <ul className="space-y-2 text-[12.5px] leading-relaxed text-muted">
          <li>• No mint, pause, blacklist, max-wallet or max-tx functions.</li>
          <li>• Creator can only <b>lower</b> buy/sell tax (never raise; hard cap 4%).</li>
          <li>• Creator can withdraw the creator allocation; protocol funds go only to the immutable treasury.</li>
          <li>• Tax applies only to transfers to/from the pool - wallet transfers are tax-free.</li>
          <li>• Third-party LP add/remove through the router is treated as sell/buy-direction and taxed (Uniswap V2 limitation).</li>
          <li>• Contracts are unaudited testnet software.</li>
        </ul>
        <p className="mt-3 text-[12px]"><a className="text-muted underline underline-offset-4" href={explorerAddr(v.feeDistributor)} target="_blank" rel="noreferrer">FeeDistributor ↗</a> · <a className="text-muted underline underline-offset-4" href={explorerAddr(v.rewards)} target="_blank" rel="noreferrer">HolderRewards ↗</a></p>
      </Panel>
    </div>
  );
}

function LaunchInfo({ v, data }: { v: any; data: any }) {
  const t = data.token;
  const steps = [
    ["CREATED / DEPLOYED", true, `Token, FeeDistributor, HolderRewards deployed · tx ${t.createdTx.slice(0, 10)}…`, explorerTx(t.createdTx)],
    ["LIQUIDITY_INITIALIZED", v.stage === "PUBLIC_TRADING_ACTIVE", v.initialQuote ? `${fmtNum(v.initialQuote, 6)} ${v.quoteSymbol} + ${fmtNum(v.initialTokens, 0)} tokens` : "awaiting creator", undefined],
    ["PUBLIC_TRADING_ACTIVE", v.stage === "PUBLIC_TRADING_ACTIVE", v.tradingActiveAt ? new Date(v.tradingActiveAt).toUTCString() : "awaiting liquidity", undefined],
    [`DEV_BUY_${v.devBuyStatus === "AVAILABLE" ? "AVAILABLE" : v.devBuyStatus}`, v.devBuyStatus !== "AVAILABLE", "Independent of public trading - never a prerequisite", undefined],
  ] as const;
  return (
    <Panel title="Launch lifecycle (verified from on-chain events)">
      <ol className="space-y-4">{steps.map(([k, done, d, href]) => <li key={k} className="flex gap-4"><span className={`mt-1 h-2.5 w-2.5 rounded-full ${done ? "bg-up" : "bg-line"}`} /><div><div className="mono text-[12.5px]">{k}</div><div className="text-[12px] text-muted">{href ? <a className="underline underline-offset-4" href={href} target="_blank" rel="noreferrer">{d} ↗</a> : d}</div></div></li>)}</ol>
      <p className="mt-5 text-[12px] text-faint">Launching is multi-transaction, not atomic. The initial purchase window never blocks public trading.</p>
    </Panel>
  );
}
