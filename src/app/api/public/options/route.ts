import { withDb } from "@/server/db";
import { failure } from "@/server/errors";
import { publicOptions } from "@/server/public";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await withDb(publicOptions));
  } catch (e) {
    return failure(e);
  }
}
