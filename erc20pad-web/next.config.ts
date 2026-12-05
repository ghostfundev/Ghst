import type { NextConfig } from "next";
import { IgnorePlugin } from "webpack";

const nextConfig: NextConfig = {
  webpack: (config) => {
    // wagmi/connectors re-exports the Base account connector, which pulls
    // @coinbase/cdp-sdk -> optional @x402/* packages. We only use injected().
    config.plugins.push(new IgnorePlugin({ resourceRegExp: /^@x402\// }));
    return config;
  },
};

export default nextConfig;
