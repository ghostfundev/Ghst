import { and, eq, gt, lt, sql } from "drizzle-orm";
import { formatUnits, getAbiItem, type Log } from "viem";
import { db } from "@/db";
import { devBuys, feeEvents, indexerBlocks, indexerState, tokens, trades, transfers } from "@/db/schema";
import {
  devBuyAbi,
  distributorAbi,
  factoryAbi,
  feeManagerAbi,
  liquidityManagerAbi,
  pairAbi,
  rewardsAbi,
  tokenAbi,
} from "./abi";
import { quoteUsd, serverClient as client } from "./chain";
import { cfg, contractsDeployed, quoteByAddress } from "./config";

/* eslint-disable @typescript-eslint/no-explicit-any */

const BATCH = 1500;
const REORG_DEPTH = 96;

const ev = {
  tokenCreated: getAbiItem({ abi: factoryAbi, name: "TokenCreated" }),
  tradingActive: getAbiItem({ abi: factoryAbi, name: "PublicTradingActive" }),
  liqInit: getAbiItem({ abi: liquidityManagerAbi, name: "LiquidityInitialized" }),
  devExec: getAbiItem({ abi: devBuyAbi, name: "DevBuyExecuted" }),
  devSkip: getAbiItem({ abi: devBuyAbi, name: "DevBuySkipped" }),
  launchFee: getAbiItem({ abi: feeManagerAbi, name: "LaunchFeeCharged" }),
  transfer: getAbiItem({ abi: tokenAbi, name: "Transfer" }),
  tax: getAbiItem({ abi: tokenAbi, name: "TaxCollected" }),
  swap: getAbiItem({ abi: pairAbi, name: "Swap" }),
  sync: getAbiItem({ abi: pairAbi, name: "Sync" }),
  distributed: getAbiItem({ abi: distributorAbi, name: "Distributed" }),
  creatorW: getAbiItem({ abi: distributorAbi, name: "CreatorWithdrawn" }),
  protocolC: getAbiItem({ abi: distributorAbi, name: "ProtocolCollected" }),
  claimed: getAbiItem({ abi: rewardsAbi, name: "Claimed" }),
};

async function getState(key: string) {
  const r = await db.select().from(indexerState).where(eq(indexerState.key, key));
  return r[0]?.value;
}
async function setState(key: string, value: string) {
  await db.insert(indexerState).values({ key, value }).onConflictDoUpdate({ target: indexerState.key, set: { value } });
}

async function insertChunked<T extends Record<string, unknown>>(table: any, rows: T[]) {
  for (let i = 0; i < rows.length; i += 400) {
    await db.insert(table).values(rows.slice(i, i + 400) as any).onConflictDoNothing();
  }
}

const lc = (s: string) => s.toLowerCase();
const human = (v: bigint, d: number) => Number(formatUnits(v, d));

/** Roll back everything above `safeBlock` (reorg handling). Replay then re-indexes the canonical chain. */
export async function rollback(safeBlock: number) {
  await db.delete(trades).where(gt(trades.blockNumber, safeBlock));
  await db.delete(transfers).where(gt(transfers.blockNumber, safeBlock));
  await db.delete(devBuys).where(gt(devBuys.blockNumber, safeBlock));
  await db.delete(feeEvents).where(gt(feeEvents.blockNumber, safeBlock));
  await db.delete(tokens).where(gt(tokens.createdBlock, safeBlock));
  await db.update(tokens).set({ stage: "DEPLOYED", activeBlock: null, tradingActiveAt: null }).where(gt(tokens.activeBlock, safeBlock));
  await db.update(tokens).set({ devBuyStatus: "AVAILABLE", devBuyBlock: null }).where(gt(tokens.devBuyBlock, safeBlock));
  await db.update(tokens).set({ reserveToken: null, reserveQuote: null, reserveBlock: null }).where(gt(tokens.reserveBlock, safeBlock));
  await db.delete(indexerBlocks).where(gt(indexerBlocks.number, safeBlock));
  await setState("lastBlock", String(safeBlock));
  await setState("lastReorgAt", new Date().toISOString());
  await setState("lastReorgSafeBlock", String(safeBlock));
}

async function detectReorg(cursor: number): Promise<number | null> {
  const rows = await db.select().from(indexerBlocks).orderBy(sql`${indexerBlocks.number} desc`).limit(REORG_DEPTH);
  if (!rows.length) return null;
  for (const r of rows) {
    const b = await client.getBlock({ blockNumber: BigInt(r.number) }).catch(() => null);
    if (b && b.hash === r.hash) return r.number === cursor ? null : r.number;
  }
  return Math.max(0, cursor - REORG_DEPTH);
}

type Info = {
  address: string;
  pair: string;
  quote: string;
  quoteDecimals: number;
  token0IsToken: boolean;
  feeDistributor: string;
  rewards: string;
};

