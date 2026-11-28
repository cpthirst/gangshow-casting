import { EditStoreImageRequest, renamedKeepingExtension, UploadedFileName } from "@app/shared";

/** What a stores image's dialog saves, or why its name can't be saved (stores FR15, FR16):
 *  the name typed, trimmed, keeps the image's extension, and follows the rule an uploaded
 *  file's name does. */
export function storeImageEditFrom(
  name: string,
  typedName: string,
  typedDescription: string,
): { ok: true; request: EditStoreImageRequest } | { ok: false; nameError: string } {
  const stem = typedName.trim();
  if (!stem) return { ok: false, nameError: "Enter a name" };
  const renamed = renamedKeepingExtension(name, stem);
  if (!UploadedFileName.safeParse(renamed).success) {
    return { ok: false, nameError: "Enter a name without /, \\ or ${" };
  }
  // The description's field takes no more than it holds.
  const request = EditStoreImageRequest.parse({ name: renamed, description: typedDescription });
  return { ok: true, request };
}
