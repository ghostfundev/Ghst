import { getTokenViews } from "@/lib/queries";
import { indexerStatus } from "@/lib/indexer";

export const dynamic = "force-dynamic";

export async function GET() {
  const [tokens, indexer] = await Promise.all([getTokenViews(), indexerStatus()]);
  return Response.json({ tokens, indexer, serverTime: Date.now() });
}
