"use client";
import Link from "next/link";
import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { explorerAddr } from "@/lib/config";
import { short } from "@/lib/format";

export function Button({ variant = "default", size = "md", className = "", loading, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "default" | "primary" | "buy" | "sell" | "ghost"; size?: "sm" | "md" | "lg"; loading?: boolean }) {
  const v = variant === "default" ? "" : `btn-${variant}`;
  const s = size === "md" ? "" : `btn-${size}`;
  return (
    <button {...p} disabled={p.disabled || loading} className={`btn ${v} ${s} ${className}`}>
      {loading && <Spinner />}
      {children}
    </button>
  );
}

export function LinkButton({ href, variant = "default", size = "md", children, className = "" }: { href: string; variant?: "default" | "primary" | "ghost"; size?: "sm" | "md" | "lg"; children: ReactNode; className?: string }) {
  const v = variant === "default" ? "" : `btn-${variant}`;
  const s = size === "md" ? "" : `btn-${size}`;
  return (
    <Link href={href} className={`btn ${v} ${s} ${className}`}>
      {children}
    </Link>
  );
}

export function Spinner({ size = 14 }: { size?: number }) {
  return <span className="spin inline-block rounded-full border-2 border-current border-t-transparent" style={{ width: size, height: size }} />;
}

export function Panel({ title, action, children, className = "", pad = true }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={`neu ${className}`}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 px-5 pt-4">
          <h2 className="label">{title}</h2>
          {action}
        </header>
      )}
      <div className={pad ? "p-5" : ""}>{children}</div>
    </section>
  );
}

export function Field({ label, hint, children }: { label?: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      {label && <span className="label mb-1.5 block">{label}</span>}
      {children}
      {hint && <span className="mt-1.5 block text-[11.5px] text-faint">{hint}</span>}
    </label>
  );
}
export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={`field ${p.className ?? ""}`} />;
export const TextArea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={`field ${p.className ?? ""}`} />;
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={`field ${p.className ?? ""}`} />;

export function Chips<T extends string>({ items, value, onChange }: { items: { id: T; label: ReactNode }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-[10px] p-1 neu-inset" role="tablist">
      {items.map((i) => (
        <button key={i.id} role="tab" aria-selected={value === i.id} data-active={value === i.id} className="chip" onClick={() => onChange(i.id)}>
          {i.label}
        </button>
      ))}
    </div>
  );
}

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "up" | "down" | "warn"; children: ReactNode }) {
  const c = { neutral: "text-muted", up: "text-up", down: "text-down", warn: "text-warn" }[tone];
  return <span className={`mono inline-flex items-center gap-1.5 rounded-md border border-line px-2 py-0.5 text-[10.5px] uppercase tracking-wider ${c}`}>{children}</span>;
}

export function DataStatus({ kind }: { kind: "live" | "delayed" | "estimated" | "unavailable" | "indexed" }) {
  const map = { live: ["up", "Live (chain)"], indexed: ["neutral", "Indexed"], delayed: ["warn", "Delayed"], estimated: ["warn", "Estimated"], unavailable: ["down", "Unavailable"] } as const;
  const [tone, label] = map[kind];
  return (
    <Badge tone={tone}>
      <span className="inline-block h-1.5 w-1.5 rounded-full bg-current" />
      {label}
    </Badge>
  );
}

export function Stat({ label, value, sub, tone }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: string }) {
  return (
    <div>
      <div className="label">{label}</div>
      <div className={`mono mt-1.5 text-[19px] font-semibold tracking-tight ${tone ?? ""}`}>{value}</div>
      {sub && <div className="mt-0.5 text-[11.5px] text-faint">{sub}</div>}
    </div>
  );
}

export function Skeleton({ className = "h-5 w-full" }: { className?: string }) {
  return <div className={`skel ${className}`} />;
}
export function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-5">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-9 w-full" />
      ))}
    </div>
  );
}

export function Empty({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <div className="neu-inset flex h-12 w-12 items-center justify-center rounded-xl text-faint">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M3 7l9-4 9 4-9 4-9-4zM3 12l9 4 9-4M3 17l9 4 9-4" /></svg>
      </div>
      <div className="text-[14px] font-medium">{title}</div>
      {children && <p className="max-w-md text-[12.5px] leading-relaxed text-muted">{children}</p>}
      {action}
    </div>
  );
}

export function ErrorBox({ children }: { children: ReactNode }) {
  return <div className="rounded-[10px] border border-down/40 bg-down/5 px-4 py-3 text-[12.5px] text-down">{children}</div>;
}
export function Notice({ tone = "warn", title, children }: { tone?: "warn" | "neutral" | "up"; title?: ReactNode; children: ReactNode }) {
  const c = tone === "warn" ? "border-warn/40 text-warn" : tone === "up" ? "border-up/40 text-up" : "border-line text-muted";
  return (
    <div className={`rounded-[10px] border bg-surf/60 px-4 py-3 text-[12.5px] leading-relaxed ${c}`}>
      {title && <div className="mb-0.5 font-semibold">{title}</div>}
      <div className="text-muted">{children}</div>
    </div>
  );
}

export function Addr({ a, n = 4, link = true }: { a?: string | null; n?: number; link?: boolean }) {
  if (!a) return <span className="text-faint">—</span>;
  return link ? (
    <a href={explorerAddr(a)} target="_blank" rel="noreferrer" className="mono text-muted underline-offset-4 hover:text-fg hover:underline">
      {short(a, n)}
    </a>
  ) : (
    <span className="mono">{short(a, n)}</span>
  );
}

export function TokenLogo({ logo, symbol, size = 32 }: { logo?: string | null; symbol: string; size?: number }) {
  return logo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={logo} alt={symbol} width={size} height={size} className="rounded-lg object-cover" style={{ width: size, height: size }} />
  ) : (
    <div className="neu-inset mono flex items-center justify-center rounded-lg text-[11px] font-semibold text-muted" style={{ width: size, height: size }}>
      {symbol.slice(0, 2).toUpperCase()}
    </div>
  );
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="neu pop-in w-full max-w-lg p-6" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-[15px] font-semibold">{title}</h3>
          <Button size="sm" variant="ghost" onClick={onClose} aria-label="Close">✕</Button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function PageHeader({ title, sub, action }: { title: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[26px] font-semibold tracking-tight">{title}</h1>
        {sub && <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function TaxPill({ buy, sell }: { buy: number; sell: number }) {
  return (
    <span className="mono text-[11.5px] text-muted">
      B {(buy / 100).toFixed(buy % 100 ? 2 : 0)}% · S {(sell / 100).toFixed(sell % 100 ? 2 : 0)}%
    </span>
  );
}
