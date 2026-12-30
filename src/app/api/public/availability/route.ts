import { withDb } from "@/server/db";
import { failure } from "@/server/errors";
import { openStarts } from "@/server/public";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const p = new URL(req.url).searchParams;
    const q = { date: p.get("date") ?? "", adults: Number(p.get("adults")), children: Number(p.get("children") ?? 0), guideId: p.get("guide") ?? "", houseId: p.get("house") ?? "" };
    return Response.json({ starts: await withDb((db) => openStarts(db, q)) });
  } catch (e) {
    return failure(e);
  }
}
