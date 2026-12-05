"use client";
import { formatEther } from "viem";
import { LineChart } from "@/components/charts";
import { ContractsBanner, IndexerBadge } from "@/components/status";
import { PageHeader, Panel, Skeleton, Stat } from "@/components/ui";
import { fmtNum, fmtUsd } from "@/lib/format";
import { useApi } from "@/lib/hooks";

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function Analytics() {
  const { data, isLoading } = useApi<any>("/api/protocol", 20000);
  return (
    <div className="space-y-6">
      <PageHeader title="Protocol analytics" sub="Aggregates over indexed on-chain events. Volumes are USD at trade time where an oracle price was available." action={<IndexerBadge />} />
      <ContractsBanner />
      {isLoading ? <Skeleton className="h-40 w-full" /> : data && (
        <>
          <Panel><div className="grid grid-cols-2 gap-6 md:grid-cols-4 lg:grid-cols-6">
            <Stat label="Tokens launched" value={data.tokens} /><Stat label="Trading live" value={data.active} /><Stat label="Traders" value={data.traders} /><Stat label="Swaps" value={fmtNum(data.trades, 0)} />
            <Stat label="24h volume" value={fmtUsd(data.volume24hUsd)} /><Stat label="Total volume" value={fmtUsd(data.volumeTotalUsd)} /><Stat label="Pool liquidity" value={fmtUsd(data.liquidityUsd)} sub="2× quote reserves" />
            <Stat label="Launch fees collected" value={`${Number(formatEther(BigInt(data.launchFeesWei))).toFixed(5)} ETH`} sub={`${data.launchFeeCount} launches`} /><Stat label="Fee distributions" value={data.distributions} />
          </div></Panel>
          <Panel title="Daily volume (USD, last 30 days)"><LineChart series={data.daily.map((d: any) => ({ t: new Date(d.day).getTime(), v: d.volumeUsd }))} format={(v) => fmtUsd(v)} /></Panel>
        </>
      )}
    </div>
  );
}
