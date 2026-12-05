/**
 * Environment-driven configuration. Development target: Ethereum Sepolia (11155111).
 * Mainnet (chain id 1) is intentionally not configured anywhere in the app.
 * NEXT_PUBLIC_* values must be referenced literally so Next can inline them in the client bundle.
 */
export type Addr = `0x${string}`;

const addr = (v: string | undefined): Addr | undefined =>
  v && /^0x[0-9a-fA-F]{40}$/.test(v.trim()) ? (v.trim().toLowerCase() as Addr) : undefined;

export const CHAIN_ID = 11155111;
export const MAINNET_CHAIN_ID = 1;
export const TOTAL_SUPPLY = 1_000_000_000;
export const MAX_TAX_BPS = 400;
export const MAX_DEV_BUY_TOKENS = 40_000_000;
export const PROTOCOL_BPS = 1000;
export const LAUNCH_FEE_USD = 0.5;

export const cfg = {
  chainId: CHAIN_ID,
  chainName: "Ethereum Sepolia",
  explorer: "https://sepolia.etherscan.io",
  rpcUrl: process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com",
  factory: addr(process.env.NEXT_PUBLIC_FACTORY_ADDRESS),
  devBuyController: addr(process.env.NEXT_PUBLIC_DEV_BUY_CONTROLLER),
  liquidityManager: addr(process.env.NEXT_PUBLIC_LIQUIDITY_MANAGER),
  launchFeeManager: addr(process.env.NEXT_PUBLIC_LAUNCH_FEE_MANAGER),
  factoryDeployBlock: Number(process.env.NEXT_PUBLIC_FACTORY_DEPLOY_BLOCK || 0),
  router: addr(process.env.NEXT_PUBLIC_UNISWAP_V2_ROUTER) ?? ("0xeE567Fe1712Faf6149d80dA1E6934E354124CfE3".toLowerCase() as Addr),
  weth: addr(process.env.NEXT_PUBLIC_WETH_ADDRESS) ?? ("0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14".toLowerCase() as Addr),
  usdc: addr(process.env.NEXT_PUBLIC_USDC_ADDRESS) ?? ("0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238".toLowerCase() as Addr),
  wbtc: addr(process.env.NEXT_PUBLIC_WBTC_ADDRESS),
  ethUsdFeed: addr(process.env.NEXT_PUBLIC_ETH_USD_FEED) ?? ("0x694AA1769357215DE4FAC081bf1f309aDC325306".toLowerCase() as Addr),
  btcUsdFeed: addr(process.env.NEXT_PUBLIC_BTC_USD_FEED) ?? ("0x1b44F3514812d835EB1BDB0acB33d3fA3351Ee43".toLowerCase() as Addr),
};

export const contractsDeployed = Boolean(cfg.factory && cfg.devBuyController && cfg.launchFeeManager && cfg.liquidityManager);

export type QuoteSymbol = "WETH" | "USDC" | "WBTC";
export interface QuoteAsset {
  symbol: QuoteSymbol;
  name: string;
  address?: Addr;
  decimals: number;
  note: string;
}

export const QUOTES: QuoteAsset[] = [
  { symbol: "WETH", name: "Wrapped Ether", address: cfg.weth, decimals: 18, note: "ETH exposure. Pay with native ETH - wrapped atomically." },
  { symbol: "USDC", name: "USD Coin", address: cfg.usdc, decimals: 6, note: "Stablecoin exposure (Circle USDC on Sepolia)." },
  { symbol: "WBTC", name: "Wrapped Bitcoin (ERC-20)", address: cfg.wbtc, decimals: 8, note: "ERC-20 representation of BTC on Ethereum - not native Bitcoin. Requires a configured Sepolia WBTC address." },
];

export const quoteByAddress = (a?: string) => QUOTES.find((q) => q.address && a && q.address.toLowerCase() === a.toLowerCase());

export const explorerTx = (h: string) => `${cfg.explorer}/tx/${h}`;
export const explorerAddr = (a: string) => `${cfg.explorer}/address/${a}`;
