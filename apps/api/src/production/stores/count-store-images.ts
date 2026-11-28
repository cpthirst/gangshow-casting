import { isGalleryImage, storeIds } from "@app/shared";
import type { Handler } from "#/http/handler.ts";
import { jsonResponse } from "#/http/json.ts";
import type { StoreImageStore } from "./store-image-store.ts";

// GET /api/stores/image-counts: how many images each store in the shared list holds, from one
// request, for the Stores overview (stores FR27). Open to every signed-in role, as the images
// themselves are. Counted from storage each time, as the store's page lists it.
export function createCountStoreImages(images: StoreImageStore): Handler {
  return async () => {
    const counted = await Promise.all(
      storeIds.map(async (store) => {
        const files = await images.list(store);
        return [store, files.filter(({ name }) => isGalleryImage(name)).length] as const;
      }),
    );
    return jsonResponse(200, { counts: Object.fromEntries(counted) });
  };
}
