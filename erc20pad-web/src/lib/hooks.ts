"use client";
import { useQuery } from "@tanstack/react-query";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";
import { useCallback, useState } from "react";
import { formatEther } from "viem";
import { CHAIN_ID } from "./config";

export function useApi<T>(url: string | null, refetchMs = 15000) {
  return useQuery<T>({
    queryKey: ["api", url],
    enabled: !!url,
    queryFn: async () => {
      const r = await fetch(url!);
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error || `HTTP ${r.status}`);
      return j as T;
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

  const run = useCallback(
    async (label: string, req: { address: `0x${string}`; abi: any; functionName: string; args?: any[]; value?: bigint; maxPriorityFeePerGas?: bigint }) => {
      if (!address) {
        setState({ status: "failed", label, error: "Connect a wallet first." });
        return null;
      }
      if (chainId !== CHAIN_ID) {
        setState({ status: "failed", label, error: "Wrong network: switch your wallet to Ethereum Sepolia (11155111). No transaction was sent." });
        return null;
      }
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
        setState({ status: "reverted", ...base, error: "Transaction reverted on-chain." });
        return null;
      } catch (e: any) {
        const msg = (e?.shortMessage || e?.message || "Transaction failed").split("\n")[0];
        const rejected = /rejected|denied/i.test(msg);
        setState((s) => ({ status: "failed", label, hash: s.hash, error: rejected ? "Rejected in wallet." : msg }));
        return null;
      }
    },
    [address, chainId, client, writeContractAsync],
  );
  return { state, run, reset: () => setState({ status: "idle" }) };
}
