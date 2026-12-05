import { PageHeader, Panel } from "@/components/ui";

const priv: [string, string, string][] = [
  ["TokenFactory.createToken", "anyone (payer becomes creator)", "Deploys token + FeeDistributor + HolderRewards, creates pair, charges USD 0.50 launch fee in ETH (excess refunded). Reverts atomically - no fee on failure."],
  ["TokenFactory.initializeLiquidity", "creator only, once", "Pulls real quote assets, seeds pool via direct pair.mint, locks LP, enables public trading, optionally runs Dev Buy / records skip."],
  ["ERC20Token.reduceTaxes", "creator", "Can only LOWER buy/sell tax. Increase reverts. Hard cap 4% in constructor."],
  ["ERC20Token.enableTrading", "LiquidityManager, once", "Irreversible. There is no pause, blacklist, max-wallet or max-tx."],
  ["ERC20Token.setPair", "factory, once", "Registers the single AMM pair."],
  ["DevBuyController.devBuy / skipDevBuy", "creator, one-shot", "Capped at 40,000,000 net tokens (4%). Executes a real, taxed swap. Never read by the token - cannot gate trading."],
  ["FeeDistributor.distribute", "anyone", "Deterministic split: 10% protocol, remaining 90% by creator/burn/holder bps. Holders receive rounding dust."],
  ["FeeDistributor.claimCreator", "creator", "Pays creator allocation to creator only."],
  ["FeeDistributor.collectProtocol", "anyone (pays treasury)", "Funds always go to the immutable protocol treasury."],
  ["HolderRewards.claim", "holder", "Pull-based; reentrancy-guarded; no double claims."],
  ["LiquidityManager", "none", "No function can move LP tokens. Liquidity is locked permanently."],
];

