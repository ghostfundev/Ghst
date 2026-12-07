"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { erc20Abi, formatEther, keccak256, parseEventLogs, parseUnits, toBytes } from "viem";
import { useAccount, useBalance, useConnect, usePublicClient, useReadContract, useSignMessage, useSwitchChain } from "wagmi";
import { factoryAbi, feeManagerAbi } from "@/lib/abi";
import { cfg, CHAIN_ID, contractsDeployed, LAUNCH_FEE_USD, MAX_DEV_BUY_TOKENS, QUOTES, TOTAL_SUPPLY } from "@/lib/config";
import { friendlyError } from "@/lib/errors";
import { fmtNum, fmtUsd } from "@/lib/format";
import { useApi, useTx } from "@/lib/hooks";
import { KEYS, readStore, writeStore } from "@/lib/store";
import { ConnectionStatus, ErrorState, OfflineNotice, UnavailableFeature } from "@/components/states";
import { TxStatus } from "@/components/TxStatus";
import { Button, Field, Input, Spinner, TextArea, TokenLogo } from "@/components/ui";

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface Draft {
  name: string; symbol: string; description: string; website: string; twitter: string; telegram: string; other: string; logo: string;
  buyPct: string; sellPct: string; creatorPct: string; burnPct: string;
  quote: "WETH" | "USDC" | "WBTC"; liquidity: string; devBuyOn: boolean; devBuy: string;
}

// Protocol defaults: taxes stay at their defaults and are not editable here.
const EMPTY: Draft = {
  name: "", symbol: "", description: "", website: "", twitter: "", telegram: "", other: "", logo: "",
  buyPct: "1", sellPct: "1", creatorPct: "50", burnPct: "20",
  quote: "WETH", liquidity: "", devBuyOn: false, devBuy: "",
};

