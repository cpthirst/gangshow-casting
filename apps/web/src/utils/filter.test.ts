import { describe, expect, it } from "vitest";
import { matchesLabel, textMatches } from "./filter.ts";

describe("matchesLabel", () => {
  it("counts everything while nothing is filtered", () => {
    expect(matchesLabel(4, 4, false, "image")).toBe("4 images");
  });

  it("counts the matches out of everything while filtered", () => {
    expect(matchesLabel(1, 4, true, "image")).toBe("1 of 4 images");
  });

  it("names one thing in the singular", () => {
    expect(matchesLabel(1, 1, false, "cast member")).toBe("1 cast member");
  });
});

describe("textMatches", () => {
  it("matches any part of any of the texts, ignoring case", () => {
    expect(textMatches("GOLD", "crown.jpg", "Gold, child's size")).toBe(true);
    expect(textMatches("sash", "gold-sash.jpg")).toBe(true);
  });

  it("ignores accents and surrounding spaces in what's typed", () => {
    expect(textMatches("  zoe ", "Zoë")).toBe(true);
  });

  it("skips a text that isn't there", () => {
    expect(textMatches("wig", "tunic.jpg", undefined)).toBe(false);
  });
});
