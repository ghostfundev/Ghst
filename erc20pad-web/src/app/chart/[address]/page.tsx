"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { TVChart } from "@/components/charts";
import { LoadError } from "@/components/states";
import { Addr, DataStatus, Empty, PageHeader, Panel, Skeleton } from "@/components/ui";
import { fmtUsd } from "@/lib/format";
import { useApi } from "@/lib/hooks";

export default function ChartPage() {
  const { address } = useParams<{ address: string }>();
  const { data, isLoading, error, refetch } = useApi<any>(`/api/tokens/${address}`, 15000); // eslint-disable-line @typescript-eslint/no-explicit-any
  if (isLoading) return <Skeleton className="h-[560px] w-full" />;
  if (error) return <LoadError error={error} onRetry={() => refetch()} what="this chart" />;
  if (!data?.view) return <Panel><Empty title="Token not found">Only indexed ERC20PAD launches have a chart.</Empty></Panel>;
  const v = data.view;
  return (
    <div className="space-y-5">
      <PageHeader title={`${v.symbol} / ${v.quoteSymbol} chart`} sub={<span>Pool <Addr a={v.pair} n={6} /> · Uniswap V2 on Sepolia. Prices are the pool execution price from indexed swaps (before token tax). Liquidity {fmtUsd(v.liquidityUsd)}.</span>} action={<div className="flex gap-2"><DataStatus kind="indexed" /><Link href={`/trade?token=${v.address}`} className="btn btn-sm">Open terminal</Link></div>} />
      <Panel><TVChart token={v.address} name={`${v.symbol}/${v.quoteSymbol}`} height={640} /></Panel>
    </div>
  );
}
