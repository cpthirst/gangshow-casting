import { describe, expect, it } from "vitest";
import { inStoreFirst, retirementFrom, retirementLines } from "./store-retirement.ts";

describe("a stores image's retirement", () => {
  it("saves the day and the reason, trimmed", () => {
    expect(retirementFrom("2026-11-03", "  Leg snapped at the 2026 get-out ")).toEqual({
      ok: true,
      request: { on: "2026-11-03", reason: "Leg snapped at the 2026 get-out" },
    });
  });

  it("needs a reason and a day", () => {
    expect(retirementFrom("2026-11-03", "  ")).toEqual({
      ok: false,
      errors: { reason: "Enter a reason" },
    });
    expect(retirementFrom("", "Dented")).toEqual({
      ok: false,
      errors: { on: "Enter the date retired" },
    });
  });

  it("says when and why", () => {
    const retired = { on: "2026-11-03", reason: "Leg snapped" };

    expect(retirementLines(retired)).toEqual(["Retired 3 November 2026", "Leg snapped"]);
  });

  it("puts the images in store first, then the retired, each in the order given", () => {
    const retired = { on: "2026-11-03", reason: "Leg snapped" };
    const images = [
      { name: "barrel.jpg", retired },
      { name: "crown.jpg" },
      { name: "throne.jpg", retired },
    ];

    expect(inStoreFirst(images).map(({ name }) => name)).toEqual([
      "crown.jpg",
      "barrel.jpg",
      "throne.jpg",
    ]);
  });
});
