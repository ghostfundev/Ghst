/* eslint-disable @typescript-eslint/no-explicit-any */
import type { NextConfig } from "next";

// wagmi/connectors re-exports the Base account connector, which imports the
// optional @x402/* packages. We only use injected(), so ignore those requests.
const ignoreOptionalX402 = {
  apply(compiler: any) {
    compiler.hooks.normalModuleFactory.tap("IgnoreOptionalX402", (nmf: any) => {
      nmf.hooks.beforeResolve.tap("IgnoreOptionalX402", (data: any) => {
        if (typeof data.request === "string" && data.request.startsWith("@x402/")) return false;
      });
    });
  },
};

const nextConfig: NextConfig = {
  webpack: (config) => {
    config.plugins.push(ignoreOptionalX402);
    return config;
  },
};

export default nextConfig;
