"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { WagmiProvider } from "wagmi";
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
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={qc}>
        <ThemeSync />
        <AlertEngine />
        {children}
      </QueryClientProvider>
    </WagmiProvider>
  );
}
