"use client";
import { useEffect } from "react";
import { fmtUsd, short } from "@/lib/format";
import { DEFAULT_SETTINGS, KEYS, pushNotice, readStore, writeStore, type Settings } from "@/lib/store";

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Alert { id: string; token: string; symbol: string; kind: "price_above" | "price_below" | "volume24h_above" | "liquidity_above" | "liquidity_below"; value: number; fired: boolean }
export interface CopyConfig {
  leader: string; label: string; enabled: boolean; mode: "fixed" | "percent"; amount: number; maxPerTokenUsd: number; maxTotalUsd: number; maxTradeUsd: number;
  dailyLossUsd: number; maxSlippageBps: number; minLiquidityUsd: number; minVolumeUsd: number; sides: "buy" | "both"; tokenFilter: string[];
}

/**
 * In-app notification evaluator. Runs in the browser every 20s against indexed data.
 * No external channels (email/push/Telegram) are integrated - nothing is delivered outside this browser.
 * Copy trading is WATCH-AND-NOTIFY: leader swaps produce a signal; the user signs any resulting trade manually.
 */
export function AlertEngine() {
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const settings = { ...DEFAULT_SETTINGS, ...readStore<Partial<Settings>>(KEYS.settings, {}) };
        const [tr, tx] = await Promise.all([fetch("/api/tokens").then((r) => r.json()), fetch(`/api/trades?limit=200&since=${encodeURIComponent(readStore<string>("erc20pad.lastTradeCheck", new Date(Date.now() - 60_000).toISOString()))}`).then((r) => r.json())]);
        if (stop) return;
        const tokens: any[] = tr.tokens ?? [];

        // new launches
        const seen = readStore<string[] | null>("erc20pad.seen", null);
        const addrs = tokens.map((t) => t.address);
        if (seen === null) writeStore("erc20pad.seen", addrs);
        else {
          const fresh = tokens.filter((t) => !seen.includes(t.address));
          if (settings.notifyNewLaunches) for (const t of fresh) pushNotice({ kind: "new_launch", title: `New launch: ${t.symbol}`, body: `${t.name} deployed by ${short(t.creator)}`, href: `/token/${t.address}` });
          if (fresh.length) writeStore("erc20pad.seen", addrs);
        }

        // threshold alerts
        const alerts = readStore<Alert[]>(KEYS.alerts, []);
        let changed = false;
        for (const a of alerts) {
          if (a.fired) continue;
          const t = tokens.find((x) => x.address === a.token);
          if (!t) continue;
          const v = a.kind.startsWith("price") ? t.priceUsd : a.kind.startsWith("volume") ? t.volume24hUsd : t.liquidityUsd;
          if (v === null || v === undefined) continue;
          const hit = a.kind.endsWith("above") ? v >= a.value : v <= a.value;
          if (hit) {
            a.fired = true;
            changed = true;
            pushNotice({ kind: "alert", title: `Alert: ${a.symbol} ${a.kind.replace(/_/g, " ")} ${a.value}`, body: `Current value ${v}`, href: `/token/${a.token}` });
          }
        }
        if (changed) writeStore(KEYS.alerts, alerts);

        // trade-driven notifications
        const watchedTokens = readStore<string[]>(KEYS.watchTokens, []);
        const watchedWallets = readStore<{ address: string; label: string }[]>(KEYS.watchWallets, []);
        const copies = readStore<CopyConfig[]>(KEYS.copy, []).filter((c) => c.enabled);
        const done = new Set(readStore<string[]>("erc20pad.seenTrades", []));
        for (const t of [...(tx.trades ?? [])].reverse()) {
          const id = `${t.txHash}:${t.logIndex}`;
          if (done.has(id)) continue;
          done.add(id);
          const usd = t.quoteUsd ? t.quoteAmount * t.quoteUsd : null;
          const sym = t.symbol ?? short(t.token);
          if (usd !== null && usd >= settings.largeTradeUsd && watchedTokens.includes(t.token)) pushNotice({ kind: "large_trade", title: `Large ${t.side} on ${sym}: ${fmtUsd(usd)}`, body: `by ${short(t.trader)}`, href: `/token/${t.token}` });
          const w = watchedWallets.find((x) => x.address.toLowerCase() === t.trader);
          if (w) pushNotice({ kind: "wallet_activity", title: `${w.label || short(w.address)} ${t.side === "buy" ? "bought" : "sold"} ${sym}`, body: usd !== null ? fmtUsd(usd) : undefined, href: `/wallet/${t.trader}` });
          for (const c of copies) {
            if (c.leader.toLowerCase() !== t.trader) continue;
            if (c.sides === "buy" && t.side === "sell") continue;
            if (c.tokenFilter.length && !c.tokenFilter.includes(t.token)) continue;
            const view = tokens.find((x) => x.address === t.token);
            if ((view?.liquidityUsd ?? 0) < c.minLiquidityUsd || (view?.volume24hUsd ?? 0) < c.minVolumeUsd) continue;
            if (usd !== null && usd > c.maxTradeUsd * 50) continue;
            pushNotice({ kind: "copy_signal", title: `Copy signal: ${c.label || short(c.leader)} ${t.side} ${sym}`, body: "Watch-and-notify mode: review and sign the trade yourself.", href: `/trade?token=${t.token}&side=${t.side}` });
          }
        }
        writeStore("erc20pad.seenTrades", [...done].slice(-400));
        const latest = (tx.trades ?? [])[0]?.ts;
        if (latest) writeStore("erc20pad.lastTradeCheck", latest);
      } catch {
        /* network hiccup: try again next tick */
      }
    };
    const first = setTimeout(tick, 2500);
    const iv = setInterval(tick, 20_000);
    return () => {
      stop = true;
      clearTimeout(first);
      clearInterval(iv);
    };
  }, []);
  return null;
}
