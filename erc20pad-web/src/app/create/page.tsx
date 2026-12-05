"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { formatEther, formatUnits, parseEventLogs } from "viem";
import { useAccount, usePublicClient, useReadContract } from "wagmi";
import { factoryAbi, feeManagerAbi } from "@/lib/abi";
import { cfg, CHAIN_ID, contractsDeployed, LAUNCH_FEE_USD, MAX_DEV_BUY_TOKENS, MAX_TAX_BPS, QUOTES, TOTAL_SUPPLY } from "@/lib/config";
import { fmtNum, fmtPrice, fmtUsd } from "@/lib/format";
import { useApi, useTx } from "@/lib/hooks";
import { KEYS, readStore, writeStore } from "@/lib/store";
import { ContractsBanner } from "@/components/status";
import { TxStatus } from "@/components/TxStatus";
import { Button, ErrorBox, Field, Input, Notice, PageHeader, Panel, Select, TextArea } from "@/components/ui";

/* eslint-disable @typescript-eslint/no-explicit-any */
const STEPS = ["Identity", "Tokenomics", "Tax", "Pair", "Liquidity", "Dev Buy", "Review", "Confirm"];

export interface Draft {
  name: string; symbol: string; description: string; website: string; twitter: string; telegram: string; other: string; logo: string;
  buyPct: string; sellPct: string; creatorPct: string; burnPct: string;
  quote: "WETH" | "USDC" | "WBTC"; liquidity: string; devBuyOn: boolean; devBuy: string;
}
const EMPTY: Draft = { name: "", symbol: "", description: "", website: "", twitter: "", telegram: "", other: "", logo: "", buyPct: "1", sellPct: "1", creatorPct: "50", burnPct: "20", quote: "WETH", liquidity: "", devBuyOn: false, devBuy: "" };

async function resizeLogo(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const s = Math.min(img.width, img.height);
  ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 128, 128);
  URL.revokeObjectURL(url);
  const png = c.toDataURL("image/png");
  return png.length < 60_000 ? png : c.toDataURL("image/jpeg", 0.82);
}

