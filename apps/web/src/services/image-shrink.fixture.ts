import { vi } from "vitest";
import { jpgOf, sizeOf } from "@/utils/image.fixture.ts";

// The browser's image decoding and canvas, which happy-dom hasn't got, standing in for them
// with the made-up files in image.fixture.ts.

/**
 * Decodes a made-up image at the size it says, refusing anything else as a broken file, and
 * draws it into a canvas that saves a made-up JPEG of the canvas's size. Gives every JPEG
 * saved, with its size and quality, in order.
 */
export function standInCanvas() {
  const saved: { width: number; height: number; type: string; quality: number | undefined }[] = [];
  const decode = vi.fn(async (file: Blob) => {
    const size = sizeOf(new Uint8Array(await file.arrayBuffer()));
    if (!size) throw new DOMException("The image can't be decoded.", "InvalidStateError");
    return { ...size, close: vi.fn() };
  });
  class StandInCanvas {
    constructor(
      readonly width: number,
      readonly height: number,
    ) {}
    getContext() {
      return { fillStyle: "", fillRect: vi.fn(), drawImage: vi.fn() };
    }
    async convertToBlob({ type = "image/png", quality }: { type?: string; quality?: number } = {}) {
      saved.push({ width: this.width, height: this.height, type, quality });
      return new Blob([jpgOf(this.width, this.height)], { type });
    }
  }
  vi.stubGlobal("createImageBitmap", decode);
  vi.stubGlobal("OffscreenCanvas", StandInCanvas);
  return { saved, decode };
}
