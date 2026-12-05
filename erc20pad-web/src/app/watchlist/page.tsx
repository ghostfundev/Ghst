"use client";
import Link from "next/link";
import { useState } from "react";
import { TokenTable } from "@/components/TokenTable";
import type { Alert } from "@/components/AlertEngine";
import { Badge, Button, Empty, Field, Input, PageHeader, Panel, Select } from "@/components/ui";
import { fmtUsd, short } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import { KEYS, useLocalStore } from "@/lib/store";
import type { TokenView } from "@/lib/queries";

const KINDS: [Alert["kind"], string][] = [["price_above", "Price ≥ (USD)"], ["price_below", "Price ≤ (USD)"], ["volume24h_above", "24h volume ≥ (USD)"], ["liquidity_below", "Liquidity ≤ (USD)"], ["liquidity_above", "Liquidity ≥ (USD)"]];

export default function Watchlist() {
  const { data } = useApi<{ tokens: TokenView[] }>("/api/tokens", 15000);
  const [watch] = useLocalStore<string[]>(KEYS.watchTokens, []);
  const [wallets, setWallets] = useLocalStore<{ address: string; label: string }[]>(KEYS.watchWallets, []);
  const [alerts, setAlerts] = useLocalStore<Alert[]>(KEYS.alerts, []);
  const [tok, setTok] = useState("");
  const [kind, setKind] = useState<Alert["kind"]>("price_above");
  const [val, setVal] = useState("");
  const tokens = data?.tokens ?? [];
  const watched = tokens.filter((t) => watch.includes(t.address));
  const add = () => {
    const t = tokens.find((x) => x.address === tok);
    if (!t || !(Number(val) > 0)) return;
    setAlerts([...alerts, { id: String(Date.now()), token: t.address, symbol: t.symbol, kind, value: Number(val), fired: false }]);
    setVal("");
  };
  return (
    <div className="space-y-6">
      <PageHeader title="Watchlist & alerts" sub="Alerts are evaluated in this browser against indexed data and delivered as in-app notifications only. No email, push or Telegram delivery is integrated, and lists are stored locally." />
      <Panel title="Watched tokens" pad={false}>{!watched.length ? <Empty title="No watched tokens">Use the ☆ on any token row to add it.</Empty> : <TokenTable tokens={watched} />}</Panel>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="New alert">
          <div className="space-y-3">
            <Field label="Token"><Select value={tok} onChange={(e) => setTok(e.target.value)}><option value="">Select…</option>{tokens.map((t) => <option key={t.address} value={t.address}>{t.symbol} · {t.name}</option>)}</Select></Field>
            <Field label="Condition"><Select value={kind} onChange={(e) => setKind(e.target.value as Alert["kind"])}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
            <Field label="Value"><Input inputMode="decimal" value={val} onChange={(e) => setVal(e.target.value.replace(/[^0-9.eE-]/g, ""))} /></Field>
            <Button variant="primary" disabled={!tok || !(Number(val) > 0)} onClick={add}>Create alert</Button>
          </div>
        </Panel>
        <Panel title="Active alerts" pad={false}>
          {!alerts.length ? <Empty title="No alerts" /> : <ul className="divide-y divide-line">{alerts.map((a) => <li key={a.id} className="flex items-center justify-between gap-3 px-5 py-3 text-[12.5px]"><span><Link className="hover:underline" href={`/token/${a.token}`}>{a.symbol}</Link> <span className="text-muted">{a.kind.replace(/_/g, " ")}</span> <span className="mono">{a.value}</span></span><span className="flex items-center gap-2">{a.fired ? <Badge tone="up">fired</Badge> : <Badge>armed</Badge>}<Button size="sm" variant="ghost" onClick={() => setAlerts(alerts.filter((x) => x.id !== a.id))}>✕</Button></span></li>)}</ul>}
        </Panel>
      </div>
      <Panel title="Watched wallets" pad={false} action={<Link className="text-[12px] text-muted hover:text-fg" href="/wallets">Manage →</Link>}>
        {!wallets.length ? <Empty title="No watched wallets" /> : <ul className="divide-y divide-line">{wallets.map((w) => <li key={w.address} className="flex items-center justify-between px-5 py-3 text-[12.5px]"><Link className="hover:underline" href={`/wallet/${w.address}`}>{w.label || short(w.address, 6)}</Link><Button size="sm" variant="ghost" onClick={() => setWallets(wallets.filter((x) => x.address !== w.address))}>Remove</Button></li>)}</ul>}
      </Panel>
      <p className="text-[11.5px] text-faint">Large-trade alerts for watched tokens use the threshold in Settings ({fmtUsd(1000)} default). New-launch alerts can be toggled there.</p>
    </div>
  );
}
