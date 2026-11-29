// Made-up image files, just long enough for their size to be read from them: what a test
// needs of a photo, without a real one.

const bytes = (...parts: number[][]) => new Uint8Array(parts.flat());
const u16be = (n: number) => [n >> 8, n & 0xff];
const u16le = (n: number) => [n & 0xff, n >> 8];
const u32be = (n: number) => [n >>> 24, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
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

/** A JPEG's start and frame header. */
export const jpgOf = (width: number, height: number) =>
  bytes([0xff, 0xd8], [0xff, 0xc0], u16be(11), [8], u16be(height), u16be(width), [1, 1, 0x11, 0]);

/** The size a file made above says it is; undefined for anything else, as a broken file. */
export function sizeOf(file: Uint8Array) {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  if (file[0] === 0x89 && file.byteLength >= 24) {
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (file[0] === 0x47 && file.byteLength >= 10) {
    return { width: view.getUint16(6, true), height: view.getUint16(8, true) };
  }
  if (file[0] === 0xff && file[2] === 0xff && file[3] === 0xc0 && file.byteLength >= 11) {
    return { width: view.getUint16(9), height: view.getUint16(7) };
  }
  return undefined;
}
