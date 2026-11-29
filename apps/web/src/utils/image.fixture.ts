// Made-up image files, just long enough for their size to be read from them: what a test
// needs of a photo, without a real one.

const bytes = (...parts: number[][]) => new Uint8Array(parts.flat());
const u16be = (n: number) => [n >> 8, n & 0xff];
const u16le = (n: number) => [n & 0xff, n >> 8];
const u32be = (n: number) => [n >>> 24, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
const u32le = (n: number) => u32be(n).reverse();
const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

/** A PNG's signature and IHDR chunk. */
export const pngOf = (width: number, height: number) =>
  bytes(
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    u32be(13),
    ascii("IHDR"),
    u32be(width),
    u32be(height),
    [8, 6, 0, 0, 0],
  );

/** A GIF's header and logical screen. */
export const gifOf = (width: number, height: number) =>
  bytes(ascii("GIF89a"), u16le(width), u16le(height), [0, 0, 0]);

/** A JPEG as a camera writes one: an APP1 segment before the frame that holds its size. */
export const jpgOf = (width: number, height: number) =>
  bytes(
    [0xff, 0xd8],
    [0xff, 0xe1],
    u16be(4),
    [0, 0],
    [0xff, 0xc0],
    u16be(11),
    [8],
    u16be(height),
    u16be(width),
    [1, 1, 0x11, 0],
  );

/** A BMP's file and info headers. */
export const bmpOf = (width: number, height: number) =>
  bytes(ascii("BM"), u32le(0), u32le(0), u32le(54), u32le(40), u32le(width), u32le(height));
