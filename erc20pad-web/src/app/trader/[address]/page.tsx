"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { WalletView } from "@/components/WalletView";
import { Addr, PageHeader } from "@/components/ui";

export default function TraderProfile() {
  const { address } = useParams<{ address: string }>();
  return (
    <div className="space-y-6">
      <PageHeader title="Trader profile" sub={<span>Wallet <Addr a={address} n={8} /> · PnL, ROI, win rate, volume and trade history derived from indexed swaps.</span>} action={<div className="flex gap-2"><Link className="btn btn-sm" href={`/copy-trading?leader=${address}`}>Follow / copy</Link><Link className="btn btn-sm" href={`/wallet/${address}`}>Wallet intel</Link></div>} />
      <WalletView address={address.toLowerCase()} showBalances sections={["totals", "series", "positions", "closed", "bestworst", "favorites", "trades"]} />
    </div>
  );
}
