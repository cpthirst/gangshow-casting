import type { Handler } from "#/http/handler.ts";
import { heldStoreImage } from "./held-store-image.ts";
import type { StoreDescriptionStore } from "./store-description-store.ts";
import type { StoreImageStore } from "./store-image-store.ts";

// DELETE /api/stores/{storeId}/retirements?name=…: restores one of the store's retired images,
// for everyone, forgetting its date and reason (stores FR32); one that isn't retired is left as
// it is. Only the store's own permissions, or an admin, get here (stores.ts in @app/shared).
// 400 and 404 as heldStoreImage says.
export function createRestoreStoreImage(
  images: StoreImageStore,
  descriptions: StoreDescriptionStore,
): Handler {
  return async (event) => {
    const held = await heldStoreImage(event, images);
    if ("statusCode" in held) return held;
    await descriptions.retire(held.store, held.name, undefined);
    return { statusCode: 204 };
  };
}
