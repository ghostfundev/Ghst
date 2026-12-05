import { createConfig, http } from "wagmi";
import { sepolia } from "wagmi/chains";
import { injected } from "wagmi/connectors";
import { cfg } from "./config";

/** Sepolia only. Ethereum Mainnet is deliberately NOT a configured chain. */
export const wagmiConfig = createConfig({
  chains: [sepolia],
  connectors: [injected()],
  transports: { [sepolia.id]: http(cfg.rpcUrl) },
  ssr: true,
});
