import { StoreImageRetirement } from "@app/shared";
import type { Handler } from "#/http/handler.ts";
import { parseJson } from "#/http/json.ts";
import { heldStoreImage } from "./held-store-image.ts";
import type { StoreDescriptionStore } from "./store-description-store.ts";
import type { StoreImageStore } from "./store-image-store.ts";

// PUT /api/stores/{storeId}/retirements?name=…: marks one of the store's images retired, for
// everyone, keeping it in the store (stores FR29, FR30, FR31): the day and the reason. Only the
// store's own permissions, or an admin, get here (stores.ts in @app/shared). 400 for a body
// that isn't a day and a reason; 400 and 404 as heldStoreImage says.
export function createRetireStoreImage(
  images: StoreImageStore,
  descriptions: StoreDescriptionStore,
): Handler {
  return async (event) => {
    const retirement = StoreImageRetirement.safeParse(parseJson(event.body));
    if (!retirement.success) return { statusCode: 400 };
    const held = await heldStoreImage(event, images);
    if ("statusCode" in held) return held;
    await descriptions.retire(held.store, held.name, retirement.data);
    return { statusCode: 204 };
  };
}
