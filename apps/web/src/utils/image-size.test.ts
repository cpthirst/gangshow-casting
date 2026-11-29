import { describe, expect, it } from "vitest";
import { bmpOf, gifOf, jpgOf, pngOf } from "./image.fixture.ts";
import { imageSize } from "./image-size.ts";

describe("imageSize", () => {
  it.each([
    ["PNG", pngOf(640, 480), "png"],
    ["GIF", gifOf(640, 480), "gif"],
    ["JPEG", jpgOf(640, 480), "jpg"],
    ["BMP", bmpOf(640, 480), "bmp"],
  ])("reads a %s's type and size from its bytes", (_kind, file, type) => {
    expect(imageSize(file)).toEqual({ type, width: 640, height: 480 });
  });

  it("knows nothing of a file it can't read", () => {
    expect(imageSize(new Uint8Array([0x52, 0x49, 0x46, 0x46]))).toBeUndefined();
    expect(imageSize(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))).toBeUndefined();
  });
});
