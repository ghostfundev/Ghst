import { indexerStatus, syncOnce } from "@/lib/indexer";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  return Response.json(await indexerStatus());
}

/** Triggers an idempotent sync (safe to call repeatedly; guarded by an in-process lock). */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    // Without the secret, only the lightweight client "refresh after my tx" use is allowed (small batch count)
    return Response.json(await syncOnce(3));
  }
  return Response.json(await syncOnce());
}
