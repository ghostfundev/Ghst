"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { WagmiProvider, cookieToInitialState } from "wagmi";
import { wagmiConfig } from "@/lib/wagmi";
import { DEFAULT_SETTINGS, KEYS, useLocalStore, type Settings } from "@/lib/store";
import { AlertEngine } from "./AlertEngine";

function ThemeSync() {
  const [s] = useLocalStore<Settings>(KEYS.settings, DEFAULT_SETTINGS);
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", s.theme);
  }, [s.theme]);
  return null;
}

export function Providers({ children }: { children: ReactNode }) {
  const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } } }));
  // Read the persisted wagmi state (cookie storage, ssr) before the first client render so a
  // connected wallet survives a hard refresh instead of flashing "disconnected".
  const [initialState] = useState(() => cookieToInitialState(wagmiConfig, typeof document === "undefined" ? undefined : document.cookie));
  return (
    <WagmiProvider config={wagmiConfig} initialState={initialState}>
      <QueryClientProvider client={qc}>
        <ThemeSync />
        <AlertEngine />
        {children}
      </QueryClientProvider>
    </WagmiProvider>
  );
}
