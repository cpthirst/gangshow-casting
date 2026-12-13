import { SaveCostumeSheetHeadingRequest } from "@app/shared";
import { type Handler, inProduction } from "#/http/handler.ts";
import { jsonResponse, parseJson } from "#/http/json.ts";
import type { CostumeSheetHeadingStore } from "./costume-sheet-heading-store.ts";

// PUT /api/productions/{productionId}/costume-sheet-heading: replaces the heading, unless
// someone else saved it since the revision in the body (production-costume-sheets FR17). Only
// admins (routeNeeds), and only in the newest production (accessRefusal).
export function createSaveCostumeSheetHeading(headings: CostumeSheetHeadingStore): Handler {
  return inProduction(async (productionId, event) => {
    const request = SaveCostumeSheetHeadingRequest.safeParse(parseJson(event.body));
    if (!request.success) return { statusCode: 400 };
    const { revision, ...fields } = request.data;
    const saved = await headings.save(productionId, revision, fields);
    if (saved === "stale") return { statusCode: 409 };
    return jsonResponse(200, saved);
  });
}
