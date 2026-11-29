// The catalogue's pictures at print size (stores FR23): no more pixels than their quarter of an
// A4 page needs to print well, so a store of phone photos makes a catalogue small enough to
// email.

interface Size {
  width: number;
  height: number;
}

/** The most pixels a catalogue picture needs: about 150 to the inch across the room a picture
 *  has in its quarter of the page, which is never more than 3 by 4.3 inches. */
export const PRINT_BOX: Size = { width: 450, height: 650 };

/** The size scaled down to fit the box in its own shape, never up, and never below a pixel. */
export function fitWithin({ width, height }: Size, box: Size): Size {
  const scale = Math.min(1, box.width / width, box.height / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
