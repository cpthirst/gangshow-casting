import { type Handler, inProduction } from "#/http/handler.ts";
import { jsonResponse } from "#/http/json.ts";
import type { CostumeSheetHeadingStore } from "./costume-sheet-heading-store.ts";

// GET /api/productions/{productionId}/costume-sheet-heading: what heads every costume sheet
// (production-costume-sheets FR17, FR18). Everyone reads it, as everyone generates the sheets.
export function createGetCostumeSheetHeading(headings: CostumeSheetHeadingStore): Handler {
  return inProduction(async (productionId) => jsonResponse(200, await headings.get(productionId)));
}