type Phase = "idle" | "deploying" | "deployed" | "seeding" | "verifying" | "done";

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
  const { connect, connectors, error: connectError } = useConnect();
  const { switchChain, error: switchError } = useSwitchChain();
  const client = usePublicClient();
  const { signMessageAsync } = useSignMessage();
  const bal = useBalance({ address });

  const [d, setD] = useState<Draft>(EMPTY);
  const [logoErr, setLogoErr] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [token, setToken] = useState<`0x${string}` | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [meta, setMeta] = useState<"idle" | "signing" | "saved" | "skipped">("idle");
  const tx = useTx();
  const set = (k: keyof Draft, v: any) => setD((p) => ({ ...p, [k]: v }));

  // The form survives navigation, reloads and errors - nothing typed is lost.
  useEffect(() => {
    const s = readStore<Partial<Draft> | null>("erc20pad.createDraft", null);
    if (s) setD({ ...EMPTY, ...s });
  }, []);
  useEffect(() => { writeStore("erc20pad.createDraft", d); }, [d]);

  const prices = useApi<any>("/api/prices", 30000);
  const quote = QUOTES.find((q) => q.symbol === d.quote)!;
  const isEth = quote.address === cfg.weth;
  const quoteUsd = d.quote === "USDC" ? 1 : d.quote === "WETH" ? prices.data?.ethUsd : prices.data?.btcUsd;
  const qDec = quote.decimals;

  const fee = useReadContract({ address: cfg.launchFeeManager, abi: feeManagerAbi, functionName: "quoteFeeWei", query: { enabled: !!cfg.launchFeeManager, refetchInterval: 20000 } });
  const feeWei = fee.data?.[0];
  const ethUsd1e18 = fee.data?.[1];

  const buyBps = Math.round(Number(d.buyPct || 0) * 100);
  const holdersPct = 100 - Number(d.creatorPct || 0) - Number(d.burnPct || 0);
  const liqNum = Number(d.liquidity || 0);
  const devNum = Number(d.devBuy || 0) * (d.devBuyOn ? 1 : 0);
  const priceQuote = liqNum / TOTAL_SUPPLY;
  const fdvUsd = quoteUsd ? liqNum * quoteUsd : null; // 100% of supply is in the pool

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

  const toWei = (v: string) => { try { return v ? parseUnits(v, qDec) : BigInt(0); } catch { return BigInt(0); } };
  const liqWei = toWei(d.liquidity);
  const devWei = d.devBuyOn ? toWei(d.devBuy) : BigInt(0);
  const feeWithHeadroom = feeWei ? (feeWei * BigInt(102)) / BigInt(100) : undefined;
  const ethNeeded = feeWithHeadroom !== undefined ? feeWithHeadroom + (isEth ? liqWei + devWei : BigInt(0)) : undefined;
  const shortFunds = !!bal.data && ethNeeded !== undefined && bal.data.value < ethNeeded;

  const nameErr = !d.name.trim() ? "Enter a name for your token." : d.name.length > 48 ? "The name is too long (max 48 characters)." : "";
  const tickerErr = !/^[A-Za-z0-9]{1,12}$/.test(d.symbol) ? "1-12 letters or digits." : "";
  const errors: string[] = [];
  if (nameErr) errors.push(nameErr);
  if (tickerErr) errors.push(`Ticker: ${tickerErr.toLowerCase()}`);
  if (!quote.address) errors.push(`${d.quote} is not available on this network. Choose another asset.`);
  if (!(liqNum > 0)) errors.push(`Enter the ${d.quote} liquidity you will put in the pool.`);
  if (d.devBuyOn && (!(Number(d.devBuy) > 0) || dev.net > MAX_DEV_BUY_TOKENS)) errors.push("Dev buy must be above 0 and at most 4% of supply.");
  if (shortFunds) errors.push("Your wallet does not have enough ETH for the fee, liquidity and dev buy.");

  const busy = phase === "deploying" || phase === "seeding" || phase === "verifying";
  const wrongNet = !!address && chainId !== CHAIN_ID;
  const walletIssue = connectError || switchError ? friendlyError(connectError || switchError, "The wallet request was not completed.") : null;

  const publishMetadata = async (t: string) => {
    const raw = { description: d.description, website: d.website, twitter: d.twitter, telegram: d.telegram, other: "", logo: d.logo };
    if (!raw.description && !raw.website && !raw.twitter && !raw.telegram && !raw.logo) return;
    const message = `ERC20PAD token metadata\ntoken:${t.toLowerCase()}\npayload:${keccak256(toBytes(JSON.stringify(raw)))}`;
    setMeta("signing");
    try {
      const signature = await signMessageAsync({ message });
      const r = await fetch(`/api/tokens/${t}/metadata`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...raw, signature }) });
      setMeta(r.ok ? "saved" : "skipped");
    } catch {
      setMeta("skipped");
    }
  };

  const launch = async () => {
    if (busy) return;
    setLaunchError(null);
    setAttempted(true);
    if (!address) {
      if (!connectors.length) return setLaunchError("No browser wallet was detected. Install or unlock a wallet extension, then try again.");
      connect({ connector: connectors[0] });
      return;
    }
    if (chainId !== CHAIN_ID) return switchChain({ chainId: CHAIN_ID });
    if (!contractsDeployed) return setLaunchError("Launching is not available in this environment yet.");
    if (errors.length) return setLaunchError(errors[0]);
    if (!feeWei) return setLaunchError("The launch fee is unavailable right now. Try again in a moment.");

    let t = token;
    if (!t) {
      setPhase("deploying");
      const receipt = await tx.run("Create token", {
        address: cfg.factory!,
        abi: factoryAbi,
        functionName: "createToken",
        args: [{ name: d.name.trim(), symbol: d.symbol.trim(), quote: quote.address!, buyTaxBps: buyBps, sellTaxBps: Math.round(Number(d.sellPct || 0) * 100), creatorBps: Math.round(Number(d.creatorPct) * 100), burnBps: Math.round(Number(d.burnPct) * 100), holderBps: Math.round(holdersPct * 100) }],
        value: feeWithHeadroom,
      });
      if (!receipt) { setPhase("idle"); setLaunchError("The token was not deployed, so nothing was created and no liquidity was touched. You can try again."); return; }
      const logs = parseEventLogs({ abi: factoryAbi, logs: receipt.logs, eventName: "TokenCreated" });
      t = ((logs[0] as any)?.args?.token as `0x${string}` | undefined) ?? null;
      if (!t) { setPhase("idle"); setLaunchError("The token was deployed but its address could not be read. Check your wallet activity before retrying."); return; }
      setToken(t);
      setPhase("deployed");
      const drafts = readStore<Record<string, Draft>>(KEYS.drafts, {});
      drafts[t.toLowerCase()] = d;
      writeStore(KEYS.drafts, drafts);
    }

    if (!isEth && quote.address) {
      try {
        const [allowance, tokenBal] = await Promise.all([
          client!.readContract({ address: quote.address, abi: erc20Abi, functionName: "allowance", args: [address, cfg.factory!] }) as Promise<bigint>,
          client!.readContract({ address: quote.address, abi: erc20Abi, functionName: "balanceOf", args: [address] }) as Promise<bigint>,
        ]);
        if (tokenBal < liqWei + devWei) { setPhase("deployed"); setLaunchError(`Not enough ${quote.symbol} in your wallet for liquidity${devWei ? " and dev buy" : ""}. Nothing was sent.`); return; }
        if (allowance < liqWei + devWei) {
          const r = await tx.run(`Approve ${quote.symbol}`, { address: quote.address, abi: erc20Abi, functionName: "approve", args: [cfg.factory!, liqWei + devWei] });
          if (!r) { setPhase("deployed"); setLaunchError("The approval was not completed, so liquidity was not added. Your token exists - you can resume below."); return; }
        }
      } catch {
        setPhase("deployed");
        setLaunchError("Could not read your wallet balance from the network. Check your connection and resume.");
        return;
      }
    }

    setPhase("seeding");
    const minDev = devWei > BigInt(0) ? BigInt(Math.floor(dev.net * 1e18 * 0.99)) : BigInt(0);
    const receipt2 = await tx.run("Open trading (pool, liquidity, LP lock, dev buy)", {
      address: cfg.factory!,
      abi: factoryAbi,
      functionName: "initializeLiquidity",
      args: [t, liqWei, devWei, minDev, devWei === BigInt(0)],
      value: isEth ? liqWei + devWei : BigInt(0),
    });
    if (!receipt2) { setPhase("deployed"); setLaunchError("Liquidity was not added. Your token exists and nothing else was spent - resume from here or from its launch page."); return; }

    setPhase("verifying");
    fetch("/api/indexer", { method: "POST" }).catch(() => {});
    try {
      const l = (await client!.readContract({ address: cfg.factory!, abi: factoryAbi, functionName: "launches", args: [t] })) as readonly any[];
      if (Number(l?.[5]) >= 2) {
        setPhase("done");
        writeStore("erc20pad.createDraft", null);
        await publishMetadata(t);
        router.push(`/token/${t}`);
        return;
      }
    } catch { /* fall through to the honest message below */ }
    setPhase("deployed");
    setLaunchError("Your transaction was confirmed, but the launch is not showing on-chain yet. Open its launch page to check the status - do not pay again.");
  };

  const btnLabel = !address ? "Connect wallet" : wrongNet ? "Switch to Sepolia" : busy ? "Launching…" : token ? "Resume launch" : "Launch Token";
  const steps = [
    { label: "Token created", done: !!token, active: phase === "deploying" },
    { label: "Pool, liquidity, LP locked, dev buy", done: phase === "verifying" || phase === "done", active: phase === "seeding" },
    { label: "Verified on-chain", done: phase === "done", active: phase === "verifying" },
  ];
  const showProgress = busy || !!token || !!launchError;
  const txCount = isEth ? 2 : 3;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold tracking-tight">Launch a token</h1>
          <p className="mt-1 text-[13px] text-muted">Fixed supply, real liquidity, locked LP. Fill in the details and launch.</p>
        </div>
        <ConnectionStatus />
      </div>

      <div className="space-y-4">
        <OfflineNotice />
        {!contractsDeployed && <UnavailableFeature title="Launching is not configured here" reason="The contracts are not wired to this deployment yet. Everything else on the site still works; no transaction is possible until they are." />}

        <section className="neu space-y-7 p-5 sm:p-6">
          {/* 1 · Identity */}
          <div className="space-y-4">
            <div className="flex items-start gap-4">
              <label className="group relative shrink-0 cursor-pointer" title="Upload a logo">
                <TokenLogo logo={d.logo || undefined} symbol={d.symbol || "?"} size={64} />
                <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border border-line bg-bg text-[13px] text-muted group-hover:text-fg">+</span>
                <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={async (e) => {
                  setLogoErr("");
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  if (f.size > 4_000_000) return setLogoErr("That image is too large (max 4 MB).");
                  try { set("logo", await resizeLogo(f)); } catch { setLogoErr("That image could not be read. Try a PNG or JPG."); }
                }} />
              </label>
              <div className="grid flex-1 gap-3">
                <Field label="Token name">
                  <Input maxLength={48} value={d.name} onChange={(e) => set("name", e.target.value)} placeholder="Example Token" />
                  {attempted && nameErr && <span className="mt-1 block text-[11.5px] text-down">{nameErr}</span>}
                </Field>
                <Field label="Ticker">
                  <Input maxLength={12} value={d.symbol} onChange={(e) => set("symbol", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} placeholder="EXMPL" />
                  {attempted && tickerErr && <span className="mt-1 block text-[11.5px] text-down">Ticker: {tickerErr.toLowerCase()}</span>}
                </Field>
              </div>
            </div>
            {logoErr && <p className="text-[11.5px] text-down">{logoErr}</p>}
            {d.logo && <button className="text-[11.5px] text-faint hover:text-fg" onClick={() => set("logo", "")}>Remove logo</button>}
            <Field label="Description" hint="Optional. Shown on your token page.">
              <TextArea rows={3} maxLength={600} value={d.description} onChange={(e) => set("description", e.target.value)} placeholder="What is this token about?" />
            </Field>
            <div>
              <div className="label mb-2">Social links <span className="normal-case tracking-normal text-faint">(optional)</span></div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Input value={d.website} onChange={(e) => set("website", e.target.value)} placeholder="Website" aria-label="Website" />
                <Input value={d.twitter} onChange={(e) => set("twitter", e.target.value)} placeholder="X / Twitter" aria-label="X / Twitter" />
                <Input value={d.telegram} onChange={(e) => set("telegram", e.target.value)} placeholder="Telegram" aria-label="Telegram" />
              </div>
            </div>
          </div>

          <hr className="border-line" />

          {/* 2 · Liquidity */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="label">Initial liquidity</span>
              <div className="flex gap-1.5">
                {QUOTES.map((q) => (
                  <button key={q.symbol} disabled={!q.address} onClick={() => set("quote", q.symbol)} data-active={d.quote === q.symbol} className="chip !h-8 !px-3 text-[12px]" title={q.address ? q.note : `${q.symbol} is not configured on this network`}>
                    {q.symbol}
                  </button>
                ))}
              </div>
            </div>
            <div className="relative">
              <Input inputMode="decimal" className="pr-16" value={d.liquidity} onChange={(e) => set("liquidity", e.target.value.replace(/[^0-9.]/g, ""))} placeholder="0.0" aria-label={`Liquidity amount in ${d.quote}`} />
              <span className="mono pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[12px] text-faint">{d.quote}</span>
            </div>
            <div className="mono flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-faint">
              <span>Supply 1,000,000,000</span>
              <span>Price {liqNum ? `${priceQuote.toPrecision(4)} ${d.quote}` : "—"}</span>
              <span>FDV {fmtUsd(fdvUsd)}</span>
            </div>
            <p className="text-[11.5px] text-faint">
              {quoteUsd ? `≈ ${fmtUsd(liqNum * quoteUsd)} at ${fmtUsd(quoteUsd)} per ${d.quote}. ` : ""}
              This is real liquidity paired with 100% of supply. The LP is locked forever and cannot be withdrawn.
            </p>
          </div>

          {/* 3 · Dev buy */}
          <div className="space-y-3">
            <label className="flex items-center gap-2.5 text-[13px]">
              <input type="checkbox" checked={d.devBuyOn} onChange={(e) => set("devBuyOn", e.target.checked)} />
              Buy tokens for yourself at launch <span className="text-faint">(optional, max 4%)</span>
            </label>
            {d.devBuyOn && (
              <>
                <div className="relative">
                  <Input inputMode="decimal" className="pr-16" value={d.devBuy} onChange={(e) => set("devBuy", e.target.value.replace(/[^0-9.]/g, ""))} placeholder="0.0" aria-label={`Dev buy amount in ${d.quote}`} />
                  <span className="mono pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[12px] text-faint">{d.quote}</span>
                </div>
                <div className="mono flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-faint">
                  <span>You receive ≈ {fmtNum(dev.net, 0)} tokens</span>
                  <span className={dev.net > MAX_DEV_BUY_TOKENS ? "text-down" : ""}>{((dev.net / TOTAL_SUPPLY) * 100).toFixed(3)}% of supply (cap 4%)</span>
                  {liqNum > 0 && <span>Max here ≈ {maxDevQuote.toPrecision(4)} {d.quote}</span>}
                </div>
              </>
            )}
          </div>

          <hr className="border-line" />

          {/* 4 · Live preview */}
          <div>
            <div className="label mb-2">Preview</div>
            <div className="neu-inset rounded-[12px] p-4">
              <div className="flex items-center gap-3">
                <TokenLogo logo={d.logo || undefined} symbol={d.symbol || "?"} size={44} />
                <div className="min-w-0">
                  <div className="truncate text-[15px] font-semibold">{d.name || "Your token"}</div>
                  <div className="mono text-[11.5px] text-faint">{d.symbol || "TICKER"} · 1,000,000,000 supply</div>
                </div>
                <div className="ml-auto text-right">
                  <div className="label">FDV</div>
                  <div className="mono text-[13px]">{fmtUsd(fdvUsd)}</div>
                </div>
              </div>
              {d.description && <p className="mt-3 line-clamp-2 text-[12.5px] leading-relaxed text-muted">{d.description}</p>}
              <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-faint">
                <span>1% buy · 1% sell tax</span>
                {d.website && <span>website</span>}
                {d.twitter && <span>X</span>}
                {d.telegram && <span>telegram</span>}
              </div>
            </div>
          </div>

          {/* 5 · Costs, disclosed before signing */}
          <div className="space-y-2">
            <dl className="mono space-y-1.5 text-[12px]">
              <div className="flex justify-between gap-3"><dt className="text-faint">Launch fee</dt><dd>{feeWei ? `${Number(formatEther(feeWei)).toFixed(6)} ETH` : fee.error ? "unavailable right now" : "…"}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-faint">Liquidity</dt><dd>{liqNum ? `${d.liquidity} ${d.quote}` : "—"}</dd></div>
              {devNum > 0 && <div className="flex justify-between gap-3"><dt className="text-faint">Dev buy</dt><dd>{d.devBuy} {d.quote}</dd></div>}
              <div className="flex justify-between gap-3 border-t border-line pt-2"><dt className="text-faint">Network gas</dt><dd>paid in ETH at confirmation</dd></div>
            </dl>
            {feeWei && ethUsd1e18 ? <p className="text-[11.5px] text-faint">Launch fee ≈ ${(Number(formatEther(feeWei)) * Number(ethUsd1e18) / 1e18).toFixed(2)} (reference {fmtUsd(LAUNCH_FEE_USD)})</p> : null}
            <p className="text-[11.5px] leading-relaxed text-faint">
              You will confirm {txCount} transaction{txCount > 1 ? "s" : ""} in your wallet{isEth ? "" : " (approve first)"} plus an optional signature for your logo and links. Nothing is spent until you confirm each one.
            </p>
          </div>

          {/* 6 · One action */}
          <div className="space-y-3">
            <Button variant="primary" size="lg" className="w-full" loading={busy || ["awaiting_wallet", "submitted", "pending"].includes(tx.state.status)} disabled={!contractsDeployed} onClick={launch}>
              {btnLabel}
            </Button>
            {wrongNet && <p className="text-center text-[12px] text-warn">Your wallet is on another network. ERC20PAD runs on Ethereum Sepolia.</p>}
            {walletIssue && !launchError && <p className="text-center text-[12px] text-down">{walletIssue}</p>}
            {attempted && errors.length > 0 && address && !wrongNet && !launchError && (
              <div className="space-y-1">
                {errors.map((e) => <p key={e} className="text-[12px] text-down">{e}</p>)}
              </div>
            )}
            {launchError && <ErrorState title="Launch interrupted" message={launchError} onRetry={busy ? undefined : launch} retryLabel={token ? "Resume" : "Try again"} />}
            {showProgress && (
              <ol className="neu-inset space-y-2 rounded-[10px] p-4">
                {steps.map((s) => (
                  <li key={s.label} className="flex items-center gap-2.5 text-[12.5px]">
                    {s.done ? <span className="h-2.5 w-2.5 rounded-full bg-up" /> : s.active ? <Spinner size={11} /> : <span className="h-2.5 w-2.5 rounded-full bg-line" />}
                    <span className={s.done || s.active ? "" : "text-muted"}>{s.label}</span>
                  </li>
                ))}
                {meta === "signing" && <li className="flex items-center gap-2.5 text-[12.5px]"><Spinner size={11} />Attach logo &amp; links (signature)</li>}
                {meta === "saved" && <li className="flex items-center gap-2.5 text-[12.5px]"><span className="h-2.5 w-2.5 rounded-full bg-up" />Logo &amp; links attached</li>}
                {meta === "skipped" && <li className="text-[12px] text-muted">Logo &amp; links were not attached - you can add them later from the token page.</li>}
                {token && (
                  <li className="pt-1 text-[12px]">
                    <span className="text-faint">Token · </span>
                    <Link href={`/launch/${token}`} className="mono text-muted underline underline-offset-4 hover:text-fg">{token}</Link>
                  </li>
                )}
              </ol>
            )}
            <TxStatus tx={tx.state} />
          </div>
        </section>
      </div>
    </div>
  );
}
