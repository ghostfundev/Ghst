"use client";
import Link from "next/link";
import { useState } from "react";
import { Badge, Chips, Empty, PageHeader, Panel, SkeletonRows } from "@/components/ui";
import { fmtPct, fmtUsd, pnlColor, short } from "@/lib/format";
import { useApi } from "@/lib/hooks";

/* eslint-disable @typescript-eslint/no-explicit-any */
const CATS = [["profitable", "Most profitable"], ["roi", "Highest ROI"], ["volume", "Highest volume"], ["buyers", "Top buyers"], ["sellers", "Top sellers"], ["consistent", "Most consistent"]] as const;
const TFS = [["24h", "24h"], ["7d", "7d"], ["30d", "30d"], ["all", "All time"]] as const;

export default function Leaderboard() {
  const [tf, setTf] = useState<"24h" | "7d" | "30d" | "all">("all");
  const [cat, setCat] = useState<(typeof CATS)[number][0]>("profitable");
  const { data, isLoading } = useApi<any>(`/api/leaderboard?tf=${tf}&cat=${cat}`, 30000);
  return (
    <div className="space-y-6">
      <PageHeader title="Top traders" sub="Ranked from indexed swaps of ERC20PAD tokens only. Wallets with too little history are excluded from the ranking that needs it - nothing is padded or invented." />
      <div className="flex flex-wrap gap-4"><Chips items={TFS.map(([id, label]) => ({ id, label }))} value={tf} onChange={setTf} /><Chips items={CATS.map(([id, label]) => ({ id, label }))} value={cat} onChange={setCat} /></div>
      <Panel pad={false}>
        {isLoading ? <SkeletonRows rows={8} /> : !data?.rows?.length ? <Empty title="No ranked traders in this window">{data ? `${data.totalTraders} trader wallets are indexed in total. Rankings require real swaps, at least 3 trades for PnL-based boards, and 3 active days for consistency.` : ""}</Empty> : (
          <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>#</th><th>Trader</th><th className="num">Realized PnL</th><th className="num">ROI</th><th className="num">Volume</th><th className="num">Win rate</th><th className="num">Trades</th><th className="num">Consistency</th><th>Data</th></tr></thead><tbody>
            {data.rows.map((r: any, i: number) => (
              <tr key={r.address}>
                <td className="mono text-faint">{i + 1}</td>
                <td><Link className="mono hover:underline" href={`/trader/${r.address}`}>{short(r.address, 5)}</Link></td>
                <td className={`num ${pnlColor(r.realizedPnlUsd)}`}>{r.closedTrades ? fmtUsd(r.realizedPnlUsd) : "—"}</td>
                <td className="num">{r.roi === null ? "—" : fmtPct(r.roi * 100)}</td>
                <td className="num">{fmtUsd(r.volumeUsd)}</td>
                <td className="num">{r.winRate === null ? "—" : `${(r.winRate * 100).toFixed(0)}%`}</td>
                <td className="num">{r.trades}</td>
                <td className="num">{r.consistency === null ? "n/a" : `${(r.consistency * 100).toFixed(0)}%`}</td>
                <td className="space-x-1">{r.flags.map((f: string) => <Badge key={f} tone="warn">{f.replace(/_/g, " ")}</Badge>)}</td>
              </tr>
            ))}
          </tbody></table></div>
        )}
      </Panel>
      <Panel title="Ranking formulas">
        <ul className="space-y-1.5 text-[12.5px] leading-relaxed text-muted">
          <li><b className="text-fg">Realized PnL</b> = Σ FIFO PnL of sells inside the window (USD). <b className="text-fg">ROI</b> = Realized PnL ÷ FIFO cost basis consumed by those sells.</li>
          <li><b className="text-fg">Win rate</b> = profitable sells ÷ sells with a matched cost basis. <b className="text-fg">Consistency</b> = profitable days ÷ days with a matched sell (min. 3 days).</li>
          <li><b className="text-fg">Volume / Buyers / Sellers</b> = USD value of indexed swaps. Trader = transaction sender of the swap.</li>
          <li>Flags: insufficient history (&lt;3 trades), incomplete ledger (sells exceed swap inventory), missing/estimated USD prices.</li>
        </ul>
      </Panel>
    </div>
  );
}
