/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Maps low-level wallet/chain errors to short, human messages.
 * Raw errors are never rendered: they can contain RPC URLs, stack traces
 * or contract internals that mean nothing to a user.
 */
const RULES: Array<[RegExp, string]> = [
  [/no provider|provider not found|connector not connected|not installed|no injected/i, "No browser wallet was detected. Install or unlock a wallet extension, then try again."],
  [/user rejected|user denied|rejected the request|denied transaction|4001/i, "You rejected the request in your wallet. Nothing was sent."],
  [/exceeds allowance|allowance/i, "The token approval is too low for this amount. Approve it and try again."],
  [/insufficient funds|exceeds balance|gas required exceeds allowance|exceeds the balance/i, "Your wallet does not have enough ETH to cover the amount plus gas."],
  [/nonce too low|replacement transaction underpriced|already known/i, "A previous transaction is still pending. Wait for it to finish, or speed it up in your wallet."],
  [/wrong network|chain mismatch|does not match the target chain|chain not configured/i, "Your wallet is on the wrong network. Switch to Ethereum Sepolia."],
  [/timeout|timed out|fetch failed|network error|ECONN|ENOTFOUND|502|503|504|failed to fetch/i, "The network did not respond. Check your connection and try again."],
  [/revert|CALL_EXCEPTION|custom error/i, "The transaction would fail on-chain. Check the amounts, then try again."],
  [/4001/i, "You rejected the request in your wallet. Nothing was sent."],
];

export function friendlyError(e: unknown, fallback = "Something went wrong. Nothing was sent."): string {
  const raw = typeof e === "string" ? e : (e as any)?.shortMessage || (e as any)?.message || "";
  for (const [re, msg] of RULES) if (re.test(String(raw))) return msg;
  return fallback;
}
