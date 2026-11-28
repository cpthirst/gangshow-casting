import { EditStoreImageRequest, nameParts } from "@app/shared";
import type { Handler } from "#/http/handler.ts";
import { messageResponse, parseJson } from "#/http/json.ts";
import { heldStoreImage } from "./held-store-image.ts";
import type { StoreDescriptionStore } from "./store-description-store.ts";
import type { StoreImageStore } from "./store-image-store.ts";

// PUT /api/stores/{storeId}/images?name=…: one of the store's images' name and description,
// for everyone (stores FR15, FR16). A new name renames the image, keeping its extension, and
// its description and any retirement go with it; "" clears the description. Only the store's
// own permissions, or an admin, get here (stores.ts in @app/shared). 400 for a new name with
// another extension; 409, saying so, for a name the store already has, changing neither; 400
// and 404 as heldStoreImage says.
export function createEditStoreImage(
  images: StoreImageStore,
  descriptions: StoreDescriptionStore,
): Handler {
  return async (event) => {
    const request = EditStoreImageRequest.safeParse(parseJson(event.body));
    if (!request.success) return { statusCode: 400 };
    const held = await heldStoreImage(event, images);
    if ("statusCode" in held) return held;
    const { store, name } = held;
    // The name follows an uploaded file's rules even when it's unchanged.
    const { name: newName, description } = request.data;
    if (nameParts(newName).extension !== nameParts(name).extension) return { statusCode: 400 };
    const renamed = newName !== name;
    if (renamed) {
      const moved = await images.rename(store, name, newName);
      if (moved === "taken") return messageResponse(409, `${newName} is already in the store.`);
      if (moved === "gone") return { statusCode: 404 };
      // Its details go with it, a retirement too, before the new description replaces its old.
      await descriptions.move(store, name, newName);
    }
    await descriptions.describe(store, newName, description);
    return { statusCode: 204 };
  };
}
