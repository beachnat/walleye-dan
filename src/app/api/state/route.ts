import { withDb } from "@/server/db";
import { refusal } from "@/server/guard";
import { loadState } from "@/server/state";

export const dynamic = "force-dynamic";

export async function GET() {
  return refusal() ?? Response.json(await withDb(loadState));
}
