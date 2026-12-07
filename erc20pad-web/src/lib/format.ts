export const short = (a?: string | null, n = 4) => (a ? `${a.slice(0, n + 2)}…${a.slice(-n)}` : "—");

export function fmtUsd(v: number | null | undefined, opts: { compact?: boolean; digits?: number } = {}) {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  const abs = Math.abs(v);
  if (opts.compact !== false && abs >= 1000) {
    return (v < 0 ? "-$" : "$") + new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(abs);
  }
  if (abs > 0 && abs < 0.01) return (v < 0 ? "-$" : "$") + abs.toPrecision(2);
  return (v < 0 ? "-$" : "$") + abs.toLocaleString("en-US", { minimumFractionDigits: opts.digits ?? 2, maximumFractionDigits: opts.digits ?? 2 });
}

export function fmtNum(v: number | null | undefined, digits = 2) {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  if (Math.abs(v) >= 1e6) return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(v);
  return v.toLocaleString("en-US", { maximumFractionDigits: digits });
}

/** Small prices keep plain digits or exponent notation - no Unicode subscripts (missing glyphs render as boxes). */
export function fmtPrice(v: number | null | undefined, prefix = "$") {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  if (v === 0) return `${prefix}0`;
  if (v >= 1) return prefix + v.toLocaleString("en-US", { maximumFractionDigits: 4 });
  if (v >= 0.0001) return prefix + v.toPrecision(4);
  return prefix + v.toPrecision(3);
}

export function fmtPct(v: number | null | undefined, digits = 1) {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return `${v > 0 ? "+" : ""}${v.toFixed(digits)}%`;
}

export function timeAgo(d: string | number | Date | null | undefined) {
  if (!d) return "—";
  const s = Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export const pnlColor = (v: number | null | undefined) => (v === null || v === undefined || v === 0 ? "text-muted" : v > 0 ? "text-up" : "text-down");
export const isAddr = (s: string) => /^0x[0-9a-fA-F]{40}$/.test(s.trim());