async function processRange(from: bigint, to: bigint) {
  const fromBlock = from;
  const toBlock = to;
  const blockCache = new Map<bigint, { hash: string; ts: Date }>();
  const blk = async (n: bigint) => {
    let b = blockCache.get(n);
    if (!b) {
      const r = await client.getBlock({ blockNumber: n });
      b = { hash: r.hash, ts: new Date(Number(r.timestamp) * 1000) };
      blockCache.set(n, b);
    }
    return b;
  };

  // ---- protocol-level contracts
  const [factoryLogs, lmLogs, dbcLogs, fmLogs] = (await Promise.all([
    client.getLogs({ address: cfg.factory!, events: [ev.tokenCreated, ev.tradingActive], fromBlock, toBlock }),
    client.getLogs({ address: cfg.liquidityManager!, event: ev.liqInit, fromBlock, toBlock }),
    client.getLogs({ address: cfg.devBuyController!, events: [ev.devExec, ev.devSkip], fromBlock, toBlock }),
    client.getLogs({ address: cfg.launchFeeManager!, event: ev.launchFee, fromBlock, toBlock }),
  ])) as any[][];

  for (const l of factoryLogs.filter((x) => x.eventName === "TokenCreated")) {
    const a = l.args;
    const b = await blk(l.blockNumber);
    const known = quoteByAddress(a.quote);
    let qd = known?.decimals;
    if (qd === undefined) qd = Number(await client.readContract({ address: a.quote, abi: tokenAbi, functionName: "decimals" }));
    await db.insert(tokens).values({
      address: lc(a.token), name: a.name, symbol: a.symbol, creator: lc(a.creator), quote: lc(a.quote), quoteDecimals: qd,
      pair: lc(a.pair), token0IsToken: lc(a.token) < lc(a.quote), feeDistributor: lc(a.feeDistributor), rewards: lc(a.rewards),
      buyTaxBps: a.buyTaxBps, sellTaxBps: a.sellTaxBps, creatorBps: a.creatorBps, burnBps: a.burnBps, holderBps: a.holderBps,
      createdBlock: Number(l.blockNumber), createdTx: l.transactionHash, createdAt: b.ts,
    }).onConflictDoNothing();
  }
  for (const l of factoryLogs.filter((x) => x.eventName === "PublicTradingActive")) {
    const b = await blk(l.blockNumber);
    await db.update(tokens).set({ stage: "PUBLIC_TRADING_ACTIVE", activeBlock: Number(l.blockNumber), tradingActiveAt: b.ts }).where(eq(tokens.address, lc(l.args.token)));
  }
  for (const l of lmLogs) {
    const a = l.args;
    const b = await blk(l.blockNumber);
    const t = (await db.select().from(tokens).where(eq(tokens.address, lc(a.token))))[0];
    const qd = t?.quoteDecimals ?? 18;
    await db.update(tokens).set({
      initialQuote: human(a.quoteAmount, qd), initialTokens: human(a.tokenAmount, 18),
      reserveQuote: human(a.quoteAmount, qd), reserveToken: human(a.tokenAmount, 18), reserveBlock: Number(l.blockNumber),
    }).where(eq(tokens.address, lc(a.token)));
    await insertChunked(feeEvents, [{ txHash: l.transactionHash, logIndex: l.logIndex, blockNumber: Number(l.blockNumber), blockHash: b.hash, ts: b.ts, token: lc(a.token), kind: "liquidity_init", account: lc(a.pair), amount: String(a.quoteAmount), holderAmt: String(a.tokenAmount), burnAmt: String(a.lpLocked) }]);
  }
  const execTxs: { tx: string; token: string }[] = [];
  for (const l of dbcLogs) {
    const a = l.args;
    const b = await blk(l.blockNumber);
    const executed = l.eventName === "DevBuyExecuted";
    await insertChunked(devBuys, [{
      txHash: l.transactionHash, logIndex: l.logIndex, blockNumber: Number(l.blockNumber), blockHash: b.hash, ts: b.ts,
      token: lc(a.token), creator: lc(a.creator), kind: executed ? "executed" : "skipped",
      quoteSpent: executed ? String(a.quoteSpent) : null, tokensReceived: executed ? String(a.tokensReceived) : null,
    }]);
    await db.update(tokens).set({ devBuyStatus: executed ? "COMPLETED" : "SKIPPED", devBuyBlock: Number(l.blockNumber) }).where(eq(tokens.address, lc(a.token)));
    if (executed) execTxs.push({ tx: l.transactionHash, token: lc(a.token) });
  }
  for (const l of fmLogs) {
    const b = await blk(l.blockNumber);
    await insertChunked(feeEvents, [{ txHash: l.transactionHash, logIndex: l.logIndex, blockNumber: Number(l.blockNumber), blockHash: b.hash, ts: b.ts, token: lc(l.args.token), kind: "launch_fee", account: lc(l.args.payer), amount: String(l.args.feeWei) }]);
  }

  // ---- per-token contracts
  const all = await db.select().from(tokens);
  if (!all.length) return;
  const byToken = new Map<string, Info>(all.map((t) => [t.address, t]));
  const byPair = new Map<string, Info>(all.map((t) => [t.pair, t]));
  const byDist = new Map<string, Info>(all.map((t) => [t.feeDistributor, t]));
  const byRewards = new Map<string, Info>(all.map((t) => [t.rewards, t]));

  const [tokLogs, pairLogs, distLogs, rewLogs] = (await Promise.all([
    client.getLogs({ address: all.map((t) => t.address as `0x${string}`), events: [ev.transfer, ev.tax], fromBlock, toBlock }),
    client.getLogs({ address: all.map((t) => t.pair as `0x${string}`), events: [ev.swap, ev.sync], fromBlock, toBlock }),
    client.getLogs({ address: all.map((t) => t.feeDistributor as `0x${string}`), events: [ev.distributed, ev.creatorW, ev.protocolC], fromBlock, toBlock }),
    client.getLogs({ address: all.map((t) => t.rewards as `0x${string}`), event: ev.claimed, fromBlock, toBlock }),
  ])) as Log[][] as any[][];

  const taxByTx = new Map<string, bigint>();
  const tRows: any[] = [];
  for (const l of tokLogs) {
    const b = await blk(l.blockNumber);
    if (l.eventName === "Transfer") {
      tRows.push({ txHash: l.transactionHash, logIndex: l.logIndex, blockNumber: Number(l.blockNumber), blockHash: b.hash, ts: b.ts, token: lc(l.address), from: lc(l.args.from), to: lc(l.args.to), value: String(l.args.value) });
    } else {
      const k = `${l.transactionHash}:${lc(l.address)}`;
      taxByTx.set(k, (taxByTx.get(k) ?? BigInt(0)) + l.args.amount);
    }
  }
  await insertChunked(transfers, tRows);

  const fRows: any[] = [];
  for (const l of distLogs) {
    const t = byDist.get(lc(l.address))!;
    const b = await blk(l.blockNumber);
    const base = { txHash: l.transactionHash, logIndex: l.logIndex, blockNumber: Number(l.blockNumber), blockHash: b.hash, ts: b.ts, token: t.address };
    if (l.eventName === "Distributed") fRows.push({ ...base, kind: "distributed", amount: String(l.args.amount), protocolAmt: String(l.args.protocol), creatorAmt: String(l.args.creator), burnAmt: String(l.args.burned), holderAmt: String(l.args.holders) });
    else if (l.eventName === "CreatorWithdrawn") fRows.push({ ...base, kind: "creator_withdrawn", account: lc(l.args.creator), amount: String(l.args.amount) });
    else fRows.push({ ...base, kind: "protocol_collected", account: lc(l.args.treasury), amount: String(l.args.amount) });
  }
  for (const l of rewLogs) {
    const t = byRewards.get(lc(l.address))!;
    const b = await blk(l.blockNumber);
    fRows.push({ txHash: l.transactionHash, logIndex: l.logIndex, blockNumber: Number(l.blockNumber), blockHash: b.hash, ts: b.ts, token: t.address, kind: "reward_claimed", account: lc(l.args.account), amount: String(l.args.amount) });
  }
  await insertChunked(feeEvents, fRows);

  // ---- swaps -> trades (attributed to tx.from; tax from TaxCollected in the same tx)
  const txCache = new Map<string, { from: string; gasEth: number }>();
  const gasCharged = new Set<string>();
  const tradeRows: any[] = [];
  const lastSync = new Map<string, any>();
  for (const l of pairLogs) {
    const info = byPair.get(lc(l.address));
    if (!info) continue;
    if (l.eventName === "Sync") {
      lastSync.set(info.address, l);
      continue;
    }
    const a = l.args;
    const tokenIn = info.token0IsToken ? a.amount0In : a.amount1In;
    const tokenOut = info.token0IsToken ? a.amount0Out : a.amount1Out;
    const quoteIn = info.token0IsToken ? a.amount1In : a.amount0In;
    const quoteOut = info.token0IsToken ? a.amount1Out : a.amount0Out;
    const isBuy = tokenOut > BigInt(0) && quoteIn > BigInt(0);
    const isSell = tokenIn > BigInt(0) && quoteOut > BigInt(0);
    if (!isBuy && !isSell) continue;

    let tx = txCache.get(l.transactionHash);
    if (!tx) {
      const [t, r] = await Promise.all([client.getTransaction({ hash: l.transactionHash }), client.getTransactionReceipt({ hash: l.transactionHash })]);
      tx = { from: lc(t.from), gasEth: Number(formatUnits(r.gasUsed * r.effectiveGasPrice, 18)) };
      txCache.set(l.transactionHash, tx);
    }
    const taxKey = `${l.transactionHash}:${info.address}`;
    const tax = taxByTx.get(taxKey) ?? BigInt(0);
    taxByTx.delete(taxKey);
    const b = await blk(l.blockNumber);
    const usd = await quoteUsd(info.quote, Number(l.blockNumber));
    const qH = human(isBuy ? quoteIn : quoteOut, info.quoteDecimals);
    const poolTokens = human(isBuy ? tokenOut : tokenIn, 18);
    const netTokens = isBuy ? human(tokenOut - tax, 18) : human(tokenIn + tax, 18);
    const gasFirst = !gasCharged.has(l.transactionHash);
    gasCharged.add(l.transactionHash);
    tradeRows.push({
      txHash: l.transactionHash, logIndex: l.logIndex, blockNumber: Number(l.blockNumber), blockHash: b.hash, ts: b.ts,
      token: info.address, pair: info.pair, trader: tx.from, side: isBuy ? "buy" : "sell",
      tokenAmount: netTokens, quoteAmount: qH, price: poolTokens > 0 ? qH / poolTokens : 0,
      quoteUsd: usd.usd, usdSource: usd.source, taxTokens: human(tax, 18), gasEth: gasFirst ? tx.gasEth : 0,
      isDevBuy: execTxs.some((e) => e.tx === l.transactionHash && e.token === info.address),
    });
  }
  await insertChunked(trades, tradeRows);

  for (const [token, l] of lastSync) {
    const info = byToken.get(token)!;
    const rT = info.token0IsToken ? l.args.reserve0 : l.args.reserve1;
    const rQ = info.token0IsToken ? l.args.reserve1 : l.args.reserve0;
    await db.update(tokens).set({ reserveToken: human(rT, 18), reserveQuote: human(rQ, info.quoteDecimals), reserveBlock: Number(l.blockNumber) })
      .where(and(eq(tokens.address, token), sql`coalesce(${tokens.reserveBlock}, 0) <= ${Number(l.blockNumber)}`));
  }
}

