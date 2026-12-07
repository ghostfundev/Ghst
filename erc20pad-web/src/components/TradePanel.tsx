"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { erc20Abi, formatEther, formatGwei, formatUnits, parseGwei, parseUnits } from "viem";
import { useAccount, useBalance, usePublicClient, useReadContracts } from "wagmi";
import { routerAbi, tokenAbi } from "@/lib/abi";
import { cfg, CHAIN_ID, contractsDeployed, quoteByAddress } from "@/lib/config";
import { friendlyError } from "@/lib/errors";
import { fmtNum, fmtPrice, timeAgo } from "@/lib/format";
import { useApi, useTx } from "@/lib/hooks";
import { DEFAULT_SETTINGS, KEYS, useLocalStore, type Settings } from "@/lib/store";
import { TxStatus } from "./TxStatus";
import { Addr, Button, Chips, Empty, Field, Input, Notice, Panel, Skeleton } from "./ui";

/* eslint-disable @typescript-eslint/no-explicit-any */
const getOut = (amtIn: bigint, rIn: bigint, rOut: bigint) => (rIn === BigInt(0) || rOut === BigInt(0) || amtIn === BigInt(0) ? BigInt(0) : (amtIn * BigInt(997) * rOut) / (rIn * BigInt(1000) + amtIn * BigInt(997)));
const ZERO = BigInt(0);

