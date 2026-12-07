import { parseAbi } from "viem";

export const factoryAbi = parseAbi([
  "function createToken((string name,string symbol,address quote,uint16 buyTaxBps,uint16 sellTaxBps,uint16 creatorBps,uint16 burnBps,uint16 holderBps) p) payable returns (address token)",
  "function initializeLiquidity(address token,uint256 devBuyQuote,uint256 minDevTokens,bool skipDevBuy) payable",
  "function launches(address token) view returns (address creator,address quote,address pool,address feeDistributor,address rewards,uint8 stage,uint64 createdAt)",
  "function allowedQuote(address quote) view returns (bool)",
  "function FDV_USD_1E18() view returns (uint256)",
  "function TOTAL_SUPPLY() view returns (uint256)",
  "function allTokensLength() view returns (uint256)",
  "event TokenCreated(address indexed token,address indexed creator,address indexed quote,address pool,address feeDistributor,address rewards,string name,string symbol,uint16 buyTaxBps,uint16 sellTaxBps,uint16 creatorBps,uint16 burnBps,uint16 holderBps)",
  "event PublicTradingActive(address indexed token,address indexed pool,uint256 timestamp)",
]);

export const feeManagerAbi = parseAbi([
  "function quoteFeeWei() view returns (uint256 feeWei,uint256 ethUsd1e18)",
  "event LaunchFeeCharged(address indexed token,address indexed payer,uint256 feeWei,uint256 ethUsd1e18)",
]);

export const liquidityManagerAbi = parseAbi([
  "event LiquidityInitialized(address indexed token,address indexed pool,address indexed quote,uint256 tokenId,int24 tickLower,int24 tickUpper,uint128 liquidity)",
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

/** Uniswap V3 pool (one per launch in V3). */
export const v3PoolAbi = parseAbi([
  "function token0() view returns (address)",
  "function token1() view returns (address)",
  "function fee() view returns (uint24)",
  "function liquidity() view returns (uint128)",
  "function slot0() view returns (uint160 sqrtPriceX96,int24 tick,uint16 observationIndex,uint16 observationCardinality,uint16 observationCardinalityNext,uint8 feeProtocol,bool unlocked)",
  "event Swap(address indexed sender,address indexed recipient,int256 amount0,int256 amount1,uint160 sqrtPriceX96,uint128 liquidity,int24 tick)",
  "event Mint(address sender,address indexed owner,int24 tickLower,int24 tickUpper,uint128 amount,uint256 amount0,uint256 amount1)",
  "event Burn(address indexed owner,int24 tickLower,int24 tickUpper,uint128 amount,uint256 amount0,uint256 amount1)",
]);

/** Uniswap V3 SwapRouter02 (exact-input swaps, multicall, ETH refund/unwrap). */
export const v3RouterAbi = parseAbi([
  "function exactInputSingle((address tokenIn,address tokenOut,uint24 fee,address recipient,uint256 amountIn,uint256 amountOutMinimum,uint160 sqrtPriceLimitX96) params) payable returns (uint256 amountOut)",
  "function multicall(bytes[] data) payable returns (bytes[] results)",
  "function unwrapWETH9(uint256 amountMinimum,address recipient) payable",
  "function refundETH() payable",
]);

/** Uniswap V3 QuoterV2 (view-only price quotes; never send a transaction to it). */
export const quoterAbi = parseAbi([
  "function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,uint24 fee,uint160 sqrtPriceLimitX96) params) returns (uint256 amountOut,uint160 sqrtPriceX96After,uint32 initializedTicksCrossed,uint256 gasEstimate)",
]);

export const aggregatorAbi = parseAbi([
  "function decimals() view returns (uint8)",
  "function latestRoundData() view returns (uint80 roundId,int256 answer,uint256 startedAt,uint256 updatedAt,uint80 answeredInRound)",
]);

// Legacy V2 pair/router ABIs, still imported by the trading panel and the token API route
// until they are migrated to the V3 pool/router.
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

export const STAGES = ["NONE", "DEPLOYED", "PUBLIC_TRADING_ACTIVE"] as const;
export const DEV_BUY_STATUS = ["NONE", "AVAILABLE", "COMPLETED", "SKIPPED"] as const;