const g = globalThis as typeof globalThis & { __indexerRunning?: boolean; __indexerTimer?: ReturnType<typeof setInterval> };

export async function syncOnce(maxBatches = 40) {
  if (!contractsDeployed) return { ok: true, skipped: "Contracts are not configured (NEXT_PUBLIC_FACTORY_ADDRESS etc.)" };
  if (g.__indexerRunning) return { ok: true, skipped: "sync already running" };
  g.__indexerRunning = true;
  try {
    const head = Number(await client.getBlockNumber());
    const startEnv = Number(process.env.INDEXER_START_BLOCK || 0);
    const startBlock = Math.max(cfg.factoryDeployBlock, startEnv, 1) - 1;
    let cursor = Number((await getState("lastBlock")) ?? startBlock);

    const safe = await detectReorg(cursor);
    if (safe !== null) {
      await rollback(safe);
      cursor = safe;
    }

    let processed = 0;
    for (let i = 0; i < maxBatches && cursor < head; i++) {
      const from = cursor + 1;
      const to = Math.min(head, from + BATCH - 1);
      await processRange(BigInt(from), BigInt(to));
      const hb = await client.getBlock({ blockNumber: BigInt(to) });
      await db.insert(indexerBlocks).values({ number: to, hash: hb.hash }).onConflictDoUpdate({ target: indexerBlocks.number, set: { hash: hb.hash } });
      await db.delete(indexerBlocks).where(lt(indexerBlocks.number, to - REORG_DEPTH * 2));
      await setState("lastBlock", String(to));
      processed += to - cursor;
      cursor = to;
    }
    await setState("headBlock", String(head));
    await setState("lastRunAt", new Date().toISOString());
    await setState("lastError", "");
    return { ok: true, head, cursor, processed, reorgRolledBackTo: safe };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await setState("lastError", msg.slice(0, 500)).catch(() => {});
    return { ok: false, error: msg };
  } finally {
    g.__indexerRunning = false;
  }
}

export function startIndexerLoop() {
  if (g.__indexerTimer || !contractsDeployed) return;
  const every = Number(process.env.INDEXER_POLL_MS || 15000);
  g.__indexerTimer = setInterval(() => void syncOnce(), every);
  void syncOnce();
}

export async function indexerStatus() {
  const rows = await db.select().from(indexerState);
  const s = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    configured: contractsDeployed,
    lastBlock: s.lastBlock ? Number(s.lastBlock) : null,
    headBlock: s.headBlock ? Number(s.headBlock) : null,
    lastRunAt: s.lastRunAt ?? null,
    lastError: s.lastError || null,
    lastReorgAt: s.lastReorgAt ?? null,
  };
}
