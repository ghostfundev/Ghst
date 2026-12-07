"use client";
import { useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { CHAIN_ID, cfg } from "@/lib/config";
import { friendlyError } from "@/lib/errors";
import { Badge, Button, Empty, SkeletonRows } from "./ui";

/** Reusable UI states. Every page uses these instead of ad-hoc markup. */

export function ErrorState({
  title = "Something went wrong",
  message,
  onRetry,
  retryLabel = "Try again",
  children,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
  children?: React.ReactNode;
}) {
  return (
    <div role="alert" className="rounded-[10px] border border-down/40 bg-down/5 px-5 py-6 text-center">
      <div className="text-[14px] font-medium text-down">{title}</div>
      {message && <p className="mx-auto mt-1.5 max-w-md text-[12.5px] leading-relaxed text-muted">{message}</p>}
      {children}
      {onRetry && (
        <div className="mt-4">
          <RetryAction onRetry={onRetry} label={retryLabel} />
        </div>
      )}
    </div>
  );
}

/** Error state for a failed API load. The technical error is reduced to a plain sentence. */
export function LoadError({ error, onRetry, what = "data" }: { error: unknown; onRetry?: () => void; what?: string }) {
  return <ErrorState title={`Could not load ${what}`} message={friendlyError(error, "The server did not respond. Check your connection and try again.")} onRetry={onRetry} />;
}

export function EmptyState({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <Empty title={title} action={action}>
      {children}
    </Empty>
  );
}

export function LoadingState({ label = "Loading", rows = 4 }: { label?: string; rows?: number }) {
  return (
    <div aria-busy="true" aria-live="polite">
      <SkeletonRows rows={rows} />
      <p className="text-center text-[11.5px] text-faint">{label}</p>
    </div>
  );
}

export function RetryAction({ onRetry, label = "Retry" }: { onRetry: () => void; label?: string }) {
  return (
    <Button size="sm" onClick={onRetry}>
      ↻ {label}
    </Button>
  );
}

/** Wallet + network status, one line, no technical noise. */
export function ConnectionStatus() {
  const { isConnected, chainId } = useAccount();
  if (!isConnected) return <Badge tone="neutral">Wallet not connected</Badge>;
  if (chainId !== CHAIN_ID) return <Badge tone="down">Wrong network · switch to Sepolia</Badge>;
  return <Badge tone="up">Connected · Sepolia</Badge>;
}

/** Shown while the device is offline; transactions are disabled. */
export function OfflineNotice() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const up = () => setOffline(false);
    const down = () => setOffline(true);
    setOffline(!navigator.onLine);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);
  if (!offline) return null;
  return (
    <div role="status" className="rounded-[10px] border border-warn/40 bg-warn/5 px-4 py-3 text-[12.5px] text-warn">
      You are offline. Launches and transactions are paused until the connection returns.
    </div>
  );
}

/** A feature that cannot run in this deployment, with a plain-language reason. */
export function UnavailableFeature({ title, reason }: { title: string; reason: string }) {
  return (
    <div className="neu-inset rounded-[10px] p-4">
      <div className="label">{title}</div>
      <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{reason}</p>
    </div>
  );
}

/** True when the configured contracts are missing (deployment not wired). */
export function contractsReady() {
  return Boolean(cfg.factory && cfg.devBuyController && cfg.launchFeeManager && cfg.liquidityManager);
}
