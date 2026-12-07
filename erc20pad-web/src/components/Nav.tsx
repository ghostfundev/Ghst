"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { CHAIN_ID, MAINNET_CHAIN_ID } from "@/lib/config";
import { friendlyError } from "@/lib/errors";
import { short } from "@/lib/format";
import { DEFAULT_SETTINGS, KEYS, useLocalStore, type Notice, type Settings } from "@/lib/store";
import { Button } from "./ui";

const MAIN = [
  ["/explore", "Explore"],
  ["/create", "Launch"],
  ["/trade", "Trade"],
  ["/portfolio", "Portfolio"],
  ["/leaderboard", "Leaderboard"],
  ["/copy-trading", "Copy"],
];
const MORE = [
  ["/launchpad", "Launchpad"],
  ["/wallets", "Wallet tracker"],
  ["/watchlist", "Watchlist"],
  ["/notifications", "Notifications"],
  ["/creator", "Creator dashboard"],
  ["/portfolio/pnl", "PnL analytics"],
  ["/analytics", "Protocol analytics"],
  ["/docs", "Documentation"],
  ["/settings", "Settings"],
];

export function ConnectButton() {
  const { address, chainId, isConnected } = useAccount();
  const { connectors, connect, isPending, error } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain, isPending: switching } = useSwitchChain();
  if (!isConnected)
    return (
      <div className="flex flex-col items-end">
        <Button variant="primary" size="sm" loading={isPending} onClick={() => connect({ connector: connectors[0] })}>
          Connect wallet
        </Button>
        {error && <span className="mt-1 max-w-56 text-right text-[10.5px] text-down">{friendlyError(error, "The wallet could not be connected. Try again.")}</span>}
      </div>
    );
  const wrong = chainId !== CHAIN_ID;
  return (
    <div className="flex items-center gap-2">
      {wrong && (
        <Button size="sm" variant="sell" loading={switching} onClick={() => switchChain({ chainId: CHAIN_ID })} title={chainId === MAINNET_CHAIN_ID ? "You are on Ethereum Mainnet. ERC20PAD only operates on Sepolia." : "Unsupported network"}>
          Switch to Sepolia
        </Button>
      )}
      <Button size="sm" onClick={() => disconnect()} title="Disconnect">
        <span className={`h-1.5 w-1.5 rounded-full ${wrong ? "bg-down" : "bg-up"}`} />
        {short(address)}
      </Button>
    </div>
  );
}

export function Nav() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState(false);
  const [notices] = useLocalStore<Notice[]>(KEYS.notices, []);
  const [settings, setSettings] = useLocalStore<Settings>(KEYS.settings, DEFAULT_SETTINGS);
  const unread = notices.filter((n) => !n.read).length;
  const active = (h: string) => path === h || (h !== "/" && path.startsWith(h + "/") && !MORE.some(([m]) => m !== h && path.startsWith(m) && m.length > h.length));
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-6 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="neu-inset flex h-8 w-8 items-center justify-center rounded-lg">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 2l8 4.5v9L12 20l-8-4.5v-9L12 2z" /><path d="M12 11l8-4.5M12 11v9M12 11L4 6.5" /></svg>
          </span>
          <span className="mono text-[14px] font-bold tracking-tight">ERC20PAD</span>
          <span className="mono hidden rounded border border-line px-1.5 py-0.5 text-[9.5px] uppercase tracking-widest text-warn sm:inline">Sepolia</span>
        </Link>
        <nav className="hidden items-center gap-1 lg:flex">
          {MAIN.map(([h, l]) => (
            <Link key={h} href={h} data-active={active(h)} className="chip !h-9 !px-3.5 text-[12.5px]">{l}</Link>
          ))}
          <div className="relative">
            <button className="chip !h-9 !px-3.5 text-[12.5px]" data-active={more} onClick={() => setMore((m) => !m)} aria-expanded={more}>More ▾</button>
            {more && (
              <div className="neu pop-in absolute left-0 top-11 w-56 p-2" onMouseLeave={() => setMore(false)}>
                {MORE.map(([h, l]) => (
                  <Link key={h} href={h} onClick={() => setMore(false)} className="flex items-center justify-between rounded-lg px-3 py-2 text-[12.5px] text-muted hover:bg-surf-lo hover:text-fg">
                    {l}
                    {h === "/notifications" && unread > 0 && <span className="mono rounded bg-fg px-1.5 text-[10px] text-bg">{unread}</span>}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link href="/notifications" className="btn btn-sm hidden sm:inline-flex" aria-label="Notifications">
            ◔ {unread > 0 && <span className="mono text-up">{unread}</span>}
          </Link>
          <Button size="sm" aria-label="Toggle theme" onClick={() => setSettings({ ...settings, theme: settings.theme === "dark" ? "light" : "dark" })}>
            {settings.theme === "dark" ? "☀" : "☾"}
          </Button>
          <ConnectButton />
          <Button size="sm" className="lg:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menu">☰</Button>
        </div>
      </div>
      {open && (
        <div className="neu-flat pop-in m-3 grid grid-cols-2 gap-1 p-2 lg:hidden">
          {[...MAIN, ...MORE].map(([h, l]) => (
            <Link key={h} href={h} onClick={() => setOpen(false)} className="rounded-lg px-3 py-2.5 text-[13px] text-muted hover:bg-surf-lo hover:text-fg">{l}</Link>
          ))}
        </div>
      )}
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-24 border-t border-line">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-4 px-4 py-8 text-[12px] text-faint sm:px-6">
        <span className="mono">ERC20PAD · Ethereum Sepolia testnet · contracts are unaudited</span>
        <span className="flex gap-5">
          <Link href="/docs" className="hover:text-fg">Docs</Link>
          <Link href="/analytics" className="hover:text-fg">Analytics</Link>
          <Link href="/settings" className="hover:text-fg">Settings</Link>
        </span>
      </div>
    </footer>
  );
}
