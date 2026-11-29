import { describe, expect, it } from "vitest";
import { fitWithin, PRINT_BOX } from "./print-size.ts";

describe("fitWithin", () => {
  it("shrinks a picture to fit the box in its own shape", () => {
    expect(fitWithin({ width: 4000, height: 3000 }, { width: 400, height: 600 })).toEqual({
      width: 400,
      height: 300,
    });
    expect(fitWithin({ width: 500, height: 2000 }, { width: 400, height: 600 })).toEqual({
      width: 150,
      height: 600,
    });
  });

  it("never enlarges a picture smaller than the box", () => {
    expect(fitWithin({ width: 40, height: 30 }, PRINT_BOX)).toEqual({ width: 40, height: 30 });
  });

  it("keeps at least a pixel each way", () => {
    expect(fitWithin({ width: 9000, height: 1 }, { width: 400, height: 600 })).toEqual({
      width: 400,
      height: 1,
    });
  });
});

describe("PRINT_BOX", () => {
  it("is about 150 dots to the inch across the most room a picture has", () => {
    // The most room a picture has in its quarter of A4 is 3 by 4.3 inches.
    expect(PRINT_BOX.width / 3).toBeGreaterThan(140);
    expect(PRINT_BOX.width / 3).toBeLessThan(160);
    expect(PRINT_BOX.height / 4.3).toBeGreaterThan(140);
    expect(PRINT_BOX.height / 4.3).toBeLessThan(160);
  });
});
