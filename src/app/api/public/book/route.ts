import { withDb } from "@/server/db";
import { publicBook } from "@/server/public";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const result = await withDb((db) => publicBook(db, body));
    return Response.json(result, { status: result.ok ? 200 : 422 });
  } catch (e) {
    console.error(e);
    // Customers get a plain message; details stay in the server log.
    return Response.json({ ok: false, error: "Your trip could not be booked just now. Please call 218-839-5598." }, { status: 500 });
  }
}
