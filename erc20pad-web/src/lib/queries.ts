import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { devBuys, feeEvents, tokenMetadata, tokens } from "@/db/schema";
import { quoteUsd, type UsdQuote } from "./chain";
import { cfg, quoteByAddress, TOTAL_SUPPLY } from "./config";

/* eslint-disable @typescript-eslint/no-explicit-any */

const DEAD = "0x000000000000000000000000000000000000dead";
const ZERO = "0x0000000000000000000000000000000000000000";

export interface TokenView {
  address: string;
  name: string;
  symbol: string;
  logo: string | null;
  creator: string;
  quote: string;
  quoteSymbol: string;
  quoteDecimals: number;
  pair: string;
  stage: string;
  devBuyStatus: string;
  buyTaxBps: number;
  sellTaxBps: number;
  creatorBps: number;
  burnBps: number;
  holderBps: number;
  createdAt: string;
  tradingActiveAt: string | null;
  priceQuote: number | null;
  priceUsd: number | null;
  priceSource: string;
  change24h: number | null;
  volume24hUsd: number;
  volumeTotalUsd: number;
  trades24h: number;
  tradesTotal: number;
  quoteReserve: number | null;
  tokenReserve: number | null;
  liquidityUsd: number | null;
  fdvUsd: number | null;
  circulatingSupply: number;
  holders: number;
  burned: number;
  quoteUsd: number | null;
  quoteUsdSource: string;
}

const rowsOf = (r: any): any[] => (r.rows ?? r) as any[];

export async function holderBalances(tokenAddr?: string) {
  const filter = tokenAddr ? sql`where token = ${tokenAddr}` : sql``;
  const r = await db.execute(sql`
    select x.token, x.addr, sum(x.delta)::text as bal from (
      select token, to_addr as addr, value as delta from transfers ${filter}
      union all
      select token, from_addr as addr, -value as delta from transfers ${filter}
    ) x group by x.token, x.addr having sum(x.delta) > 0`);
  const infra = new Map<string, Set<string>>();
  const all = await db.select().from(tokens);
  for (const t of all) {
    infra.set(t.address, new Set([t.pair, t.feeDistributor, t.rewards, t.address, DEAD, ZERO, (cfg.liquidityManager ?? "").toLowerCase(), (cfg.devBuyController ?? "").toLowerCase(), (cfg.factory ?? "").toLowerCase()]));
  }
  return rowsOf(r).filter((x) => !infra.get(x.token)?.has(x.addr)) as { token: string; addr: string; bal: string }[];
}

export async function getTokenViews(): Promise<TokenView[]> {
  const all = await db.select().from(tokens).orderBy(desc(tokens.createdAt)).limit(500);
  if (!all.length) return [];
  const [meta, statsR, priceAgoR, lastR, holders, burnR] = await Promise.all([
    db.select({ token: tokenMetadata.token, logo: tokenMetadata.logo }).from(tokenMetadata),
    db.execute(sql`select token,
        coalesce(sum(quote_amount*coalesce(quote_usd,0)) filter (where ts > now() - interval '24 hours'),0) as vol24,
        coalesce(sum(quote_amount*coalesce(quote_usd,0)),0) as voltot,
        count(*) filter (where ts > now() - interval '24 hours') as n24, count(*) as ntot
      from trades group by token`),
    db.execute(sql`select distinct on (token) token, price from trades where ts <= now() - interval '24 hours' order by token, block_number desc, log_index desc`),
    db.execute(sql`select distinct on (token) token, price from trades order by token, block_number desc, log_index desc`),
    holderBalances(),
    db.execute(sql`select token, coalesce(sum(burn_amt),0)::text as burned from fee_events where kind='distributed' group by token`),
  ]);
  const logos = new Map(meta.map((m) => [m.token, m.logo]));
  const stats = new Map(rowsOf(statsR).map((r) => [r.token, r]));
  const ago = new Map(rowsOf(priceAgoR).map((r) => [r.token, Number(r.price)]));
  const last = new Map(rowsOf(lastR).map((r) => [r.token, Number(r.price)]));
  const hc = new Map<string, number>();
  for (const h of holders) hc.set(h.token, (hc.get(h.token) ?? 0) + 1);
  const burned = new Map(rowsOf(burnR).map((r) => [r.token, Number(BigInt(String(r.burned).split(".")[0])) / 1e18]));

  const usdCache = new Map<string, UsdQuote>();
  for (const q of new Set(all.map((t) => t.quote))) usdCache.set(q, await quoteUsd(q));

  return all.map((t) => {
    const s = stats.get(t.address);
    const u = usdCache.get(t.quote)!;
    const fromPool = t.reserveQuote && t.reserveToken ? t.reserveQuote / t.reserveToken : null;
    const priceQuote = fromPool ?? last.get(t.address) ?? null;
    const priceUsd = priceQuote !== null && u.usd !== null ? priceQuote * u.usd : null;
    const base = ago.get(t.address) ?? (t.initialQuote && t.initialTokens ? t.initialQuote / t.initialTokens : null);
    const change = priceQuote !== null && base ? ((priceQuote - base) / base) * 100 : null;
    const b = burned.get(t.address) ?? 0;
    const supply = TOTAL_SUPPLY - b;
    return {
      address: t.address, name: t.name, symbol: t.symbol, logo: logos.get(t.address) ?? null, creator: t.creator,
      quote: t.quote, quoteSymbol: quoteByAddress(t.quote)?.symbol ?? "QUOTE", quoteDecimals: t.quoteDecimals, pair: t.pair,
      stage: t.stage, devBuyStatus: t.devBuyStatus, buyTaxBps: t.buyTaxBps, sellTaxBps: t.sellTaxBps,
      creatorBps: t.creatorBps, burnBps: t.burnBps, holderBps: t.holderBps,
      createdAt: t.createdAt.toISOString(), tradingActiveAt: t.tradingActiveAt?.toISOString() ?? null,
      priceQuote, priceUsd, priceSource: fromPool ? "pool reserves (last Sync)" : last.has(t.address) ? "last trade" : "unavailable",
      change24h: change, volume24hUsd: Number(s?.vol24 ?? 0), volumeTotalUsd: Number(s?.voltot ?? 0),
      trades24h: Number(s?.n24 ?? 0), tradesTotal: Number(s?.ntot ?? 0),
      quoteReserve: t.reserveQuote, tokenReserve: t.reserveToken,
      liquidityUsd: t.reserveQuote !== null && u.usd !== null ? t.reserveQuote * 2 * u.usd : null,
      fdvUsd: priceUsd !== null ? priceUsd * supply : null, circulatingSupply: supply,
      holders: hc.get(t.address) ?? 0, burned: b, quoteUsd: u.usd, quoteUsdSource: u.source,
    } satisfies TokenView;
  });
}

export async function getTokenDetail(address: string) {
  const a = address.toLowerCase();
  const views = await getTokenViews();
  const view = views.find((v) => v.address === a);
  if (!view) return null;
  const [meta, dev, fees] = await Promise.all([
    db.select().from(tokenMetadata).where(eq(tokenMetadata.token, a)),
    db.select().from(devBuys).where(eq(devBuys.token, a)).orderBy(devBuys.blockNumber),
    db.select().from(feeEvents).where(eq(feeEvents.token, a)).orderBy(desc(feeEvents.blockNumber)).limit(100),
  ]);
  const t = (await db.select().from(tokens).where(eq(tokens.address, a)))[0];
  return { view, metadata: meta[0] ?? null, devBuys: dev, feeEvents: fees, token: t };
}
