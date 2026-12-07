import { createConfig, http } from "wagmi";
import { sepolia } from "wagmi/chains";
import { coinbaseWallet, injected, metaMask, walletConnect } from "wagmi/connectors";
import { cfg } from "./config";

// WalletConnect is only offered when a project id is configured at build time.
const wcProjectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID;

/** Sepolia only. Ethereum Mainnet is deliberately NOT a configured chain. */
export const wagmiConfig = createConfig({
  chains: [sepolia],
  connectors: [
    injected(),
    coinbaseWallet({ appName: "ERC20PAD" }),
    metaMask(),
    ...(wcProjectId ? [walletConnect({ projectId: wcProjectId, showQrModal: true })] : []),
  ],
  transports: { [sepolia.id]: http(cfg.rpcUrl) },
  ssr: true,
  reconnectOnMount: true,
});
