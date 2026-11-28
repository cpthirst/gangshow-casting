import {
  browserTypeOf,
  type DepartmentId,
  type FileDepartment,
  fileTypeOf,
  type ItemFile,
  isGalleryImage,
  MAX_ITEM_FILE_BYTES,
} from "@app/shared";
import { icons } from "./icons.ts";

/** What the page asks before an upload replaces the item's file of the same name (FR9):
 *  there's no history, so the old copy is gone for good. */
export const replaceQuestion = (name: string) =>
  `Replace ${name}? The old copy can't be brought back.`;

/** What the page asks once before replacing the files a batch kept back (stores FR11). */
export const replaceFilesQuestion = (count: number) =>
  count === 1
    ? "Replace 1 file? The old copy can't be brought back."
    : `Replace ${count} files? The old copies can't be brought back.`;

/** Why the page won't upload a file, before asking the API: it's too big (FR8), or a store's
 *  upload, which takes only images, isn't one (stores FR11); undefined if it may. */
export function uploadRefusal({ name, size }: { name: string; size: number }, forStore = false) {
  if (forStore && !isGalleryImage(name)) {
    return `${name} isn't an image the store keeps, so it wasn't uploaded.`;
  }
  if (size > MAX_ITEM_FILE_BYTES) return `${name} is over 100 MB, so it wasn't uploaded.`;
  return undefined;
}

/** Why a batch kept a file back: its name is already there, so it waits to be replaced
 *  (stores FR11). */
export const keptBackReason = (name: string) =>
  `There's already a file called ${name}, so it wasn't uploaded.`;

/** Why a batch didn't upload a file a second time under one name: it keeps the first. */
export const twiceInBatchReason = (name: string) =>
  `${name} is in the batch twice, so the second wasn't uploaded.`;

/** What the page says when an upload failed on the way. */
export const failedUploadReason = (name: string) =>
  `${name} wasn't uploaded. Check your connection and try again.`;

/** Whether choosing the department's file opens it in a new tab, rather than downloading it. */
export const opensInBrowser = (name: string, department: DepartmentId) =>
  browserTypeOf(name, department) !== undefined;

/** A file's name for screen readers: what choosing it does, and the file's type (FR10). */
export function fileLabel(name: string, department: DepartmentId) {
  const action = `${opensInBrowser(name, department) ? "Open" : "Download"} ${name}`;
  const type = fileTypeOf(name);
  return type ? `${action}, ${type} file` : action;
}

// Each icon and the extensions that show it; images all share one.
const typesByIcon = [
  [icons.pdfFile, ["PDF"]],
  [icons.wordFile, ["DOC", "DOCX"]],
  [icons.excelFile, ["XLS", "XLSX"]],
  [icons.powerPointFile, ["PPT", "PPTX"]],
  [
    icons.imageFile,
    ["GIF", "JPG", "JPEG", "PNG", "WEBP", "SVG", "BMP", "TIF", "TIFF", "HEIC", "AVIF"],
  ],
] as const;

/** The icon on a department's file's row, from its name: its type's own, or the general file
 *  icon (FR7). Audio has its own only where it plays in the browser, on SFX
 *  (production-sfx-wardrobe FR6); elsewhere it only downloads. */
export function fileIconOf(name: string, department: FileDepartment) {
  if (browserTypeOf(name, department)?.startsWith("audio/")) return icons.audioFile;
  const type = fileTypeOf(name);
  const found = typesByIcon.find(([, types]) => types.some((each) => each === type));
  return found?.[0] ?? icons.file;
}

const byName = new Intl.Collator("en-GB", { sensitivity: "base", numeric: true });

/** The files sorted by name, as people read them: ignoring case, numbers in order (FR7). */
export const sortFiles = <File extends Pick<ItemFile, "name">>(files: readonly File[]) =>
  [...files].sort((a, b) => byName.compare(a.name, b.name));

// Decimal units, as phones and most computers show file sizes.
const units = [
  { unit: "GB", bytes: 1e9 },
  { unit: "MB", bytes: 1e6 },
  { unit: "KB", bytes: 1e3 },
];

/** A file's size, short enough for a row: "2.4 MB", "800 KB". */
export function fileSize(bytes: number) {
  const fits = units.find(({ bytes: size }) => bytes >= size);
  if (!fits) return bytes === 1 ? "1 byte" : `${bytes} bytes`;
  // Whole kilobytes are enough; bigger units keep one decimal place if it says something.
  const digits = fits.unit === "KB" ? 0 : 1;
  return `${Number((bytes / fits.bytes).toFixed(digits))} ${fits.unit}`;
}
