import { isGalleryImage, storeIds } from "@app/shared";
import type { Handler } from "#/http/handler.ts";
import { jsonResponse } from "#/http/json.ts";
import type { StoreDescriptionStore } from "./store-description-store.ts";
import type { StoreImageStore } from "./store-image-store.ts";

// GET /api/stores/image-counts: how many images each store in the shared list holds, from one
// request, for the Stores overview (stores FR27). Open to every signed-in role, as the images
// themselves are. Counted from storage each time, as the store's page lists it, leaving out
// those retired: only what's in store (FR29).
export function createCountStoreImages(
  images: StoreImageStore,
  descriptions: StoreDescriptionStore,
): Handler {
  return async () => {
    const counted = await Promise.all(
      storeIds.map(async (store) => {
        const [files, details] = await Promise.all([images.list(store), descriptions.list(store)]);
        const inStore = files.filter(
          ({ name }) => isGalleryImage(name) && details.get(name)?.retired === undefined,
        );
        return [store, inStore.length] as const;
      }),
    );
    return jsonResponse(200, { counts: Object.fromEntries(counted) });
  };
}
