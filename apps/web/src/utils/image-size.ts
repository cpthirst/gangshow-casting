// An image's type and size in pixels, read from the start of its file, for the types a Word
// document can hold. The catalogue needs each image's shape to fit it to its quarter of a page
// without stretching it (stores FR22).

export interface ImageSize {
  type: "jpg" | "png" | "gif" | "bmp";
  width: number;
  height: number;
}

const startsWith = (file: Uint8Array, ...start: number[]) =>
  start.every((byte, i) => file[i] === byte);

/** The image's type and size, or undefined if it isn't a JPEG, PNG, GIF or BMP. */
export function imageSize(file: Uint8Array): ImageSize | undefined {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const fits = (length: number) => file.byteLength >= length;
  if (startsWith(file, 0x89, 0x50, 0x4e, 0x47) && fits(24)) {
    return { type: "png", width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (startsWith(file, 0x47, 0x49, 0x46) && fits(10)) {
    return { type: "gif", width: view.getUint16(6, true), height: view.getUint16(8, true) };
  }
  if (startsWith(file, 0x42, 0x4d) && fits(26)) {
    // A BMP stored top to bottom gives its height as negative.
    const height = Math.abs(view.getInt32(22, true));
    return { type: "bmp", width: view.getInt32(18, true), height };
  }
  if (startsWith(file, 0xff, 0xd8)) return jpgSize(view);
  return undefined;
}

// A JPEG's size is in its frame header, a start-of-frame segment (0xC0 to 0xCF, but not
// 0xC4, 0xC8 or 0xCC, which are tables), after whatever segments a camera puts first.
function jpgSize(view: DataView): ImageSize | undefined {
  let at = 2;
  while (at + 9 <= view.byteLength && view.getUint8(at) === 0xff) {
    const marker = view.getUint8(at + 1);
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame) {
      return { type: "jpg", width: view.getUint16(at + 7), height: view.getUint16(at + 5) };
    }
    at += 2 + view.getUint16(at + 2);
  }
  return undefined;
}
