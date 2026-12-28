import { resetLocal, usingRealDatabase, withDb } from "@/server/db";
import { refusal } from "@/server/guard";
import { BookingConflict, lockWeek, runRules, sendWeek } from "@/server/repo";
import { loadState, removeBooking, reopenWeek, saveBookings, setGuides, setHouses, toggleBlockout } from "@/server/state";

export const dynamic = "force-dynamic";

/** One endpoint for every admin change. Each call answers with the fresh state. */
export async function POST(req: Request) {
  const no = await refusal();
  if (no) return no;
  const { action, args } = (await req.json()) as { action: string; args: never[] };
  try {
    let result: unknown = null;
    if (action === "reset") {
      if (usingRealDatabase()) return Response.json({ error: "Reset is only for the sample database." }, { status: 400 });
      resetLocal();
    } else {
      result = await withDb(async (db) => {
        switch (action) {
          case "saveBookings": return saveBookings(db, args[0]);
          case "removeBooking": return removeBooking(db, args[0]);
          case "toggleBlockout": return toggleBlockout(db, args[0], args[1], args[2], args[3]);
          case "runRules": return runRules(db, args[0]);
          case "lockWeek": return lockWeek(db, args[0]);
          case "sendWeek": return sendWeek(db, args[0]);
          case "reopenWeek": return reopenWeek(db, args[0]);
          case "setGuides": return setGuides(db, args[0]);
          case "setHouses": return setHouses(db, args[0]);
          default: throw new Error(`Unknown action ${action}`);
        }
      });
    }
    return Response.json({ result, state: await withDb(loadState) });
  } catch (e) {
    if (e instanceof BookingConflict) return Response.json({ error: e.message }, { status: 409 });
    console.error(e);
    return Response.json({ error: "That change could not be saved." }, { status: 500 });
  }
}
