import { ItemFileName, isGalleryImage, type StoreId, storeOf } from "@app/shared";
import type { ApiEvent } from "#/http/handler.ts";
import type { StoreImageStore } from "./store-image-store.ts";

/**
 * The store a change's path names, and the image in it its query names, or the answer to give
 * instead: 404 for a department with no store, 400 for a name that could reach outside the
 * store's folder, and 404 for an image the store doesn't hold, as when renamed or removed in
 * another browser since the page loaded, so the page can say so. One removed between this look
 * and the change leaves details nothing shows (ADR 0043).
 */
export async function heldStoreImage(
  event: ApiEvent,
  images: StoreImageStore,
): Promise<{ store: StoreId; name: string } | { statusCode: 400 | 404 }> {
  const store = storeOf(event.pathParameters?.storeId);
  if (store === undefined) return { statusCode: 404 };
  const name = ItemFileName.safeParse(event.queryStringParameters?.name);
  if (!name.success) return { statusCode: 400 };
  if (!isGalleryImage(name.data) || !(await images.has(store, name.data))) {
    return { statusCode: 404 };
  }
  return { store, name: name.data };
}
