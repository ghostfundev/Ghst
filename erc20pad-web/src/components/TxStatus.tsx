"use client";
import type { TxState } from "@/lib/hooks";
import { explorerTx } from "@/lib/config";
import { short } from "@/lib/format";
import { Spinner } from "./ui";

const LABEL: Record<TxState["status"], string> = {
  idle: "Idle",
  awaiting_wallet: "Awaiting wallet",
  submitted: "Submitted",
  pending: "Pending confirmation",
  confirmed: "Confirmed",
  failed: "Failed",
  reverted: "Reverted",
};
const ORDER = ["awaiting_wallet", "submitted", "pending", "confirmed"];

export function TxStatus({ tx }: { tx: TxState }) {
  if (tx.status === "idle") return null;
  const bad = tx.status === "failed" || tx.status === "reverted";
  const ok = tx.status === "confirmed";
  const busy = !bad && !ok;
  const idx = ORDER.indexOf(tx.status);
  return (
    <div className="neu-inset pop-in mt-4 space-y-3 p-4" aria-live="polite">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[13px] font-medium">
          {busy && <Spinner />}
          <span className={ok ? "text-up" : bad ? "text-down" : ""}>{LABEL[tx.status]}</span>
          {tx.label && <span className="text-faint">· {tx.label}</span>}
        </div>
        {tx.hash && (
          <a className="mono text-[11.5px] text-muted underline underline-offset-4 hover:text-fg" href={explorerTx(tx.hash)} target="_blank" rel="noreferrer">
            {short(tx.hash, 6)} ↗
          </a>
        )}
      </div>
      {!bad && (
        <div className="flex gap-1.5">
          {ORDER.map((s, i) => (
            <div key={s} className={`h-1 flex-1 rounded-full ${i <= idx ? (ok ? "bg-up" : "bg-fg") : "bg-line"}`} />
          ))}
        </div>
      )}
      {tx.blockNumber !== undefined && (
        <dl className="mono grid grid-cols-3 gap-2 text-[11.5px] text-muted">
          <div><dt className="label">Block</dt><dd>{tx.blockNumber}</dd></div>
          <div><dt className="label">Gas used</dt><dd>{tx.gasUsed}</dd></div>
          <div><dt className="label">Fee (ETH)</dt><dd>{Number(tx.feeEth).toFixed(6)}</dd></div>
        </dl>
      )}
      {tx.error && <p className="text-[12px] leading-relaxed text-down">{tx.error}</p>}
      {tx.status === "submitted" || tx.status === "pending" ? <p className="text-[11.5px] text-faint">A wallet signature is not a result. Waiting for the on-chain receipt…</p> : null}
    </div>
  );
}
