import { createHash } from "node:crypto";
import { withDb } from "@/server/db";
import { publicBook } from "@/server/public";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    // Only a one-way hash of the visitor's address is kept, to count attempts.
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
    const ipHash = createHash("sha256").update(ip).digest("hex").slice(0, 32);
    const result = await withDb((db) => publicBook(db, body, ipHash));
    return Response.json(result, { status: result.ok ? 200 : 422 });
  } catch (e) {
    console.error(e);
    // Customers get a plain message; details stay in the server log.
    return Response.json({ ok: false, error: "Your trip could not be booked just now. Please call 218-839-5598." }, { status: 500 });
  }
}
