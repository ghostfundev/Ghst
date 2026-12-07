import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Footer, Nav } from "@/components/Nav";

export const metadata: Metadata = {
  title: "ERC20PAD — Ethereum token launchpad & trading terminal",
  description: "Launch fixed-supply ERC-20 tokens with transparent buy/sell tax, real AMM liquidity and a TradingView-powered terminal. Ethereum Sepolia.",
};
export const viewport: Viewport = { themeColor: "#0d0e10" };

const themeInit = `try{var s=JSON.parse(localStorage.getItem('erc20pad.settings')||'{}');document.documentElement.setAttribute('data-theme',s.theme==='light'?'light':'dark')}catch(e){document.documentElement.setAttribute('data-theme','dark')}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body>
        <Providers>
          <Nav />
          <main className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6">
            <ErrorBoundary>{children}</ErrorBoundary>
          </main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
