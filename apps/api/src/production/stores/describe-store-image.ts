import { DescribeStoreImageRequest, ItemFileName, isGalleryImage, storeOf } from "@app/shared";
import type { Handler } from "#/http/handler.ts";
import { parseJson } from "#/http/json.ts";
import type { StoreDescriptionStore } from "./store-description-store.ts";
import type { StoreImageStore } from "./store-image-store.ts";

// PUT /api/stores/{storeId}/images?name=…: replace one of the store's images' description, for
// everyone; "" clears it (stores FR15). Only the store's own permissions, or an admin, get here
// (stores.ts in @app/shared). 404 for a department with no store, or an image that isn't there,
// as when removed in another browser since the page loaded, so the page can say so.
export function createDescribeStoreImage(
  images: StoreImageStore,
  descriptions: StoreDescriptionStore,
): Handler {
  return async (event) => {
    const store = storeOf(event.pathParameters?.storeId);
    if (store === undefined) return { statusCode: 404 };
    // A valid name can't reach outside the store's folder.
    const name = ItemFileName.safeParse(event.queryStringParameters?.name);
    const request = DescribeStoreImageRequest.safeParse(parseJson(event.body));
    if (!name.success || !request.success) return { statusCode: 400 };
    // Only an image the store holds is described, so no description waits for a later one. One
    // removed between this look and the save leaves a description nothing shows (ADR 0043).
    if (!isGalleryImage(name.data) || !(await images.has(store, name.data))) {
      return { statusCode: 404 };
    }
    await descriptions.describe(store, name.data, request.data.description);
    return { statusCode: 204 };
  };
}
