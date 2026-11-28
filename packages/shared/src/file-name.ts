import { z } from "zod";

// A slash or backslash would reach into another folder; control characters can hide that.
const isUnsafe = (char: string) =>
  char === "/" || char === "\\" || char.charCodeAt(0) < 32 || char === "\u007f";

/** The longest a file's name may be, in characters. */
export const MAX_FILE_NAME_LENGTH = 255;

/**
 * A scenery file's name: the last part of its key in file storage, after
 * `<production>/<item id>/scenery/` (ADR 0030), and an SFX or Wardrobe file's, after `…/sfx/`
 * or `…/wardrobe/`, or a store's image's, after `stores/<store>/` (ADR 0043). It can't reach
 * outside its folder.
 */
export const ItemFileName = z
  .string()
  .min(1)
  .max(MAX_FILE_NAME_LENGTH)
  .refine((name) => name !== "." && name !== ".." && ![...name].some(isUnsafe));

/** The name a file is given in the app, by uploading it or renaming it (stores FR16). */
export const UploadedFileName = ItemFileName.refine(
  // S3 swaps "${filename}" in an upload form's key for the name the browser sends, so a name
  // holding it could land at a key the API never checked.
  (name) => !name.includes("${"),
);

/** A name split at its extension: "IMG_4021.jpg" is "IMG_4021" and ".jpg". A name with no
 *  extension, such as "notes", ".hidden" or "trailing.", is all stem. */
export function nameParts(name: string) {
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return { stem: name, extension: "" };
  return { stem: name.slice(0, dot), extension: name.slice(dot) };
}

/** A file's type, from its name's extension in capitals ("PDF"); undefined if it has none. */
export function fileTypeOf(name: string) {
  const { extension } = nameParts(name);
  return extension ? extension.slice(1).toUpperCase() : undefined;
}

/** A file's new name, keeping its extension whatever the new one ends in (stores FR16):
 *  "IMG_4021.jpg" renamed "wooden-sword.png" is "wooden-sword.png.jpg". */
export const renamedKeepingExtension = (name: string, stem: string) =>
  `${stem}${nameParts(name).extension}`;
