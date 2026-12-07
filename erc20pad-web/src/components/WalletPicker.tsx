"use client";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useAccount, useConnect } from "wagmi";
import { friendlyError } from "@/lib/errors";
import { Spinner } from "./ui";

const LABEL: Record<string, string> = {
  injected: "Browser wallet",
  metaMask: "MetaMask",
  coinbaseWallet: "Coinbase Wallet",
  walletConnect: "WalletConnect",
};
const HINT: Record<string, string> = {
  injected: "Extension or wallet in-app browser",
  metaMask: "App or extension",
  coinbaseWallet: "App, extension or QR code",
  walletConnect: "Scan the QR with any wallet",
};

/** Modal wallet list. Works for desktop extensions and mobile wallets (deep link / QR). */
export function WalletPicker({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { connectors, connect, isPending, error, variables } = useConnect();
  const { isConnected } = useAccount();

  useEffect(() => {
    if (open && isConnected) onClose();
  }, [open, isConnected, onClose]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;
  const list = connectors.filter((c, i) => connectors.findIndex((x) => x.id === c.id) === i);
  const pendingId = isPending ? (variables?.connector as { id?: string } | undefined)?.id : undefined;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center" onClick={onClose} role="dialog" aria-modal="true" aria-label="Connect a wallet">
      <div className="neu pop-in w-full max-w-sm p-5" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <div className="text-[15px] font-semibold">Connect a wallet</div>
          <button className="text-faint hover:text-fg" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="space-y-2">
          {list.map((c) => (
            <button key={c.uid} className="btn !h-12 w-full !justify-between" disabled={isPending} onClick={() => connect({ connector: c })}>
              <span className="text-left">
                <span className="block text-[13.5px]">{LABEL[c.id] ?? c.name}</span>
                <span className="block text-[11px] font-normal text-faint">{HINT[c.id] ?? ""}</span>
              </span>
              {isPending && pendingId === c.id ? <Spinner size={12} /> : <span className="text-faint">→</span>}
            </button>
          ))}
          {list.length === 0 && <p className="text-[12.5px] text-muted">No wallet is available in this browser. Open this site inside your wallet app, or install an extension.</p>}
        </div>
        {error && <p className="mt-3 text-[12px] text-down">{friendlyError(error, "The wallet could not be connected. Try again.")}</p>}
        <p className="mt-4 text-[11px] leading-relaxed text-faint">ERC20PAD runs on Ethereum Sepolia only. If your wallet is on another network you will be asked to switch.</p>
      </div>
    </div>,
    document.body
  );
}
