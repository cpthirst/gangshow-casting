import { fitWithin } from "@/utils/print-size.ts";

// Shrinking an image in the browser, which decodes it, turned as the camera says (EXIF), and
// draws it into a canvas no bigger than it needs.

/** JPEG quality: plenty for a printed photo, at a fraction of a phone's file size. */
const QUALITY = 0.75;

/** The image as a JPEG fitted within the box, on white where it's see-through; undefined if
 *  the browser can't decode it, as a broken file. */
export async function shrinkImage(file: Blob, box: { width: number; height: number }) {
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file);
  } catch {
    return undefined;
  }
  try {
    // A broken file can decode to nothing, which no canvas can be made of.
    if (image.width === 0 || image.height === 0) return undefined;
    const { width, height } = fitWithin(image, box);
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d");
    // Only a browser without 2D canvases gives none.
    if (!context) return undefined;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const jpeg = await canvas.convertToBlob({ type: "image/jpeg", quality: QUALITY });
    return { data: new Uint8Array(await jpeg.arrayBuffer()), width, height };
  } finally {
    image.close();
  }
}
