import { buildWalletProfile } from "@/lib/wallet";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) return Response.json({ error: "invalid address" }, { status: 400 });
  return Response.json(await buildWalletProfile(address, true));
}
