"use client";
import Link from "next/link";
import { ContractsBanner } from "@/components/status";
import { TokenTable } from "@/components/TokenTable";
import { LinkButton, PageHeader, Panel, SkeletonRows } from "@/components/ui";
import { useApi } from "@/lib/hooks";
import type { TokenView } from "@/lib/queries";
import { LAUNCH_FEE_USD, MAX_DEV_BUY_TOKENS, MAX_TAX_BPS } from "@/lib/config";

const STEPS = [
  ["Identity", "Name, symbol, logo and social links (stored off-chain, signed by the creator wallet)."],
  ["Tokenomics", "Fixed 1,000,000,000 supply, 18 decimals. No mint function exists."],
  ["Tax", `Buy and sell tax from 0% to ${MAX_TAX_BPS / 100}% each. Protocol takes a fixed 10% of collected tax; you split the other 90% between creator, burn and holders.`],
  ["Pair", "WETH, USDC or WBTC (ERC-20). One pool per token - no liquidity fragmentation."],
  ["Liquidity", "Deposit real quote assets paired with 100% of supply. LP is locked in-contract permanently."],
  ["Dev Buy", `Optional purchase up to ${MAX_DEV_BUY_TOKENS.toLocaleString()} tokens (4%) through the pool. Public trading never waits for it.`],
  ["Review & deploy", `Fee: $${LAUNCH_FEE_USD.toFixed(2)} in ETH via Chainlink, plus gas. Two transactions: deploy, then initialise liquidity.`],
];

export default function Launchpad() {
  const { data, isLoading } = useApi<{ tokens: TokenView[] }>("/api/tokens", 15000);
  const live = (data?.tokens ?? []).filter((t) => t.stage === "PUBLIC_TRADING_ACTIVE");
  const pending = (data?.tokens ?? []).filter((t) => t.stage !== "PUBLIC_TRADING_ACTIVE");
  return (
    <div className="space-y-8">
      <PageHeader title="Launchpad" sub="Launching is a multi-transaction process, not an atomic one: (1) deploy + pay fee, (2) initialise liquidity, open public trading and optionally Dev Buy. Each stage is tracked and verified from on-chain events." action={<LinkButton href="/create" variant="primary" size="lg">Create token</LinkButton>} />
      <ContractsBanner />
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {STEPS.map(([t, d], i) => (
          <div key={t} className="neu p-5">
            <div className="mono mb-2 text-[11px] text-faint">0{i + 1}</div>
            <div className="mb-1.5 text-[14px] font-semibold">{t}</div>
            <p className="text-[12.5px] leading-relaxed text-muted">{d}</p>
          </div>
        ))}
      </div>
      <Panel title="Live launches" pad={false}>{isLoading ? <SkeletonRows /> : <TokenTable tokens={live} />}</Panel>
      <Panel title="Deployed - awaiting liquidity" pad={false} action={<span className="text-[11.5px] text-faint">Creators finish these at /launch/[token]</span>}>
        {isLoading ? <SkeletonRows rows={2} /> : pending.length ? (
          <ul className="divide-y divide-line">
            {pending.map((t) => (
              <li key={t.address} className="flex items-center justify-between px-5 py-3 text-[13px]">
                <span>{t.symbol} <span className="text-faint">· {t.name}</span></span>
                <Link className="btn btn-sm" href={`/launch/${t.address}`}>Lifecycle</Link>
              </li>
            ))}
          </ul>
        ) : <p className="px-5 py-8 text-center text-[12.5px] text-faint">No launches are waiting for liquidity.</p>}
      </Panel>
    </div>
  );
}
