import { parseAbi } from "viem";

export const factoryAbi = parseAbi([
  "function createToken((string name,string symbol,address quote,uint16 buyTaxBps,uint16 sellTaxBps,uint16 creatorBps,uint16 burnBps,uint16 holderBps) p) payable returns (address token)",
  "function initializeLiquidity(address token,uint256 quoteAmount,uint256 devBuyQuote,uint256 minDevTokens,bool skipDevBuy) payable",
  "function launches(address token) view returns (address creator,address quote,address pair,address feeDistributor,address rewards,uint8 stage,uint64 createdAt)",
  "function allowedQuote(address quote) view returns (bool)",
  "event TokenCreated(address indexed token,address indexed creator,address indexed quote,address pair,address feeDistributor,address rewards,string name,string symbol,uint16 buyTaxBps,uint16 sellTaxBps,uint16 creatorBps,uint16 burnBps,uint16 holderBps)",
  "event PublicTradingActive(address indexed token,address indexed pair,uint256 timestamp)",
]);

export const feeManagerAbi = parseAbi([
  "function quoteFeeWei() view returns (uint256 feeWei,uint256 ethUsd1e18)",
  "event LaunchFeeCharged(address indexed token,address indexed payer,uint256 feeWei,uint256 ethUsd1e18)",
]);

export const liquidityManagerAbi = parseAbi([
  "event LiquidityInitialized(address indexed token,address indexed pair,address indexed quote,uint256 quoteAmount,uint256 tokenAmount,uint256 lpLocked)",
]);

export const devBuyAbi = parseAbi([
  "function info(address token) view returns (address creator,address quote,uint8 status,uint256 tokensBought,uint256 quoteSpent)",
  "function devBuy(address token,uint256 quoteAmount,uint256 minTokensOut) payable",
  "function skipDevBuy(address token)",
  "event DevBuyExecuted(address indexed token,address indexed creator,address quote,uint256 quoteSpent,uint256 tokensReceived,uint256 timestamp)",
  "event DevBuySkipped(address indexed token,address indexed creator,uint256 timestamp)",
]);

export const tokenAbi = parseAbi([
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address owner,address spender) view returns (uint256)",
  "function approve(address spender,uint256 amount) returns (bool)",
  "function transfer(address to,uint256 amount) returns (bool)",
  "function buyTaxBps() view returns (uint16)",
  "function sellTaxBps() view returns (uint16)",
  "function tradingEnabled() view returns (bool)",
  "function pair() view returns (address)",
  "function creator() view returns (address)",
  "function reduceTaxes(uint16 newBuyBps,uint16 newSellBps)",
  "event Transfer(address indexed from,address indexed to,uint256 value)",
  "event TaxCollected(address indexed from,address indexed to,uint256 amount,bool isBuy)",
]);

export const distributorAbi = parseAbi([
  "function protocolAccrued() view returns (uint256)",
  "function creatorAccrued() view returns (uint256)",
  "function totalDistributed() view returns (uint256)",
  "function totalProtocol() view returns (uint256)",
  "function totalCreator() view returns (uint256)",
  "function totalBurned() view returns (uint256)",
  "function totalHolders() view returns (uint256)",
  "function undistributed() view returns (uint256)",
  "function distribute() returns (uint256)",
  "function claimCreator() returns (uint256)",
  "function collectProtocol() returns (uint256)",
  "event Distributed(uint256 amount,uint256 protocol,uint256 creator,uint256 burned,uint256 holders)",
  "event CreatorWithdrawn(address indexed creator,uint256 amount)",
  "event ProtocolCollected(address indexed treasury,uint256 amount)",
]);

export const rewardsAbi = parseAbi([
  "function pending(address) view returns (uint256)",
  "function claim() returns (uint256)",
  "function totalNotified() view returns (uint256)",
  "function totalClaimed() view returns (uint256)",
  "function totalShares() view returns (uint256)",
  "event Claimed(address indexed account,uint256 amount)",
]);

export const pairAbi = parseAbi([
  "function token0() view returns (address)",
  "function getReserves() view returns (uint112 r0,uint112 r1,uint32 ts)",
  "event Swap(address indexed sender,uint256 amount0In,uint256 amount1In,uint256 amount0Out,uint256 amount1Out,address indexed to)",
  "event Sync(uint112 reserve0,uint112 reserve1)",
]);

export const routerAbi = parseAbi([
  "function getAmountsOut(uint256 amountIn,address[] path) view returns (uint256[] amounts)",
  "function swapExactETHForTokensSupportingFeeOnTransferTokens(uint256 amountOutMin,address[] path,address to,uint256 deadline) payable",
  "function swapExactTokensForETHSupportingFeeOnTransferTokens(uint256 amountIn,uint256 amountOutMin,address[] path,address to,uint256 deadline)",
  "function swapExactTokensForTokensSupportingFeeOnTransferTokens(uint256 amountIn,uint256 amountOutMin,address[] path,address to,uint256 deadline)",
]);

export const aggregatorAbi = parseAbi([
  "function decimals() view returns (uint8)",
  "function latestRoundData() view returns (uint80 roundId,int256 answer,uint256 startedAt,uint256 updatedAt,uint80 answeredInRound)",
]);

export const STAGES = ["NONE", "DEPLOYED", "PUBLIC_TRADING_ACTIVE"] as const;
export const DEV_BUY_STATUS = ["NONE", "AVAILABLE", "COMPLETED", "SKIPPED"] as const;
