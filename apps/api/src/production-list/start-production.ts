import { mayStartProduction, NewProduction, newestProduction, startRefusal } from "@app/shared";
import type { Handler } from "#/http/handler.ts";
import { jsonResponse, messageResponse, parseJson } from "#/http/json.ts";
import type { CostumeSheetHeadingStore } from "#/production/costumes/costume-sheet-heading-store.ts";
import type { CastStore } from "#/show/cast/cast-store.ts";
import { firstRunningOrder } from "#/show/running-order/first-running-order.ts";
import type { RunningOrderStore } from "#/show/running-order/running-order-store.ts";
import type { ProductionListStore } from "./production-list-store.ts";

interface StartStores {
  productions: ProductionListStore;
  cast: Pick<CastStore, "start">;
  runningOrders: Pick<RunningOrderStore, "save">;
  costumeSheetHeadings: CostumeSheetHeadingStore;
}

// POST /api/productions: starts a new production, empty but for a copy of the newest one's
// costume sheet heading (production-costume-sheets FR17), by its year. Only admins (routeNeeds).
export function createStartProduction(
  { productions, cast, runningOrders, costumeSheetHeadings }: StartStores,
  now = () => new Date(),
): Handler {
  return async (event) => {
    const request = NewProduction.safeParse(parseJson(event.body));
    if (!request.success) return { statusCode: 400 };
    const { year } = request.data;

    const { productions: held } = await productions.list();
    if (!mayStartProduction(year, held)) return messageResponse(400, startRefusal(held));

    // The row in the list goes last, so a listed production always has its cast list, first
    // version and heading. Each is safe to write again, so a start that failed part way can be
    // retried: a first version or heading already there is refused ("conflict", "stale") and
    // left as it was.
    await cast.start(year);
    await runningOrders.save(firstRunningOrder(year, now().toISOString()));
    await copyHeading(costumeSheetHeadings, newestProduction(held), year);
    // Two admins starting different years at once both succeed: the higher is the newest.
    if ((await productions.start(year)) === "exists") {
      return messageResponse(400, startRefusal((await productions.list()).productions));
    }
    return jsonResponse(201, await productions.list());
  };
}

/** Gives a new production the costume sheet heading the newest one has, if any. */
async function copyHeading(headings: CostumeSheetHeadingStore, from: string, to: string) {
  const { revision, instructions, contactEmail } = await headings.get(from);
  if (revision > 0) await headings.save(to, 0, { instructions, contactEmail });
}