export default function CreatePage() {
  const router = useRouter();
  const { address, chainId } = useAccount();
  const client = usePublicClient();
  const [step, setStep] = useState(0);
  const [d, setD] = useState<Draft>(EMPTY);
  const [logoErr, setLogoErr] = useState("");
  const tx = useTx();
  const set = (k: keyof Draft, v: any) => setD((p) => ({ ...p, [k]: v }));

  useEffect(() => { const s = readStore<Draft | null>("erc20pad.createDraft", null); if (s) setD({ ...EMPTY, ...s }); }, []);
  useEffect(() => { writeStore("erc20pad.createDraft", d); }, [d]);

  const prices = useApi<any>("/api/prices", 30000);
  const quote = QUOTES.find((q) => q.symbol === d.quote)!;
  const quoteUsd = d.quote === "USDC" ? 1 : d.quote === "WETH" ? prices.data?.ethUsd : prices.data?.btcUsd;
  const holdersPct = 100 - Number(d.creatorPct || 0) - Number(d.burnPct || 0);
  const buyBps = Math.round(Number(d.buyPct || 0) * 100), sellBps = Math.round(Number(d.sellPct || 0) * 100);

  const fee = useReadContract({ address: cfg.launchFeeManager, abi: feeManagerAbi, functionName: "quoteFeeWei", query: { enabled: !!cfg.launchFeeManager, refetchInterval: 20000 } });
  const feeWei = fee.data?.[0];
  const ethUsd1e18 = fee.data?.[1];

  const liqNum = Number(d.liquidity || 0);
  const priceQuote = liqNum / TOTAL_SUPPLY;
  const fdvUsd = quoteUsd ? liqNum * quoteUsd : null; // 100% of supply is in the pool => FDV equals the USD value of the quote deposit
  const devNum = Number(d.devBuy || 0);
  const dev = useMemo(() => {
    if (!liqNum || !devNum) return { gross: 0, net: 0 };
    const gross = (TOTAL_SUPPLY * devNum * 0.997) / (liqNum + devNum * 0.997);
    return { gross, net: gross * (1 - buyBps / 10000) };
  }, [liqNum, devNum, buyBps]);
  const maxDevQuote = useMemo(() => {
    if (!liqNum) return 0;
    const gross = MAX_DEV_BUY_TOKENS / (1 - buyBps / 10000);
    return (liqNum * gross) / (0.997 * (TOTAL_SUPPLY - gross));
  }, [liqNum, buyBps]);

  const errors: string[] = [];
  if (step >= 0) {
    if (!d.name.trim() || d.name.length > 48) errors.push("Token name is required (max 48 characters).");
    if (!/^[A-Za-z0-9]{1,12}$/.test(d.symbol)) errors.push("Symbol must be 1-12 letters/digits.");
  }
  if (buyBps < 0 || buyBps > MAX_TAX_BPS || sellBps < 0 || sellBps > MAX_TAX_BPS) errors.push("Buy and sell tax must be between 0% and 4%.");
  if (holdersPct < 0 || Number(d.creatorPct) < 0 || Number(d.burnPct) < 0) errors.push("Creator + Burn allocation cannot exceed 100% of the 90% remainder.");
  if (!quote.address) errors.push(`${quote.symbol} has no configured Sepolia token address (set NEXT_PUBLIC_${quote.symbol}_ADDRESS).`);
  if (!(liqNum > 0)) errors.push("Enter the quote-asset amount for initial liquidity.");
  if (d.devBuyOn && (!(devNum > 0) || dev.net > MAX_DEV_BUY_TOKENS)) errors.push(`Dev Buy must be > 0 and ≤ ${MAX_DEV_BUY_TOKENS.toLocaleString()} net tokens (4%).`);
  const identityOk = d.name.trim() && /^[A-Za-z0-9]{1,12}$/.test(d.symbol);

  const [gas, setGas] = useState<string | null>(null);
  useEffect(() => {
    if (step < 6 || !address || !feeWei || !quote.address || errors.length) return setGas(null);
    (async () => {
      try {
        const g = await client!.estimateContractGas({ account: address, address: cfg.factory!, abi: factoryAbi, functionName: "createToken", args: [{ name: d.name, symbol: d.symbol, quote: quote.address!, buyTaxBps: buyBps, sellTaxBps: sellBps, creatorBps: Math.round(Number(d.creatorPct) * 100), burnBps: Math.round(Number(d.burnPct) * 100), holderBps: Math.round(holdersPct * 100) }], value: feeWei } as any);
        const gp = await client!.getGasPrice();
        setGas(`${g.toString()} gas ≈ ${Number(formatEther(g * gp)).toFixed(5)} ETH`);
      } catch { setGas("estimate unavailable"); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, address, feeWei]);

  const deploy = async () => {
    if (!feeWei || !quote.address) return;
    const params = { name: d.name.trim(), symbol: d.symbol.trim(), quote: quote.address, buyTaxBps: buyBps, sellTaxBps: sellBps, creatorBps: Math.round(Number(d.creatorPct) * 100), burnBps: Math.round(Number(d.burnPct) * 100), holderBps: Math.round(holdersPct * 100) };
    // 2% headroom for oracle movement; any excess is refunded by LaunchFeeManager in the same transaction
    const receipt = await tx.run("Deploy token + pay launch fee", { address: cfg.factory!, abi: factoryAbi, functionName: "createToken", args: [params], value: (feeWei * BigInt(102)) / BigInt(100) });
    if (!receipt) return;
    const logs = parseEventLogs({ abi: factoryAbi, logs: receipt.logs, eventName: "TokenCreated" });
    const token = (logs[0] as any)?.args?.token as string | undefined;
    if (!token) return;
    const drafts = readStore<Record<string, Draft>>(KEYS.drafts, {});
    drafts[token.toLowerCase()] = d;
    writeStore(KEYS.drafts, drafts);
    writeStore("erc20pad.createDraft", null);
    fetch("/api/indexer", { method: "POST" }).catch(() => {});
    router.push(`/launch/${token}`);
  };

  const canNext = step === 0 ? !!identityOk : step === 2 ? buyBps <= 400 && sellBps <= 400 && holdersPct >= 0 : step === 3 ? !!quote.address : step === 4 ? liqNum > 0 : step === 5 ? !d.devBuyOn || (devNum > 0 && dev.net <= MAX_DEV_BUY_TOKENS) : true;
  const wrongNet = !!address && chainId !== CHAIN_ID;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Create token" sub="Seven configuration steps, then two on-chain transactions. Nothing is deployed until you confirm in your wallet." />
      <ContractsBanner />
      <div className="my-6 flex gap-1.5" aria-label="progress">
        {STEPS.map((s, i) => <button key={s} onClick={() => i <= step && setStep(i)} className="group flex-1 text-left"><div className={`h-1 rounded-full ${i <= step ? "bg-fg" : "bg-line"}`} /><div className={`mono mt-2 hidden text-[10px] uppercase tracking-wider sm:block ${i === step ? "text-fg" : "text-faint"}`}>{i + 1}. {s}</div></button>)}
      </div>

      <Panel title={`Step ${step + 1} · ${STEPS[step]}`}>
        {step === 0 && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Token name"><Input maxLength={48} value={d.name} onChange={(e) => set("name", e.target.value)} placeholder="Example Token" /></Field>
              <Field label="Symbol" hint="1-12 letters or digits"><Input maxLength={12} value={d.symbol} onChange={(e) => set("symbol", e.target.value.toUpperCase())} placeholder="EXMPL" /></Field>
            </div>
            <Field label="Description"><TextArea rows={3} maxLength={600} value={d.description} onChange={(e) => set("description", e.target.value)} /></Field>
            <Field label="Logo" hint="Resized to 128×128 and stored in the metadata index, signed by your wallet.">
              <div className="flex items-center gap-4">
                {d.logo ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={d.logo} alt="logo" className="h-14 w-14 rounded-lg" /> : <div className="neu-inset h-14 w-14 rounded-lg" />}
                <input type="file" accept="image/png,image/jpeg,image/webp" className="text-[12px] text-muted" onChange={async (e) => { setLogoErr(""); const f = e.target.files?.[0]; if (!f) return; if (f.size > 4_000_000) return setLogoErr("Image too large (max 4MB)."); try { set("logo", await resizeLogo(f)); } catch { setLogoErr("Could not read image."); } }} />
              </div>
              {logoErr && <span className="text-[12px] text-down">{logoErr}</span>}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Website"><Input value={d.website} onChange={(e) => set("website", e.target.value)} placeholder="https://" /></Field>
              <Field label="X / Twitter"><Input value={d.twitter} onChange={(e) => set("twitter", e.target.value)} placeholder="https://x.com/…" /></Field>
              <Field label="Telegram"><Input value={d.telegram} onChange={(e) => set("telegram", e.target.value)} placeholder="https://t.me/…" /></Field>
              <Field label="Other link"><Input value={d.other} onChange={(e) => set("other", e.target.value)} placeholder="https://" /></Field>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-5 text-[13px] md:grid-cols-4">
              {[["Total supply", "1,000,000,000"], ["Decimals", "18"], ["Mint function", "none"], ["Reference price", "$0.00001"]].map(([k, v]) => <div key={k}><div className="label">{k}</div><div className="mono mt-1.5 text-[16px]">{v}</div></div>)}
            </div>
            <Notice tone="neutral" title="FDV is not liquidity">FDV = price × total supply. The reference $0.00001 price implies a $10,000 FDV, but that is only a valuation. Actual liquidity is the quote asset you deposit in step 5. Because 100% of supply enters the pool, FDV equals the USD value of your quote deposit - a $10,000 FDV needs $10,000 of real liquidity.</Notice>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Buy tax %" hint="0 – 4. Can only be lowered after launch."><Input inputMode="decimal" value={d.buyPct} onChange={(e) => set("buyPct", e.target.value.replace(/[^0-9.]/g, ""))} /></Field>
              <Field label="Sell tax %" hint="0 – 4. Independent of buy tax."><Input inputMode="decimal" value={d.sellPct} onChange={(e) => set("sellPct", e.target.value.replace(/[^0-9.]/g, ""))} /></Field>
            </div>
            <div className="neu-inset p-4 text-[12.5px] leading-relaxed text-muted">The <b className="text-fg">protocol takes a fixed 10%</b> of all collected tax (immutable constant). The remaining 90% is split by the percentages below (of that 90%), which must sum to 100%.</div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Creator %"><Input inputMode="decimal" value={d.creatorPct} onChange={(e) => set("creatorPct", e.target.value.replace(/[^0-9.]/g, ""))} /></Field>
              <Field label="Burn %"><Input inputMode="decimal" value={d.burnPct} onChange={(e) => set("burnPct", e.target.value.replace(/[^0-9.]/g, ""))} /></Field>
              <Field label="Holders % (auto)"><Input readOnly value={holdersPct} /></Field>
            </div>
            <div className="mono grid grid-cols-4 gap-2 text-[12px] text-muted">
              <span>Protocol {10}%</span><span>Creator {(0.9 * Number(d.creatorPct || 0)).toFixed(1)}%</span><span>Burn {(0.9 * Number(d.burnPct || 0)).toFixed(1)}%</span><span>Holders {(0.9 * Math.max(0, holdersPct)).toFixed(1)}%</span>
            </div>
            {errors.filter((e) => /tax|allocation/i.test(e)).map((e) => <ErrorBox key={e}>{e}</ErrorBox>)}
            <p className="text-[11.5px] text-faint">Tax is paid in the launched token and applies only to pool buys/sells. Wallet-to-wallet transfers are untaxed.</p>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            {QUOTES.map((q) => (
              <button key={q.symbol} disabled={!q.address} onClick={() => set("quote", q.symbol)} data-active={d.quote === q.symbol} className="btn !h-auto w-full !justify-between !px-5 !py-4 text-left">
                <span><span className="text-[14px]">{q.symbol}</span> <span className="text-faint">· {q.name}</span><span className="mt-1 block whitespace-normal font-sans text-[12px] font-normal text-muted">{q.note}</span></span>
                <span className="mono text-[11px] text-faint">{q.address ? `${q.address.slice(0, 8)}…` : "not configured"}</span>
              </button>
            ))}
            <p className="text-[12px] text-muted">One pool per token. A single pool avoids liquidity fragmentation; the pool address is shown on the token page and is the only source of price and chart data.</p>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={`Quote asset amount (${d.quote})`} hint={quoteUsd ? `≈ ${fmtUsd(liqNum * quoteUsd)} at ${fmtUsd(quoteUsd)} per ${d.quote}` : "USD price unavailable"}><Input inputMode="decimal" value={d.liquidity} onChange={(e) => set("liquidity", e.target.value.replace(/[^0-9.]/g, ""))} /></Field>
              <Field label="Token amount" hint="Fixed: 100% of supply is paired. No creator pre-allocation."><Input readOnly value={TOTAL_SUPPLY.toLocaleString()} /></Field>
            </div>
            {quoteUsd && <Button size="sm" onClick={() => set("liquidity", String(Number((10000 / quoteUsd).toPrecision(4))))}>Use $10,000 reference FDV</Button>}
            <div className="neu-inset grid grid-cols-2 gap-4 p-4 text-[12.5px] md:grid-cols-4">
              <div><div className="label">Initial price</div><div className="mono mt-1">{liqNum ? `${priceQuote.toPrecision(4)} ${d.quote}` : "—"}</div><div className="text-faint">{quoteUsd && liqNum ? fmtPrice(priceQuote * quoteUsd) : ""}</div></div>
              <div><div className="label">FDV (estimate)</div><div className="mono mt-1">{fmtUsd(fdvUsd)}</div></div>
              <div><div className="label">Actual liquidity</div><div className="mono mt-1">{liqNum ? `${liqNum} ${d.quote}` : "—"}</div><div className="text-faint">{quoteUsd && liqNum ? `pool value ≈ ${fmtUsd(liqNum * quoteUsd * 2)}` : ""}</div></div>
              <div><div className="label">Pool reserves</div><div className="mono mt-1">1,000,000,000 {d.symbol || "TOKEN"}</div><div className="text-faint">+ {liqNum || "—"} {d.quote}</div></div>
            </div>
            <ul className="space-y-1.5 text-[12.5px] text-muted"><li>• Price impact of a $100 buy ≈ {quoteUsd && liqNum ? ((100 / (liqNum * quoteUsd)) * 100).toFixed(2) : "—"}% of the quote reserve (before 0.3% pool fee and tax).</li><li>• LP tokens are minted to the LiquidityManager, which has <b>no function to withdraw them</b>: liquidity is locked permanently.</li><li>• No virtual reserves. No bonding curve.</li></ul>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-5">
            <Notice tone="up" title="Public trading is never locked by Dev Buy">Once liquidity is initialised, anyone can buy and sell - whether or not you Dev Buy. The 4% cap applies only to your designated Dev Buy, not to other buyers.</Notice>
            <label className="flex items-center gap-3 text-[13px]"><input type="checkbox" checked={d.devBuyOn} onChange={(e) => set("devBuyOn", e.target.checked)} /> Perform a Dev Buy in the same transaction as liquidity (executes right after trading opens, atomically with it)</label>
            {d.devBuyOn && (
              <div className="space-y-3">
                <Field label={`Dev Buy payment (${d.quote})`} hint={`Max at this liquidity ≈ ${maxDevQuote ? maxDevQuote.toPrecision(4) : "—"} ${d.quote} for 40,000,000 net tokens`}><Input inputMode="decimal" value={d.devBuy} onChange={(e) => set("devBuy", e.target.value.replace(/[^0-9.]/g, ""))} /></Field>
                <div className="neu-inset grid grid-cols-3 gap-3 p-4 text-[12.5px]"><div><div className="label">Tokens (net of buy tax)</div><div className="mono mt-1">{fmtNum(dev.net, 0)}</div></div><div><div className="label">% of supply</div><div className={`mono mt-1 ${dev.net > MAX_DEV_BUY_TOKENS ? "text-down" : ""}`}>{((dev.net / TOTAL_SUPPLY) * 100).toFixed(3)}% / 4%</div></div><div><div className="label">Quote required</div><div className="mono mt-1">{devNum || "—"} {d.quote}</div></div></div>
                {dev.net > MAX_DEV_BUY_TOKENS && <ErrorBox>Above the 4% cap - the contract would revert. Lower the amount.</ErrorBox>}
              </div>
            )}
            {!d.devBuyOn && <p className="text-[12.5px] text-muted">Skipped: the Dev Buy stays available to you until you explicitly skip it or use it later from the Dev Buy page. Skipping is recorded on-chain.</p>}
          </div>
        )}

        {step === 6 && (
          <div className="space-y-4">
            <dl className="grid grid-cols-1 gap-x-8 gap-y-3 text-[12.5px] sm:grid-cols-2">
              {[["Token", `${d.name} (${d.symbol})`], ["Supply", "1,000,000,000 · 18 decimals · fixed"], ["Buy / sell tax", `${d.buyPct}% / ${d.sellPct}%`], ["Tax split", `Protocol 10% · Creator ${(0.9 * Number(d.creatorPct)).toFixed(1)}% · Burn ${(0.9 * Number(d.burnPct)).toFixed(1)}% · Holders ${(0.9 * holdersPct).toFixed(1)}%`], ["Pair", `${d.quote} (Uniswap V2)`], ["Initial liquidity", `${d.liquidity} ${d.quote} + 100% supply`], ["FDV estimate", fmtUsd(fdvUsd)], ["Dev Buy", d.devBuyOn ? `${d.devBuy} ${d.quote} → ~${fmtNum(dev.net, 0)} tokens` : "none (skippable later)"], ["LP policy", "locked permanently in LiquidityManager"], ["Launch fee", feeWei ? `${Number(formatEther(feeWei)).toFixed(6)} ETH (≈ $${LAUNCH_FEE_USD.toFixed(2)} @ ETH ${ethUsd1e18 ? fmtUsd(Number(formatUnits(ethUsd1e18, 18))) : "—"})` : fee.error ? "oracle unavailable - launch would revert" : "—"], ["Estimated gas (tx 1)", gas ?? "connect wallet to estimate"]].map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-line/60 pb-2"><dt className="text-faint">{k}</dt><dd className="mono text-right">{v}</dd></div>)}
            </dl>
            <Notice tone="neutral" title="Contract permissions">Creator: lower taxes (never raise), withdraw creator allocation, one-shot Dev Buy/skip. Nobody can mint, pause, blacklist, change the 4% cap, move LP, or lock public trading. Contracts are unaudited.</Notice>
            <p className="text-[12px] text-muted">Gas is paid separately in ETH by you. Launch fee, gas, liquidity and Dev Buy are four separate costs.</p>
          </div>
        )}

        {step === 7 && (
          <div className="space-y-4">
            <p className="text-[13px] leading-relaxed text-muted">Transaction 1 deploys the token, FeeDistributor and HolderRewards and charges the launch fee. Transaction 2 (next page) deposits liquidity, opens public trading{d.devBuyOn ? " and executes your Dev Buy" : ""}. The sequence is <b>not atomic</b>: if you stop after transaction 1, the token exists with no liquidity and you can resume from its lifecycle page.</p>
            {errors.length > 0 && errors.map((e) => <ErrorBox key={e}>{e}</ErrorBox>)}
            {!contractsDeployed && <ErrorBox>Contracts are not configured - deployment is disabled.</ErrorBox>}
            {wrongNet && <ErrorBox>Wallet is on the wrong network. Switch to Ethereum Sepolia - ERC20PAD never switches networks automatically and Mainnet is disabled.</ErrorBox>}
            <Button variant="primary" size="lg" className="w-full" disabled={!address || wrongNet || errors.length > 0 || !contractsDeployed || !feeWei} loading={["awaiting_wallet", "submitted", "pending"].includes(tx.state.status)} onClick={deploy}>
              {address ? "Confirm in wallet & deploy" : "Connect wallet to continue"}
            </Button>
            <TxStatus tx={tx.state} />
          </div>
        )}

        <div className="mt-7 flex justify-between border-t border-line pt-5">
          <Button disabled={step === 0} onClick={() => setStep((s) => s - 1)}>Back</Button>
          {step < 7 && <Button variant="primary" disabled={!canNext} onClick={() => setStep((s) => s + 1)}>Continue</Button>}
        </div>
      </Panel>
      <p className="mt-4 text-center text-[11px] text-faint">Draft is saved in this browser.</p>
    </div>
  );
}
