import { keccak256, recoverMessageAddress, toBytes } from "viem";
import { db } from "@/db";
import { tokenMetadata } from "@/db/schema";
import { serverClient } from "@/lib/chain";
import { factoryAbi } from "@/lib/abi";
import { cfg } from "@/lib/config";

export const dynamic = "force-dynamic";

export function metadataMessage(token: string, p: unknown) {
  return `ERC20PAD token metadata\ntoken:${token.toLowerCase()}\npayload:${keccak256(toBytes(JSON.stringify(p)))}`;
}

const url = (s: unknown) => {
  if (typeof s !== "string" || !s.trim()) return null;
  try {
    const u = new URL(s.trim());
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString().slice(0, 300) : null;
  } catch {
    return null;
  }
};

/** Only the on-chain creator (verified via factory.launches + signature) can set metadata. */
export async function POST(req: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  const body = await req.json().catch(() => null);
  if (!body || !cfg.factory) return Response.json({ error: "bad request or factory not configured" }, { status: 400 });
  const payload = {
    description: String(body.description ?? "").slice(0, 600),
    website: url(body.website),
    twitter: url(body.twitter),
    telegram: url(body.telegram),
    other: url(body.other),
    logo: typeof body.logo === "string" && body.logo.startsWith("data:image/") && body.logo.length <= 150_000 ? body.logo : null,
  };
  let creator: string;
  try {
    const l = await serverClient.readContract({ address: cfg.factory, abi: factoryAbi, functionName: "launches", args: [address as `0x${string}`] });
    creator = l[0].toLowerCase();
    if (creator === "0x0000000000000000000000000000000000000000") throw new Error("unknown token");
  } catch {
    return Response.json({ error: "token is not a launch of this factory" }, { status: 404 });
  }
  // The signature covers the RAW payload exactly as the wallet displayed/hashed it (before sanitisation).
  const raw = { description: String(body.description ?? ""), website: String(body.website ?? ""), twitter: String(body.twitter ?? ""), telegram: String(body.telegram ?? ""), other: String(body.other ?? ""), logo: String(body.logo ?? "") };
  const signer = (await recoverMessageAddress({ message: metadataMessage(address, raw), signature: body.signature }).catch(() => "")).toLowerCase();
  if (signer !== creator) return Response.json({ error: "signature does not match the token creator" }, { status: 403 });
  const row = { ...payload, token: address.toLowerCase(), signer, updatedAt: new Date() };
  await db.insert(tokenMetadata).values(row).onConflictDoUpdate({ target: tokenMetadata.token, set: row });
  return Response.json({ ok: true });
}
