import { PageHeader, Panel, Stat } from "@/components/ui";
import { cfg, POOL_FEE, START_FDV_USD } from "@/lib/config";

const privileged: [string, string, string][] = [
  ["createToken", "anyone (pays the fee)", "Deploys the token, distributor and rewards, creates the V3 pool at the fixed start price. Reverts atomically: no fee on failure."],
  ["initializeLiquidity", "creator, once", "Mints the token-only ask position, locks the LP, opens trading and optionally runs the Dev Buy."],
  ["reduceTaxes", "creator", "Can only lower the buy tax. The 4% ceiling is fixed in the constructor."],
  ["setPair / enableTrading", "factory / LiquidityManager, once", "Registers the pool and irreversibly opens trading. No pause, blacklist or wallet limits exist."],
  ["devBuy / skipDevBuy", "creator, one-shot", "Capped at 40,000,000 net tokens (4%). The token never reads this state, so it cannot gate trading."],
  ["distribute", "anyone", "Deterministic split: 10% protocol, then creator / burn / holders by bps."],
  ["claimCreator / collectProtocol", "creator / anyone", "Creator share to the creator; protocol share to the immutable treasury."],
  ["HolderRewards.claim", "holder", "Pull-based, reentrancy-guarded, no double claims."],
  ["LiquidityManager", "none", "No function can move the locked LP position."],
];

function Row({ k, v }: { k: string; v?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line/60 py-2 text-[12.5px]">
      <span className="text-faint">{k}</span>
      <span className="mono text-right">{v || "not configured"}</span>
    </div>
  );
}

export default function Docs() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Documentation" sub="How ERC20PAD works: the launch flow, the economics, what the contracts can and cannot do, and the limits. Unaudited testnet software on Ethereum Sepolia." />

      <Panel title="At a glance">
        <div className="grid grid-cols-2 gap-5 md:grid-cols-4">
          <Stat label="Supply" value="1,000,000,000" sub="fixed, minted once" />
          <Stat label="Start FDV" value={`$${START_FDV_USD.toLocaleString()}`} sub="constant in the contract" />
          <Stat label="Pool fee" value={`${POOL_FEE / 10000}%`} sub="Uniswap V3 tier" />
          <Stat label="Launch fee" value="$0.50" sub="paid in ETH" />
        </div>
      </Panel>

      <Panel title="How a launch works">
        <ol className="space-y-4 text-[13px] leading-relaxed text-muted">
          <li><b className="text-fg">1 · Create.</b> You pay the launch fee and the factory deploys your token, its fee distributor and holder rewards, then creates the Uniswap V3 pool at the fixed start price. You are the creator.</li>
          <li><b className="text-fg">2 · Open trading.</b> The creator mints the token-only ask position, the LP is locked in the LiquidityManager forever, public trading opens and the optional Dev Buy runs. Both steps are separate transactions, so a launch can always be resumed from its launch page.</li>
        </ol>
        <p className="mt-4 text-[12.5px] leading-relaxed text-faint">The start price is derived on-chain from the Chainlink ETH/USD feed so that the pool opens at exactly ${START_FDV_USD.toLocaleString()} FDV. There is no bonding curve, no presale and no creator allocation.</p>
      </Panel>

      <Panel title="Economics">
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2 text-[13px] leading-relaxed text-muted">
            <div className="label">Valuation</div>
            FDV is price × supply. Because the whole supply is on the ask side and the start value is a constant, FDV is <b className="text-fg">fixed at ${START_FDV_USD.toLocaleString()} at launch</b> and moves only with trading. Market cap is never shown: circulating supply cannot be verified.
          </div>
          <div className="space-y-2 text-[13px] leading-relaxed text-muted">
            <div className="label">Taxes</div>
            Buy tax is 0–4% (chosen at launch, lowerable only). Sell tax is <b className="text-fg">0 at launch</b> and can never be raised: Uniswap V3 rejects fee-on-transfer input tokens. Wallet-to-wallet transfers are untaxed.
          </div>
        </div>
        <div className="mt-5 space-y-2 text-[13px] leading-relaxed text-muted">
          <div className="label">Distribution</div>
          Collected tax is split 10% to the protocol and 90% by your creator / burn / holders settings. Rounding always sums exactly: the protocol takes floor(10%), holders receive the remainder.
        </div>
      </Panel>

      <Panel title="Dev Buy">
        <p className="text-[13px] leading-relaxed text-muted">Optional, one-shot, capped at 4% of supply for the creator, executed as a real swap in the pool right after trading opens. The cap applies only to this designated purchase. Public trading never depends on it.</p>
      </Panel>

      <Panel title="Privileged functions" pad={false}>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Function</th><th>Caller</th><th>Effect</th></tr></thead>
            <tbody>{privileged.map(([f, c, e]) => <tr key={f}><td className="mono !whitespace-normal">{f}</td><td className="!whitespace-normal text-muted">{c}</td><td className="!whitespace-normal text-muted">{e}</td></tr>)}</tbody>
          </table>
        </div>
      </Panel>

      <Panel title="Data and charts">
        <p className="text-[13px] leading-relaxed text-muted">The blockchain is the source of truth. A viem indexer reads Uniswap V3 pool swaps (reorg-aware, idempotent, PostgreSQL as cache only) and serves OHLCV through <span className="mono">/api/candles</span>. Charts use lightweight-charts, TradingView&apos;s open-source library; the licensed Advanced Charts library is picked up automatically if installed. No synthetic candles and no gap filling.</p>
        <ul className="mt-4 space-y-1.5 text-[12.5px] leading-relaxed text-muted">
          <li><b className="text-fg">PnL</b> · FIFO over the swap ledger; unmatched sells are excluded and flagged; gas is separate.</li>
          <li><b className="text-fg">Leaderboard</b> · realized PnL, ROI, win rate, consistency (minimum 3 trades).</li>
          <li><b className="text-fg">Copy trading</b> · watch-and-notify only: no custody, no automatic signing.</li>
          <li><b className="text-fg">Reorgs</b> · block hashes are stored per block; derived rows roll back and replay idempotently.</li>
        </ul>
      </Panel>

      <Panel title="Deployment (Sepolia)">
        <div className="grid gap-x-8 sm:grid-cols-2">
          <Row k="TokenFactory" v={cfg.factory} />
          <Row k="LaunchFeeManager" v={cfg.launchFeeManager} />
          <Row k="LiquidityManager" v={cfg.liquidityManager} />
          <Row k="DevBuyController" v={cfg.devBuyController} />
          <Row k="Swap router (V3)" v={cfg.v3Router} />
          <Row k="Position manager (V3)" v={cfg.v3PositionManager} />
        </div>
      </Panel>

      <Panel title="Known limitations">
        <ul className="list-disc space-y-1.5 pl-5 text-[13px] leading-relaxed text-muted">
          <li>Contracts are unaudited. Do not use with real funds.</li>
          <li>One pool per token. Sell tax cannot exist at launch (Uniswap V3 limitation).</li>
          <li>No limit orders or order book: market orders through SwapRouter02 only.</li>
          <li>Fees are collected in token units and are not auto-swapped to ETH.</li>
          <li>Mainnet is disabled everywhere; enabling it needs a separate authorisation and an audit.</li>
        </ul>
      </Panel>
    </div>
  );
}
