"use client";
import Link from "next/link";
import { useState } from "react";
import { useAccount } from "wagmi";
import { WalletView } from "@/components/WalletView";
import { Button, Chips, Empty, Input, PageHeader, Panel } from "@/components/ui";
import { isAddr, short } from "@/lib/format";
import { KEYS, useLocalStore } from "@/lib/store";

export default function Portfolio() {
  const { address } = useAccount();
  const [watch, setWatch] = useLocalStore<{ address: string; label: string }[]>(KEYS.watchWallets, []);
  const [sel, setSel] = useState<string>("");
  const [input, setInput] = useState("");
  const active = sel || address || watch[0]?.address || "";
  const items = [...(address ? [{ id: address.toLowerCase(), label: `Connected · ${short(address)}` }] : []), ...watch.map((w) => ({ id: w.address.toLowerCase(), label: `${w.label || "Watch"} · ${short(w.address)}` }))];
  return (
    <div className="space-y-6">
      <PageHeader title="Portfolio" sub="Built from the on-chain swap ledger with FIFO cost basis. Transfers, airdrops and LP operations are never counted as buys, sells or profit." action={<Link href="/portfolio/pnl" className="btn btn-sm">PnL analytics →</Link>} />
      <Panel>
        <div className="flex flex-wrap items-center gap-4">
          {items.length > 0 && <Chips items={items} value={items.find((i) => i.id === active.toLowerCase())?.id ?? items[0].id} onChange={setSel} />}
          <div className="flex flex-1 gap-2 md:max-w-md"><Input placeholder="Add watch-only wallet 0x…" value={input} onChange={(e) => setInput(e.target.value)} /><Button disabled={!isAddr(input)} onClick={() => { setWatch([...watch, { address: input.trim().toLowerCase(), label: "" }]); setSel(input.trim().toLowerCase()); setInput(""); }}>Add</Button></div>
        </div>
      </Panel>
      {active ? <WalletView address={active} sections={["totals", "allocation", "series", "positions", "trades"]} /> : <Panel><Empty title="Connect a wallet or add a watch-only address">Portfolio analytics need a wallet address. Nothing is shown for anonymous visitors.</Empty></Panel>}
    </div>
  );
}
