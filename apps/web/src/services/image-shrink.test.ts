import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gifOf, jpgOf } from "@/utils/image.fixture.ts";
import { PRINT_BOX } from "@/utils/print-size.ts";
import { standInCanvas } from "./image-shrink.fixture.ts";
import { shrinkImage } from "./image-shrink.ts";

let canvas: ReturnType<typeof standInCanvas>;
beforeEach(() => {
  canvas = standInCanvas();
});
afterEach(() => vi.unstubAllGlobals());

describe("shrinkImage", () => {
  it("makes a phone photo a JPEG no bigger than print size, in its own shape", async () => {
    const shrunk = await shrinkImage(new Blob([jpgOf(4000, 3000)]), PRINT_BOX);

    expect(shrunk).toEqual({ data: jpgOf(450, 338), width: 450, height: 338 });
    expect(canvas.saved).toEqual([
      { width: 450, height: 338, type: "image/jpeg", quality: expect.any(Number) },
    ]);
    expect(canvas.saved[0]?.quality).toBeLessThanOrEqual(0.8);
  });

  it("keeps a small image at its own size, as a JPEG", async () => {
    const shrunk = await shrinkImage(new Blob([gifOf(40, 30)]), PRINT_BOX);

    expect(shrunk).toEqual({ data: jpgOf(40, 30), width: 40, height: 30 });
  });

  it("gives nothing for a file that won't decode", async () => {
    expect(await shrinkImage(new Blob([new Uint8Array([1, 2, 3])]), PRINT_BOX)).toBeUndefined();
  });
});
