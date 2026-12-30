import { withDb } from "@/server/db";
import { failure } from "@/server/errors";
import { refusal } from "@/server/guard";
import { loadState } from "@/server/state";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return (await refusal()) ?? Response.json(await withDb(loadState));
  } catch (e) {
    return failure(e);
  }
}
