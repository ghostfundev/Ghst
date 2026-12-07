"use client";
import { useQuery } from "@tanstack/react-query";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";
import { useCallback, useRef, useState } from "react";
import { formatEther } from "viem";
import { CHAIN_ID } from "./config";
import { friendlyError } from "./errors";

/** API helper. Server error bodies are never surfaced - each status becomes one plain sentence. */
export function useApi<T>(url: string | null, refetchMs = 15000) {
  return useQuery<T>({
    queryKey: ["api", url],
    enabled: !!url,
    queryFn: async () => {
      let r: Response;
      try {
        r = await fetch(url!);
      } catch {
        throw new Error("You appear to be offline. Check your connection and try again.");
      }
      if (!r.ok) {
        const msg = r.status === 404 ? "This item was not found." : r.status === 400 ? "The request was invalid." : r.status === 429 ? "Too many requests. Wait a moment and try again." : "The server had a problem. Try again in a moment.";
        throw new Error(msg);
      }
      return (await r.json()) as T;
    },
    refetchInterval: refetchMs || false,
    staleTime: 5000,
  });
}

export type TxStatusName = "idle" | "awaiting_wallet" | "submitted" | "pending" | "confirmed" | "failed" | "reverted";
export interface TxState {
  status: TxStatusName;
  label?: string;
  hash?: `0x${string}`;
  blockNumber?: number;
  gasUsed?: string;
  feeEth?: string;
  error?: string;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Wallet signature != success. This hook: validates chain -> simulates -> asks the wallet -> waits for the receipt
 * and reports the real on-chain outcome (confirmed / reverted).
 */
export function useTx() {
  const { address, chainId } = useAccount();
  const client = usePublicClient();
  const { writeContractAsync } = useWriteContract();
  const [state, setState] = useState<TxState>({ status: "idle" });
  const inFlight = useRef(false);

  const run = useCallback(
    async (label: string, req: { address: `0x${string}`; abi: any; functionName: string; args?: any[]; value?: bigint; maxPriorityFeePerGas?: bigint }) => {
      // One transaction flow at a time: a double click never sends twice.
      if (inFlight.current) return null;
      if (!address) {
        setState({ status: "failed", label, error: "Connect a wallet first." });
        return null;
      }
      if (chainId !== CHAIN_ID) {
        setState({ status: "failed", label, error: "Your wallet is on the wrong network. Switch it to Ethereum Sepolia, then try again. Nothing was sent." });
        return null;
      }
      inFlight.current = true;
      try {
        setState({ status: "awaiting_wallet", label });
        const sim = await client!.simulateContract({ account: address, ...req } as any);
        const hash = await writeContractAsync(sim.request as any);
        setState({ status: "submitted", label, hash });
        setTimeout(() => setState((s) => (s.hash === hash && s.status === "submitted" ? { ...s, status: "pending" } : s)), 1200);
        const receipt = await client!.waitForTransactionReceipt({ hash, timeout: 180_000 });
        const fee = receipt.gasUsed * receipt.effectiveGasPrice;
        const base = { label, hash, blockNumber: Number(receipt.blockNumber), gasUsed: receipt.gasUsed.toString(), feeEth: formatEther(fee) };
        if (receipt.status === "success") {
          setState({ status: "confirmed", ...base });
          return receipt;
        }
        setState({ status: "reverted", ...base, error: "The transaction reverted on-chain, so nothing changed. Check the amounts and try again." });
        return null;
      } catch (e: any) {
        const rejected = /rejected|denied|4001/i.test(e?.shortMessage || e?.message || "");
        setState((s) => ({ status: "failed", label, hash: s.hash, error: rejected ? "You rejected the request in your wallet. Nothing was sent." : friendlyError(e, "The transaction could not be completed. Nothing was sent.") }));
        return null;
      } finally {
        inFlight.current = false;
      }
    },
    [address, chainId, client, writeContractAsync],
  );
  return { state, run, reset: () => setState({ status: "idle" }) };
}
