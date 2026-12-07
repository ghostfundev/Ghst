"use client";
import { Button, Chips, Field, Input, Notice, PageHeader, Panel } from "@/components/ui";
import { cfg, contractsDeployed } from "@/lib/config";
import { DEFAULT_SETTINGS, KEYS, useLocalStore, type Settings } from "@/lib/store";

export default function SettingsPage() {
  const [s, setS] = useLocalStore<Settings>(KEYS.settings, DEFAULT_SETTINGS);
  const v = { ...DEFAULT_SETTINGS, ...s };
  const rows: [string, string | undefined][] = [["TokenFactory", cfg.factory], ["DevBuyController", cfg.devBuyController], ["LiquidityManager", cfg.liquidityManager], ["LaunchFeeManager", cfg.launchFeeManager], ["Uniswap V3 router", cfg.v3Router], ["WETH", cfg.weth], ["USDC", cfg.usdc], ["WBTC", cfg.wbtc]];
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Settings" sub="Preferences are stored in this browser only." />
      <Panel title="Appearance"><Chips items={[{ id: "dark", label: "Dark" }, { id: "light", label: "Light" }]} value={v.theme} onChange={(t) => setS({ ...v, theme: t })} /></Panel>
      <Panel title="Trading defaults">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Default slippage (bps)" hint="100 = 1%"><Input inputMode="numeric" value={v.slippageBps} onChange={(e) => setS({ ...v, slippageBps: Math.min(5000, Number(e.target.value.replace(/\D/g, "")) || 0) })} /></Field>
          <Field label="Default priority fee (gwei)" hint="Empty = wallet default"><Input inputMode="decimal" value={v.priorityGwei} onChange={(e) => setS({ ...v, priorityGwei: e.target.value.replace(/[^0-9.]/g, "") })} /></Field>
        </div>
      </Panel>
      <Panel title="Notifications (in-app)">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Large trade threshold (USD)"><Input inputMode="decimal" value={v.largeTradeUsd} onChange={(e) => setS({ ...v, largeTradeUsd: Number(e.target.value) || 0 })} /></Field>
          <label className="flex items-center gap-3 self-end pb-2 text-[13px]"><input type="checkbox" checked={v.notifyNewLaunches} onChange={(e) => setS({ ...v, notifyNewLaunches: e.target.checked })} /> New launch alerts</label>
        </div>
      </Panel>
      <Panel title="Network & contracts (read-only, from environment)">
        <dl className="space-y-2 text-[12.5px]"><div className="flex justify-between"><dt className="text-faint">Network</dt><dd className="mono">{cfg.chainName} · {cfg.chainId}</dd></div><div className="flex justify-between"><dt className="text-faint">Ethereum Mainnet</dt><dd className="mono text-down">disabled</dd></div>{rows.map(([k, a]) => <div key={k} className="flex justify-between gap-4"><dt className="text-faint">{k}</dt><dd className="mono break-all text-right">{a ?? "not configured"}</dd></div>)}</dl>
        {!contractsDeployed && <div className="mt-4"><Notice>ERC20PAD contracts are not configured in this environment (see .env.example).</Notice></div>}
      </Panel>
      <Panel title="Local data"><Button variant="sell" onClick={() => { if (confirm("Clear watchlists, alerts, notifications, copy configs and drafts stored in this browser?")) { Object.keys(localStorage).filter((k) => k.startsWith("erc20pad")).forEach((k) => localStorage.removeItem(k)); location.reload(); } }}>Clear local data</Button></Panel>
    </div>
  );
}
