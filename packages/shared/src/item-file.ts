import { z } from "zod";
import type { DepartmentId } from "./api-routes.ts";
import { fileTypeOf, ItemFileName, UploadedFileName } from "./file-name.ts";
import { StoreImageDescription, StoreImageRetirement } from "./stores.ts";

/**
 * The Production departments that keep files per item, each in its own folder,
 * `<production>/<item id>/<department>/` (ADR 0030, ADR 0032). Each has the same routes, named
 * after it (`/scenery-files`, `/sfx-files`, `/wardrobe-files`), and the shapes below.
 */
export const fileDepartments = ["scenery", "sfx", "wardrobe"] as const;
export type FileDepartment = (typeof fileDepartments)[number];

/** An id, such as an item's, that can safely name a folder or part of a key: letters, digits,
 *  - and _ only, as the API's ids are. */
export const FolderId = z.string().regex(/^[\w-]{1,40}$/);

export const ItemFile = z.strictObject({
  name: ItemFileName,
  /** In bytes. */
  size: z.number().int().min(0),
});

/** GET /api/productions/{productionId}/items/{itemId}/scenery-files: the item's files, as
 *  file storage holds them now (production-scenery FR6). */
export const ItemFileList = z.strictObject({ files: z.array(ItemFile) });

/** GET /api/productions/{productionId}/scenery-file-counts: how many files each item has, by
 *  item id, as file storage holds them now (production-overview FR14). An item with none may be
 *  left out. */
export const ItemFileCounts = z.strictObject({
  counts: z.record(z.string(), z.number().int().min(0)),
});

/** GET /api/productions/{productionId}/items/{itemId}/scenery-file-link?name=…: a short-lived
 *  link that opens or downloads one file (production-scenery FR10): file storage's, over HTTPS,
 *  or the local API's when run locally. Never anything else the page could be sent to. */
export const ItemFileLink = z.strictObject({
  url: z
    .string()
    .refine((url) => url.startsWith("https://") || url.startsWith("/api/local-files/")),
});

/** The file-link route's query: the file, and `download=true` for a link that always saves it
 *  under its stored name, even one the browser would show (production-image-gallery FR10). */
export const ItemFileLinkQuery = z.object({
  name: ItemFileName,
  download: z.literal("true").optional(),
});

/** How long a file's link works, in seconds: long enough to start a download or upload on a
 *  slow phone, short enough to be useless if shared (production-scenery security NFR). */
export const FILE_LINK_SECONDS = 5 * 60;

/** GET /api/productions/{productionId}/items/{itemId}/scenery-image-links: a short-lived link
 *  to each of the item's images (production-image-gallery FR1), from one request. A store's
 *  links give each image's description too, if it has one (stores FR17), and its record if
 *  it's retired (FR31); an item's images have neither. */
export const ItemImageLinks = z.strictObject({
  links: z.array(
    z.strictObject({
      name: ItemFileName,
      url: ItemFileLink.shape.url,
      description: StoreImageDescription.optional(),
      retired: StoreImageRetirement.optional(),
    }),
  ),
});

/** The largest file storage keeps: 100 MB, in the decimal units the page shows sizes in
 *  (production-scenery FR8). */
export const MAX_ITEM_FILE_BYTES = 100_000_000;

/** POST /api/productions/{productionId}/items/{itemId}/scenery-uploads: what's about to be
 *  uploaded. A name already on the item is refused unless replace is true (FR9). */
export const ItemFileUploadRequest = z.strictObject({
  name: UploadedFileName,
  /** In bytes. */
  size: z.number().int().min(0).max(MAX_ITEM_FILE_BYTES),
  replace: z.boolean().optional(),
});

/** Where the browser sends the file, straight to file storage, as a form with these fields
 *  and then the file (ADR 0030): file storage's, over HTTPS, or the local API's when run
 *  locally. */
export const ItemFileUpload = z.strictObject({
  url: ItemFileLink.shape.url,
  fields: z.record(z.string(), z.string()),
});

// Types the browser shows itself and that can't run script: never HTML, SVG or XML.
const browserTypes = new Map([
  ["PDF", "application/pdf"],
  ["JPG", "image/jpeg"],
  ["JPEG", "image/jpeg"],
  ["PNG", "image/png"],
  ["GIF", "image/gif"],
  ["WEBP", "image/webp"],
  ["TXT", "text/plain; charset=utf-8"],
]);

// Audio, which can't run script either, plays in the browser's own player, but only on SFX,
// where it's the cues themselves (production-sfx-wardrobe FR6).
const audioTypes = new Map([
  ["MP3", "audio/mpeg"],
  ["WAV", "audio/wav"],
  ["M4A", "audio/mp4"],
  ["AAC", "audio/aac"],
  ["OGG", "audio/ogg"],
]);

/**
 * The type a department's file opens in the browser as, from its name alone, so neither
 * storage nor whoever uploaded it can make a file open; undefined for a file that only
 * downloads.
 */
export function browserTypeOf(name: string, department: DepartmentId) {
  const type = fileTypeOf(name) ?? "";
  return browserTypes.get(type) ?? (department === "sfx" ? audioTypes.get(type) : undefined);
}

/** Whether a file is an image the browser shows (JPG, PNG, GIF or WebP), in every department,
 *  from its name alone, so it's a thumbnail in the item's Images rather than a row
 *  (production-image-gallery FR1). */
export const isGalleryImage = (name: string) =>
  browserTypes.get(fileTypeOf(name) ?? "")?.startsWith("image/") ?? false;

/** The extensions isGalleryImage counts, as a file picker's accept list names them. */
export const galleryImageExtensions = [...browserTypes]
  .filter(([, type]) => type.startsWith("image/"))
  .map(([type]) => `.${type.toLowerCase()}`);

export type ItemFile = z.infer<typeof ItemFile>;
export type ItemFileList = z.infer<typeof ItemFileList>;
export type ItemFileLink = z.infer<typeof ItemFileLink>;
export type ItemFileLinkQuery = z.infer<typeof ItemFileLinkQuery>;
export type ItemFileUploadRequest = z.infer<typeof ItemFileUploadRequest>;
export type ItemFileUpload = z.infer<typeof ItemFileUpload>;
export type ItemImageLinks = z.infer<typeof ItemImageLinks>;
