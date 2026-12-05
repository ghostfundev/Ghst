import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { trades } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  const u = new URL(req.url);
  const limit = Math.min(Number(u.searchParams.get("limit") || 50), 200);
  const trader = u.searchParams.get("trader")?.toLowerCase();
  const where = trader ? and(eq(trades.token, address.toLowerCase()), eq(trades.trader, trader)) : eq(trades.token, address.toLowerCase());
  const rows = await db.select().from(trades).where(where).orderBy(...(u.searchParams.get("order") === "asc" ? [asc(trades.blockNumber), asc(trades.logIndex)] : [desc(trades.blockNumber), desc(trades.logIndex)])).limit(limit);
  return Response.json({ trades: rows });
}
