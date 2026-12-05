"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { WalletView } from "@/components/WalletView";
import { Addr, Button, PageHeader } from "@/components/ui";
import { KEYS, useLocalStore } from "@/lib/store";

export default function WalletProfile() {
  const { address } = useParams<{ address: string }>();
  const a = address.toLowerCase();
  const [list, setList] = useLocalStore<{ address: string; label: string }[]>(KEYS.watchWallets, []);
  const tracked = list.find((w) => w.address === a);
  return (
    <div className="space-y-6">
      <PageHeader title={tracked?.label || "Wallet profile"} sub={<span><Addr a={a} n={8} /> · Evidence-based profile from on-chain swaps and transfers. No labels are inferred or assigned.</span>} action={<div className="flex gap-2"><Button size="sm" onClick={() => setList(tracked ? list.filter((w) => w.address !== a) : [...list, { address: a, label: "" }])}>{tracked ? "Untrack" : "Track wallet"}</Button><Link className="btn btn-sm" href={`/trader/${a}`}>Trader view</Link></div>} />
      <WalletView address={a} sections={["totals", "series", "positions", "accumulation", "favorites", "created", "trades"]} />
    </div>
  );
}
