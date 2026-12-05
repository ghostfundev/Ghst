"use client";
import { contractsDeployed } from "@/lib/config";
import { useApi } from "@/lib/hooks";
import { timeAgo } from "@/lib/format";
import { Notice } from "./ui";

export function ContractsBanner() {
  if (contractsDeployed) return null;
  return (
    <Notice title="ERC20PAD contracts are not configured for this environment">
      Contracts are built and tested (see /docs) but have not been deployed to Sepolia from this workspace - no deployer key or Sepolia ETH was available. Deploy with
      <span className="mono"> forge script contracts/script/Deploy.s.sol --broadcast</span> and set the <span className="mono">NEXT_PUBLIC_*_ADDRESS</span> variables. Until then every list is
      empty and transactions are disabled; nothing is mocked.
    </Notice>
  );
}

export function IndexerBadge() {
  const { data } = useApi<{ configured: boolean; lastBlock: number | null; headBlock: number | null; lastRunAt: string | null; lastError: string | null }>("/api/indexer", 10000);
  if (!data) return null;
  if (!data.configured) return <span className="mono text-[11px] text-faint">indexer idle · no contracts configured</span>;
  const lag = data.headBlock && data.lastBlock ? data.headBlock - data.lastBlock : null;
  return (
    <span className="mono text-[11px] text-faint" title={data.lastError ?? undefined}>
      indexed to block {data.lastBlock ?? "—"}{lag !== null ? ` · lag ${lag}` : ""} · synced {timeAgo(data.lastRunAt)}{data.lastError ? " · ⚠ error" : ""}
    </span>
  );
}
