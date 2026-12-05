"use client";
import Link from "next/link";
import type { TokenView } from "@/lib/queries";
import { fmtPct, fmtPrice, fmtUsd, pnlColor, timeAgo } from "@/lib/format";
import { KEYS, useLocalStore } from "@/lib/store";
import { Badge, Empty, TaxPill, TokenLogo } from "./ui";

export function WatchStar({ token }: { token: string }) {
  const [list, setList] = useLocalStore<string[]>(KEYS.watchTokens, []);
  const on = list.includes(token);
  return (
    <button
      aria-label={on ? "Remove from watchlist" : "Add to watchlist"}
      aria-pressed={on}
      className="chip !h-7 !w-7 !justify-center !px-0"
      data-active={on}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setList(on ? list.filter((t) => t !== token) : [...list, token]);
      }}
    >
      {on ? "★" : "☆"}
    </button>
  );
}

export function TokenTable({ tokens, empty }: { tokens: TokenView[]; empty?: string }) {
  if (!tokens.length)
    return (
      <Empty title="No tokens to show">
        {empty ?? "Nothing has been indexed from the chain yet. Only real launches appear here - no placeholder tokens are ever displayed."}
      </Empty>
    );
  return (
    <div className="overflow-x-auto">
      <table className="tbl">
        <thead>
          <tr>
            <th />
            <th>Token</th>
            <th className="num">Price</th>
            <th className="num">24h</th>
            <th className="num">Volume 24h</th>
            <th className="num">Liquidity</th>
            <th className="num">FDV</th>
            <th className="num">Holders</th>
            <th>Tax</th>
            <th>Age</th>
          </tr>
        </thead>
        <tbody>
          {tokens.map((t) => (
            <tr key={t.address} className="cursor-pointer">
              <td className="w-10"><WatchStar token={t.address} /></td>
              <td>
                <Link href={`/token/${t.address}`} className="flex items-center gap-3">
                  <TokenLogo logo={t.logo} symbol={t.symbol} size={30} />
                  <div>
                    <div className="font-medium">{t.symbol} <span className="text-faint">/ {t.quoteSymbol}</span></div>
                    <div className="max-w-40 truncate text-[11.5px] text-faint">{t.name}</div>
                  </div>
                  {t.stage !== "PUBLIC_TRADING_ACTIVE" && <Badge tone="warn">not live</Badge>}
                </Link>
              </td>
              <td className="num">{fmtPrice(t.priceUsd)}</td>
              <td className={`num ${pnlColor(t.change24h)}`}>{fmtPct(t.change24h)}</td>
              <td className="num">{fmtUsd(t.volume24hUsd)}</td>
              <td className="num">{fmtUsd(t.liquidityUsd)}</td>
              <td className="num">{fmtUsd(t.fdvUsd)}</td>
              <td className="num">{t.holders || "—"}</td>
              <td><TaxPill buy={t.buyTaxBps} sell={t.sellTaxBps} /></td>
              <td className="mono text-muted">{timeAgo(t.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
