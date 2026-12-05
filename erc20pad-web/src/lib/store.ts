"use client";
import { useCallback, useMemo, useSyncExternalStore } from "react";

const EVT = "erc20pad:store";

function subscribe(cb: () => void) {
  window.addEventListener(EVT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVT, cb);
    window.removeEventListener("storage", cb);
  };
}

/** Browser-local persistent state (watchlists, alerts, notifications, settings). Not synced across devices. */
export function useLocalStore<T>(key: string, initial: T): [T, (v: T | ((p: T) => T)) => void] {
  const raw = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(key) ?? "",
    () => "",
  );
  const value = useMemo(() => {
    if (!raw) return initial;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return initial;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw]);
  const set = useCallback(
    (v: T | ((p: T) => T)) => {
      const cur = (() => {
        try {
          const r = localStorage.getItem(key);
          return r ? (JSON.parse(r) as T) : initial;
        } catch {
          return initial;
        }
      })();
      const next = typeof v === "function" ? (v as (p: T) => T)(cur) : v;
      localStorage.setItem(key, JSON.stringify(next));
      window.dispatchEvent(new Event(EVT));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  return [value, set];
}

export function readStore<T>(key: string, initial: T): T {
  try {
    const r = localStorage.getItem(key);
    return r ? (JSON.parse(r) as T) : initial;
  } catch {
    return initial;
  }
}
export function writeStore<T>(key: string, v: T) {
  localStorage.setItem(key, JSON.stringify(v));
  window.dispatchEvent(new Event(EVT));
}

export interface Notice {
  id: string;
  ts: number;
  kind: string;
  title: string;
  body?: string;
  href?: string;
  read: boolean;
}
export const KEYS = {
  notices: "erc20pad.notices",
  watchTokens: "erc20pad.watch.tokens",
  watchWallets: "erc20pad.watch.wallets",
  alerts: "erc20pad.alerts",
  copy: "erc20pad.copy",
  settings: "erc20pad.settings",
  txs: "erc20pad.txs",
  drafts: "erc20pad.drafts",
};

export function pushNotice(n: Omit<Notice, "id" | "ts" | "read">) {
  const list = readStore<Notice[]>(KEYS.notices, []);
  list.unshift({ ...n, id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, ts: Date.now(), read: false });
  writeStore(KEYS.notices, list.slice(0, 200));
}

export interface Settings {
  theme: "dark" | "light";
  slippageBps: number;
  priorityGwei: string;
  largeTradeUsd: number;
  notifyNewLaunches: boolean;
}
export const DEFAULT_SETTINGS: Settings = { theme: "dark", slippageBps: 100, priorityGwei: "", largeTradeUsd: 1000, notifyNewLaunches: true };
