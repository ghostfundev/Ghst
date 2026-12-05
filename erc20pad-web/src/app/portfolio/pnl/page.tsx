"use client";
import { useState } from "react";
import { useAccount } from "wagmi";
import { WalletView } from "@/components/WalletView";
import { Empty, Input, Notice, PageHeader, Panel } from "@/components/ui";
import { isAddr } from "@/lib/format";

export default function PnlPage() {
  const { address } = useAccount();
  const [other, setOther] = useState("");
  const active = isAddr(other) ? other.trim().toLowerCase() : address;
  return (
    <div className="space-y-6">
      <PageHeader title="PnL analytics" sub="Realized, unrealized and total PnL with ROI, win rate, best/worst trades and open vs closed positions." />
      <Panel><Input placeholder="Analyse any wallet (0x…) - defaults to the connected wallet" value={other} onChange={(e) => setOther(e.target.value)} /></Panel>
      <Notice tone="neutral" title="Accounting method: FIFO (default)">Buys add lots at net tokens received for the quote actually paid (tax is therefore embedded in cost). Sells consume the oldest lots first. Sells larger than ledger inventory (tokens received by transfer/airdrop) are excluded from realized PnL and flagged. Gas is shown separately and never subtracted from trade PnL. USD uses the Chainlink price at the trade block where the RPC allows (otherwise the latest price, labelled estimated); USDC is assumed $1.</Notice>
      {active ? <WalletView address={active} showBalances={false} sections={["totals", "allocation", "series", "positions", "closed", "bestworst", "accumulation", "favorites", "trades"]} /> : <Panel><Empty title="Connect a wallet to see PnL analytics" /></Panel>}
    </div>
  );
}