export default function Docs() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Documentation" sub="Architecture, guarantees, privileged functions, methodology and known limitations. ERC20PAD is unaudited testnet software on Ethereum Sepolia." />
      <Panel title="Architecture">
        <p className="text-[13px] leading-relaxed text-muted">Solidity (Foundry + OpenZeppelin) contracts → Uniswap V2 pools → viem-based indexer (reorg-aware, idempotent, PostgreSQL) → Next.js app (wagmi/viem) with a custom TradingView datafeed. The blockchain is the source of truth; the database is only an index/cache, and critical values (tax rates, reserves, fees, lifecycle stage) are re-read from the chain.</p>
        <pre className="mono neu-inset mt-4 overflow-x-auto p-4 text-[11.5px] leading-relaxed text-muted">{`contracts/src
  TokenFactory      launches (no owner, immutable config)
  ERC20Token        1B fixed supply, AMM-aware 0-4% buy/sell tax
  FeeDistributor    10% protocol / 90% creator·burn·holders
  HolderRewards     pull-based reward accumulator
  LiquidityManager  seeds pool, locks LP forever, opens trading
  DevBuyController  optional 4% creator purchase (never gates trading)
  LaunchFeeManager  USD 0.50 in ETH via OracleAdapter
  OracleAdapter     validated Chainlink feed (decimals, >0, fresh, complete round)`}</pre>
      </Panel>
      <Panel title="Token economics & FDV">
        <p className="text-[13px] leading-relaxed text-muted">Fixed supply 1,000,000,000 × 10¹⁸, minted once. FDV = price × supply and is <b className="text-fg">not</b> liquidity. Liquidity is the quote asset actually deposited; since 100% of supply enters the pool, FDV equals the USD value of the quote deposit. Market cap is never shown because circulating supply cannot be verified. No virtual reserves, no bonding curve.</p>
      </Panel>
      <Panel title="Tax & distribution">
        <p className="text-[13px] leading-relaxed text-muted">Buy and sell tax are independent (0-4%), validated on-chain, lowerable only. Tax is taken in token units on transfers from/to the single registered pair and sent to the FeeDistributor. Wallet-to-wallet transfers are untaxed. Example (spec): 1000 collected → protocol 100, creator 450, burn 180, holders 270. Rounding: protocol = floor(10%), creator & burn floor of remainder, holders get the remainder so buckets always sum exactly. Known Uniswap V2 limitation: third-party LP add/remove through the router is indistinguishable from sell/buy and is taxed; launch liquidity is exempt and locked.</p>
      </Panel>
      <Panel title="Dev Buy">
        <p className="text-[13px] leading-relaxed text-muted">Optional, one-shot, ≤ 4% (40,000,000 net tokens) for the creator, executed as a real swap in the pool (optionally in the same transaction as liquidity initialisation, right after trading opens). The cap applies only to this designated purchase. Public trading depends only on liquidity initialisation: invariant-tested and fork-tested with Dev Buy available, skipped and completed.</p>
      </Panel>
      <Panel title="Launch lifecycle">
        <p className="text-[13px] leading-relaxed text-muted">CREATED → DEPLOYED → LIQUIDITY_INITIALIZED → PUBLIC_TRADING_ACTIVE; Dev Buy: AVAILABLE → COMPLETED | SKIPPED (independent). Two transactions, explicitly not atomic: resume from /launch/&lt;token&gt;. PAUSED_FOR_SECURITY is intentionally not implemented on-chain - a pause switch would be a trading lock; the contracts have none.</p>
      </Panel>
      <Panel title="Privileged functions" pad={false}>
        <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>Function</th><th>Caller</th><th>Effect</th></tr></thead><tbody>{priv.map(([f, c, e]) => <tr key={f}><td className="mono !whitespace-normal">{f}</td><td className="!whitespace-normal text-muted">{c}</td><td className="!whitespace-normal text-muted">{e}</td></tr>)}</tbody></table></div>
      </Panel>
      <Panel title="Charts & data">
        <p className="text-[13px] leading-relaxed text-muted">Charts render with lightweight-charts (TradingView&apos;s open-source library, Apache-2.0) out of the box. If the licensed TradingView Advanced Charts library is installed into <span className="mono">public/charting_library/</span>, the app switches to it automatically. ERC20PAD supplies the datafeed (<span className="mono">/api/candles</span>): OHLCV from indexed swaps of the token&apos;s single pool, in USD or quote units, no synthetic candles or gap filling. Public TradingView widgets cannot display custom on-chain tokens, so they are not used.</p>
      </Panel>
      <Panel title="Methodology">
        <ul className="space-y-2 text-[13px] leading-relaxed text-muted">
          <li><b className="text-fg">PnL</b>: FIFO over swap ledger; transfers/airdrops/LP are not trades; unmatched sells are excluded and flagged; gas separate; USD from Chainlink at trade block where possible (else flagged estimated); USDC assumed $1.</li>
          <li><b className="text-fg">Leaderboard</b>: realized PnL, ROI = PnL ÷ consumed cost basis, win rate, consistency (profitable days ÷ active days, min 3), min 3 trades. Trader = tx sender of the swap (aggregator/contract wallets are attributed to the sender).</li>
          <li><b className="text-fg">Copy trading</b>: watch-and-notify - no custody, no automatic signing.</li>
          <li><b className="text-fg">Notifications</b>: in-app only, evaluated in the browser, stored locally.</li>
          <li><b className="text-fg">Indexer</b>: stores block hash per processed block, detects reorgs, rolls back derived rows and replays; unique (tx, log) keys make replays idempotent. Status at /api/indexer.</li>
        </ul>
      </Panel>
      <Panel title="Known limitations">
        <ul className="list-disc space-y-1.5 pl-5 text-[13px] leading-relaxed text-muted">
          <li>Contracts are unaudited; Slither/formal verification not run. Do not use with real funds.</li>
          <li>One pool per token (no multi-pair, avoids fragmentation). WBTC requires a configured Sepolia WBTC address (none canonical).</li>
          <li>No limit orders / order book (no execution infrastructure). Market orders via Uniswap V2 router only.</li>
          <li>Tax is paid in token units; fees are not auto-swapped to ETH (avoids sandwiches and swap risk).</li>
          <li>ENS resolves only through Sepolia ENS; wallet interaction graphs are not implemented.</li>
          <li>Mainnet is disabled everywhere; enabling it needs an explicit, separate authorisation and audit.</li>
        </ul>
      </Panel>
    </div>
  );
}