export function TradePanel({ token, initialSide = "buy" }: { token: string; initialSide?: "buy" | "sell" }) {
  const qc = useQueryClient();
  const { address, chainId } = useAccount();
  const client = usePublicClient();
  const { data } = useApi<any>(`/api/tokens/${token}`, 8000);
  const [settings] = useLocalStore<Settings>(KEYS.settings, DEFAULT_SETTINGS);
  const [side, setSide] = useState<"buy" | "sell">(initialSide);
  const [amount, setAmount] = useState("");
  const [slip, setSlip] = useState<number | null>(null);
  const [prio, setPrio] = useState("");
  const tx = useTx();
  const slippage = slip ?? settings.slippageBps;

  const view = data?.view;
  const live = data?.live;
  const q = quoteByAddress(view?.quote);
  const qDec = q?.decimals ?? view?.quoteDecimals ?? 18;
  const isEth = !!view && view.quote === cfg.weth;

  const tokenAddr = token as `0x${string}`;
  const quoteAddr = view?.quote as `0x${string}` | undefined;
  const reads = useReadContracts({
    allowFailure: true,
    contracts: address && quoteAddr ? [
      { address: tokenAddr, abi: tokenAbi, functionName: "balanceOf", args: [address] },
      { address: quoteAddr, abi: erc20Abi, functionName: "balanceOf", args: [address] },
      { address: tokenAddr, abi: tokenAbi, functionName: "allowance", args: [address, cfg.router] },
      { address: quoteAddr, abi: erc20Abi, functionName: "allowance", args: [address, cfg.router] },
    ] : [],
    query: { enabled: !!address && !!quoteAddr, refetchInterval: 10000 },
  });
  const eth = useBalance({ address });
  const tokBal = (reads.data?.[0]?.result as bigint | undefined) ?? ZERO;
  const quoteBal = isEth ? (eth.data?.value ?? ZERO) : ((reads.data?.[1]?.result as bigint | undefined) ?? ZERO);
  const tokAllow = (reads.data?.[2]?.result as bigint | undefined) ?? ZERO;
  const quoteAllow = (reads.data?.[3]?.result as bigint | undefined) ?? ZERO;

  const rT = live ? BigInt(live.reserveToken) : ZERO;
  const rQ = live ? BigInt(live.reserveQuote) : ZERO;
  const buyBps = BigInt(live?.buyTaxBps ?? view?.buyTaxBps ?? 0);
  const sellBps = BigInt(live?.sellTaxBps ?? view?.sellTaxBps ?? 0);

  const parsed = useMemo(() => {
    try {
      if (!amount || Number(amount) <= 0) return ZERO;
      return parseUnits(amount, side === "buy" ? qDec : 18);
    } catch {
      return ZERO;
    }
  }, [amount, side, qDec]);

  const calc = useMemo(() => {
    if (!parsed || rT === ZERO || rQ === ZERO) return null;
    const spot = Number(formatUnits(rQ, qDec)) / Number(formatUnits(rT, 18));
    if (side === "buy") {
      const gross = getOut(parsed, rQ, rT);
      const net = gross - (gross * buyBps) / BigInt(10000);
      const exec = gross > ZERO ? Number(formatUnits(parsed, qDec)) / Number(formatUnits(gross, 18)) : 0;
      return { out: net, gross, tax: gross - net, impact: spot ? (exec / spot - 1) * 100 : 0, outDec: 18 };
    }
    const netIn = parsed - (parsed * sellBps) / BigInt(10000);
    const out = getOut(netIn, rT, rQ);
    const exec = netIn > ZERO ? Number(formatUnits(out, qDec)) / Number(formatUnits(netIn, 18)) : 0;
    return { out, gross: out, tax: parsed - netIn, impact: spot ? (1 - exec / spot) * 100 : 0, outDec: qDec };
  }, [parsed, rT, rQ, side, buyBps, sellBps, qDec]);
  const minOut = calc ? (calc.out * BigInt(10000 - slippage)) / BigInt(10000) : ZERO;

  const needsApproval = side === "buy" ? !isEth && parsed > quoteAllow : parsed > tokAllow;
  const insufficient = side === "buy" ? parsed > quoteBal : parsed > tokBal;
  const tradingOpen = view?.stage === "PUBLIC_TRADING_ACTIVE" && (live ? live.tradingEnabled : true);
  const priority = prio || settings.priorityGwei;

  const buildReq = () => {
    const deadline = BigInt(Math.floor(Date.now() / 1000) + 1200);
    const tip = priority ? parseGwei(priority) : undefined;
    if (side === "buy")
      return isEth
        ? { address: cfg.router, abi: routerAbi, functionName: "swapExactETHForTokensSupportingFeeOnTransferTokens", args: [minOut, [cfg.weth, tokenAddr], address, deadline], value: parsed, maxPriorityFeePerGas: tip }
        : { address: cfg.router, abi: routerAbi, functionName: "swapExactTokensForTokensSupportingFeeOnTransferTokens", args: [parsed, minOut, [quoteAddr, tokenAddr], address, deadline], maxPriorityFeePerGas: tip };
    return isEth
      ? { address: cfg.router, abi: routerAbi, functionName: "swapExactTokensForETHSupportingFeeOnTransferTokens", args: [parsed, minOut, [tokenAddr, cfg.weth], address, deadline], maxPriorityFeePerGas: tip }
      : { address: cfg.router, abi: routerAbi, functionName: "swapExactTokensForTokensSupportingFeeOnTransferTokens", args: [parsed, minOut, [tokenAddr, quoteAddr], address, deadline], maxPriorityFeePerGas: tip };
  };

  // simulation + gas estimate (a failing estimate == the trade would revert)
  const sim = useQuery({
    queryKey: ["sim", token, side, parsed.toString(), minOut.toString(), address, needsApproval, priority],
    enabled: !!address && parsed > ZERO && !!calc && !needsApproval && !insufficient && chainId === CHAIN_ID && tradingOpen,
    queryFn: async () => {
      const r = buildReq() as any;
      try {
        const gas = await client!.estimateContractGas({ account: address, ...r } as any);
        const gp = await client!.getGasPrice();
        const tip = r.maxPriorityFeePerGas ?? ZERO;
        return { ok: true as const, gas, feeEth: formatEther(gas * (gp + tip)), gp };
      } catch (e: any) {
        return { ok: false as const, error: friendlyError(e, "This trade would fail on-chain. Try a smaller amount.") };
      }
    },
    staleTime: 8000,
  });

  const refresh = () => {
    fetch("/api/indexer", { method: "POST" }).catch(() => {});
    qc.invalidateQueries();
  };

  const act = async () => {
    if (needsApproval) {
      const spender = cfg.router;
      const r = await tx.run(`Approve ${side === "buy" ? q?.symbol : view.symbol}`, { address: side === "buy" ? quoteAddr! : tokenAddr, abi: erc20Abi, functionName: "approve", args: [spender, parsed] });
      if (r) reads.refetch();
      return;
    }
    const r = await tx.run(`${side === "buy" ? "Buy" : "Sell"} ${view.symbol}`, buildReq() as any);
    if (r) {
      setAmount("");
      refresh();
      setTimeout(refresh, 8000);
    }
  };

  const hist = useApi<any>(address ? `/api/tokens/${token}/trades?trader=${address}&limit=10` : null, 15000);

  if (!data && !view) return <Panel title="Trade"><Skeleton className="h-64 w-full" /></Panel>;
  if (!view) return <Panel title="Trade"><Empty title="Token not indexed">This address is not a known ERC20PAD launch.</Empty></Panel>;

  const presets = side === "buy" ? (q?.symbol === "WETH" ? ["0.01", "0.05", "0.1", "0.5"] : q?.symbol === "USDC" ? ["10", "50", "100", "500"] : ["0.0005", "0.001", "0.005", "0.01"]) : null;
  const balDisp = side === "buy" ? formatUnits(quoteBal, qDec) : formatUnits(tokBal, 18);
  const label = !address ? "Connect wallet" : chainId !== CHAIN_ID ? "Switch to Sepolia first" : !tradingOpen ? "Trading not open" : !parsed ? "Enter an amount" : insufficient ? "Insufficient balance" : !calc ? "No pool liquidity" : needsApproval ? `Approve ${side === "buy" ? q?.symbol : view.symbol}` : sim.data && !sim.data.ok ? "Simulation failed" : `${side === "buy" ? "Buy" : "Sell"} ${view.symbol}`;
  const disabled = !address || chainId !== CHAIN_ID || !tradingOpen || !parsed || insufficient || !calc || (!needsApproval && sim.data?.ok === false) || !contractsDeployed;

  return (
    <Panel title={<span>Trade · {view.symbol}/{view.quoteSymbol}</span>}>
      <div className="space-y-4">
        <Chips items={[{ id: "buy", label: "Buy" }, { id: "sell", label: "Sell" }]} value={side} onChange={(s) => { setSide(s); setAmount(""); }} />
        <div className="neu-inset grid grid-cols-2 gap-3 p-3 text-[12px]">
          <div><div className="label">Buy tax</div><div className="mono mt-1 text-[15px]">{Number(buyBps) / 100}%</div></div>
          <div><div className="label">Sell tax</div><div className="mono mt-1 text-[15px]">{Number(sellBps) / 100}%</div></div>
        </div>
        <Field label={<span className="flex justify-between"><span>{side === "buy" ? `Pay (${isEth ? "ETH" : q?.symbol})` : `Sell (${view.symbol})`}</span><button className="mono normal-case tracking-normal text-muted hover:text-fg" onClick={() => setAmount(balDisp)}>bal {fmtNum(Number(balDisp), 6)}</button></span>}>
          <Input inputMode="decimal" placeholder="0.0" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} />
        </Field>
        <div className="flex flex-wrap gap-1.5">
          {side === "buy" ? presets!.map((p) => <Button key={p} size="sm" onClick={() => setAmount(p)}>{p}</Button>) : [25, 50, 75, 100].map((p) => <Button key={p} size="sm" onClick={() => setAmount(formatUnits((tokBal * BigInt(p)) / BigInt(100), 18))}>{p}%</Button>)}
        </div>

        <div className="neu-inset space-y-2 p-3 text-[12px]">
          <Row k="Estimated receive" v={calc ? `${fmtNum(Number(formatUnits(calc.out, calc.outDec)), 6)} ${side === "buy" ? view.symbol : isEth ? "ETH" : q?.symbol}` : "—"} />
          <Row k="Minimum received" v={calc ? `${fmtNum(Number(formatUnits(minOut, calc.outDec)), 6)}` : "—"} />
          <Row k="Price impact" v={calc ? `${calc.impact.toFixed(2)}%` : "—"} tone={calc && calc.impact > 5 ? "text-down" : ""} />
          <Row k="Token tax in this trade" v={calc ? `${fmtNum(Number(formatUnits(calc.tax, 18)), 4)} ${view.symbol}` : "—"} />
          <Row k="Pool spot price" v={fmtPrice(view.priceUsd)} />
          <Row k="Est. gas" v={sim.data?.ok ? `${sim.data.gas.toString()} gas · ~${Number(sim.data.feeEth).toFixed(6)} ETH` : sim.isFetching ? "estimating…" : "—"} />
          <Row k="Simulation" v={sim.data ? (sim.data.ok ? "passes" : sim.data.error) : "—"} tone={sim.data ? (sim.data.ok ? "text-up" : "text-down") : ""} />
        </div>

        <details className="text-[12px]">
          <summary className="cursor-pointer text-muted hover:text-fg">Slippage &amp; priority fee</summary>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Field label="Slippage (bps)"><Input inputMode="numeric" value={slippage} onChange={(e) => setSlip(Math.min(5000, Number(e.target.value.replace(/\D/g, "")) || 0))} /></Field>
            <Field label="Priority fee (gwei)" hint={sim.data?.ok ? `base+tip ≈ ${Number(formatGwei(sim.data.gp)).toFixed(3)} gwei` : undefined}><Input inputMode="decimal" placeholder="wallet default" value={prio} onChange={(e) => setPrio(e.target.value.replace(/[^0-9.]/g, ""))} /></Field>
          </div>
        </details>

        <Button variant={side === "buy" ? "buy" : "sell"} size="lg" className="w-full" disabled={disabled} loading={["awaiting_wallet", "submitted", "pending"].includes(tx.state.status)} onClick={act}>{label}</Button>
        <TxStatus tx={tx.state} />
        <p className="text-[11px] leading-relaxed text-faint">Market orders only, executed on the Uniswap V2 pool <Addr a={view.pair} />. Limit orders are not offered: there is no on-chain order infrastructure. Dev Buy status never restricts trading.</p>
      </div>
      {address && (
        <div className="mt-6">
          <div className="label mb-2">Your trades · this token</div>
          {hist.data?.trades?.length ? (
            <ul className="space-y-1.5 text-[12px]">
              {hist.data.trades.map((t: any) => (
                <li key={t.id} className="mono flex justify-between text-muted"><span className={t.side === "buy" ? "text-up" : "text-down"}>{t.side}{t.isDevBuy ? " · dev buy" : ""}</span><span>{fmtNum(t.tokenAmount, 2)} {view.symbol}</span><span>{timeAgo(t.ts)}</span></li>
              ))}
            </ul>
          ) : <p className="text-[12px] text-faint">No indexed trades from this wallet.</p>}
        </div>
      )}
      {!contractsDeployed && <div className="mt-4"><Notice>Contracts are not configured in this environment; trading is disabled.</Notice></div>}
    </Panel>
  );
}

function Row({ k, v, tone = "" }: { k: string; v: string; tone?: string }) {
  return <div className="flex items-center justify-between gap-3"><span className="text-faint">{k}</span><span className={`mono text-right ${tone}`}>{v}</span></div>;
}
