import {
  bigint,
  boolean,
  doublePrecision,
  index,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * The database is an INDEX / CACHE of on-chain events. The blockchain is the source of truth.
 * Every event table carries blockNumber + blockHash so the indexer can roll back on reorgs and replay idempotently
 * (unique txHash+logIndex).
 */

export const tokens = pgTable("tokens", {
  address: text("address").primaryKey(),
  name: text("name").notNull(),
  symbol: text("symbol").notNull(),
  creator: text("creator").notNull(),
  quote: text("quote").notNull(),
  quoteDecimals: integer("quote_decimals").notNull(),
  pair: text("pair").notNull(),
  token0IsToken: boolean("token0_is_token").notNull(),
  feeDistributor: text("fee_distributor").notNull(),
  rewards: text("rewards").notNull(),
  buyTaxBps: integer("buy_tax_bps").notNull(),
  sellTaxBps: integer("sell_tax_bps").notNull(),
  creatorBps: integer("creator_bps").notNull(),
  burnBps: integer("burn_bps").notNull(),
  holderBps: integer("holder_bps").notNull(),
  stage: text("stage").notNull().default("DEPLOYED"),
  devBuyStatus: text("dev_buy_status").notNull().default("AVAILABLE"),
  createdBlock: bigint("created_block", { mode: "number" }).notNull(),
  createdTx: text("created_tx").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  activeBlock: bigint("active_block", { mode: "number" }),
  tradingActiveAt: timestamp("trading_active_at", { withTimezone: true }),
  devBuyBlock: bigint("dev_buy_block", { mode: "number" }),
  initialQuote: doublePrecision("initial_quote"),
  initialTokens: doublePrecision("initial_tokens"),
  reserveToken: doublePrecision("reserve_token"),
  reserveQuote: doublePrecision("reserve_quote"),
  reserveBlock: bigint("reserve_block", { mode: "number" }),
}, (t) => [index("tokens_creator_idx").on(t.creator), index("tokens_created_idx").on(t.createdAt)]);

export const tokenMetadata = pgTable("token_metadata", {
  token: text("token").primaryKey(),
  description: text("description"),
  website: text("website"),
  twitter: text("twitter"),
  telegram: text("telegram"),
  other: text("other"),
  logo: text("logo"),
  signer: text("signer").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const trades = pgTable("trades", {
  id: serial("id").primaryKey(),
  txHash: text("tx_hash").notNull(),
  logIndex: integer("log_index").notNull(),
  blockNumber: bigint("block_number", { mode: "number" }).notNull(),
  blockHash: text("block_hash").notNull(),
  ts: timestamp("ts", { withTimezone: true }).notNull(),
  token: text("token").notNull(),
  pair: text("pair").notNull(),
  trader: text("trader").notNull(), // tx.from of the swap transaction
  side: text("side").notNull(), // buy | sell
  tokenAmount: doublePrecision("token_amount").notNull(), // net to/from trader, human units
  quoteAmount: doublePrecision("quote_amount").notNull(), // human units of the quote asset
  price: doublePrecision("price").notNull(), // quote per token (execution)
  quoteUsd: doublePrecision("quote_usd"),
  usdSource: text("usd_source"), // stable_peg | chainlink_at_block | chainlink_latest_estimate
  taxTokens: doublePrecision("tax_tokens").notNull().default(0),
  gasEth: doublePrecision("gas_eth").notNull().default(0),
  isDevBuy: boolean("is_dev_buy").notNull().default(false),
}, (t) => [
  uniqueIndex("trades_tx_log_uq").on(t.txHash, t.logIndex),
  index("trades_token_ts_idx").on(t.token, t.ts),
  index("trades_trader_idx").on(t.trader),
  index("trades_block_idx").on(t.blockNumber),
]);

export const transfers = pgTable("transfers", {
  id: serial("id").primaryKey(),
  txHash: text("tx_hash").notNull(),
  logIndex: integer("log_index").notNull(),
  blockNumber: bigint("block_number", { mode: "number" }).notNull(),
  blockHash: text("block_hash").notNull(),
  ts: timestamp("ts", { withTimezone: true }).notNull(),
  token: text("token").notNull(),
  from: text("from_addr").notNull(),
  to: text("to_addr").notNull(),
  value: numeric("value", { precision: 78, scale: 0 }).notNull(),
}, (t) => [
  uniqueIndex("transfers_tx_log_uq").on(t.txHash, t.logIndex),
  index("transfers_token_idx").on(t.token),
  index("transfers_to_idx").on(t.to),
  index("transfers_from_idx").on(t.from),
  index("transfers_block_idx").on(t.blockNumber),
]);

export const devBuys = pgTable("dev_buys", {
  id: serial("id").primaryKey(),
  txHash: text("tx_hash").notNull(),
  logIndex: integer("log_index").notNull(),
  blockNumber: bigint("block_number", { mode: "number" }).notNull(),
  blockHash: text("block_hash").notNull(),
  ts: timestamp("ts", { withTimezone: true }).notNull(),
  token: text("token").notNull(),
  creator: text("creator").notNull(),
  kind: text("kind").notNull(), // executed | skipped
  quoteSpent: numeric("quote_spent", { precision: 78, scale: 0 }),
  tokensReceived: numeric("tokens_received", { precision: 78, scale: 0 }),
}, (t) => [uniqueIndex("dev_buys_tx_log_uq").on(t.txHash, t.logIndex), index("dev_buys_token_idx").on(t.token)]);

export const feeEvents = pgTable("fee_events", {
  id: serial("id").primaryKey(),
  txHash: text("tx_hash").notNull(),
  logIndex: integer("log_index").notNull(),
  blockNumber: bigint("block_number", { mode: "number" }).notNull(),
  blockHash: text("block_hash").notNull(),
  ts: timestamp("ts", { withTimezone: true }).notNull(),
  token: text("token").notNull(),
  // distributed | creator_withdrawn | protocol_collected | reward_claimed | launch_fee | liquidity_init
  kind: text("kind").notNull(),
  account: text("account"),
  amount: numeric("amount", { precision: 78, scale: 0 }),
  protocolAmt: numeric("protocol_amt", { precision: 78, scale: 0 }),
  creatorAmt: numeric("creator_amt", { precision: 78, scale: 0 }),
  burnAmt: numeric("burn_amt", { precision: 78, scale: 0 }),
  holderAmt: numeric("holder_amt", { precision: 78, scale: 0 }),
}, (t) => [
  uniqueIndex("fee_events_tx_log_uq").on(t.txHash, t.logIndex),
  index("fee_events_token_idx").on(t.token),
  index("fee_events_block_idx").on(t.blockNumber),
]);

export const indexerState = pgTable("indexer_state", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const indexerBlocks = pgTable("indexer_blocks", {
  number: bigint("number", { mode: "number" }).primaryKey(),
  hash: text("hash").notNull(),
});
