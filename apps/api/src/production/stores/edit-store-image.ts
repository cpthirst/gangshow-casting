import {
  EditStoreImageRequest,
  ItemFileName,
  isGalleryImage,
  nameParts,
  storeOf,
} from "@app/shared";
import type { Handler } from "#/http/handler.ts";
import { messageResponse, parseJson } from "#/http/json.ts";
import type { StoreDescriptionStore } from "./store-description-store.ts";
import type { StoreImageStore } from "./store-image-store.ts";

// PUT /api/stores/{storeId}/images?name=…: one of the store's images' name and description,
// for everyone (stores FR15, FR16). A new name renames the image, keeping its extension, and
// its description goes with it; "" clears the description. Only the store's own permissions, or
// an admin, get here (stores.ts in @app/shared). 400 for a new name with another extension;
// 409, saying so, for a name the store already has, changing neither; 404 for a department with
// no store, or an image that isn't there, as when renamed or removed in another browser since
// the page loaded, so the page can say so.
export function createEditStoreImage(
  images: StoreImageStore,
  descriptions: StoreDescriptionStore,
): Handler {
  return async (event) => {
    const store = storeOf(event.pathParameters?.storeId);
    if (store === undefined) return { statusCode: 404 };
    // A valid name can't reach outside the store's folder.
    const name = ItemFileName.safeParse(event.queryStringParameters?.name);
    const request = EditStoreImageRequest.safeParse(parseJson(event.body));
    if (!name.success || !request.success) return { statusCode: 400 };
    // The name follows an uploaded file's rules even when it's unchanged.
    const { name: newName, description } = request.data;
    if (nameParts(newName).extension !== nameParts(name.data).extension) {
      return { statusCode: 400 };
    }
    // Only an image the store holds is described, so no description waits for a later one. One
    // removed between this look and the save leaves a description nothing shows (ADR 0043).
    if (!isGalleryImage(name.data) || !(await images.has(store, name.data))) {
      return { statusCode: 404 };
    }
    const renamed = newName !== name.data;
    if (renamed) {
      const moved = await images.rename(store, name.data, newName);
      if (moved === "taken") return messageResponse(409, `${newName} is already in the store.`);
      if (moved === "gone") return { statusCode: 404 };
    }
    // The new name's first, so a failure between the two leaves the old row, which nothing
    // shows, rather than losing the description.
    await descriptions.describe(store, newName, description);
    if (renamed) await descriptions.remove(store, name.data);
    return { statusCode: 204 };
  };
}
