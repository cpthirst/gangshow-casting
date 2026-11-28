import { describe, expect, it } from "vitest";
import { UploadedFileName } from "./file-name.ts";
import { ItemImageLinks } from "./item-file.ts";
import {
  EditStoreImageRequest,
  mayChangeStore,
  StoreImageCounts,
  StoreImageRetirement,
  storeIds,
  storeOf,
  stores,
  storeTitle,
} from "./stores.ts";

describe("the stores", () => {
  it("are Scenery's, Props' and Wardrobe's, in that order, each titled by its department", () => {
    expect(storeIds.map(storeTitle)).toEqual(["Scenery stores", "Props stores", "Wardrobe stores"]);
  });

  it.each(["sfx", "mic-plot", "../scenery", undefined])("have none for %j", (id) => {
    expect(storeOf(id)).toBeUndefined();
  });

  it("are each changed by their own department's permission, never Director's or Tech's", () => {
    const changers = (store: (typeof storeIds)[number]) =>
      (["casting", "stage", "tech", "wardrobe", "director"] as const).filter((permission) =>
        mayChangeStore([permission], store),
      );

    expect(storeIds.map(changers)).toEqual([["stage"], ["stage"], ["wardrobe"]]);
    expect(storeIds.every((store) => mayChangeStore("admin", store))).toBe(true);
    expect(mayChangeStore([], "scenery")).toBe(false);
  });

  it("each state the rule against photos of cast members (ADR 0010)", () => {
    expect(storeIds.map((store) => stores[store].uploadRule)).toEqual([
      "Scenery and set images only: no photos of cast members.",
      "Props images only: no photos of cast members.",
      "Costume designs and images only: no photos of cast members.",
    ]);
  });

  it("count their images with one count for each store, never another's", () => {
    const counts = { scenery: 12, props: 1, wardrobe: 0 };

    expect(StoreImageCounts.safeParse({ counts }).success).toBe(true);
    expect(StoreImageCounts.safeParse({ counts: { scenery: 12, props: 1 } }).success).toBe(false);
    expect(StoreImageCounts.safeParse({ counts: { ...counts, sfx: 2 } }).success).toBe(false);
    expect(StoreImageCounts.safeParse({ counts: { ...counts, props: -1 } }).success).toBe(false);
  });

  it("describe an image in up to 300 characters, trimmed, with nothing to clear it", () => {
    const described = (description: string) =>
      EditStoreImageRequest.safeParse({ name: "crown.jpg", description });

    expect(described(`  ${"a".repeat(300)}  `)).toEqual({
      success: true,
      data: { name: "crown.jpg", description: "a".repeat(300) },
    });
    expect(described("").success).toBe(true);
    expect(described("a".repeat(301)).success).toBe(false);
  });

  // The rule's own cases are file-name.test.ts's.
  it("name an image by the rule an uploaded file's name follows", () => {
    expect(EditStoreImageRequest.shape.name).toBe(UploadedFileName);
  });

  it("give each image's description with its link, if it has one", () => {
    const url = "https://files.example/crown.jpg";
    const links = (description?: string) => ({
      links: [{ name: "crown.jpg", url, ...(description === undefined ? {} : { description }) }],
    });

    expect(ItemImageLinks.safeParse(links("Gold, fits a child's head")).success).toBe(true);
    expect(ItemImageLinks.safeParse(links()).success).toBe(true);
    expect(ItemImageLinks.safeParse(links("")).success).toBe(false);
    expect(ItemImageLinks.safeParse(links("a".repeat(301))).success).toBe(false);
  });

  it("retire an image on a day, for a reason of up to 300 characters, trimmed, that it needs", () => {
    const retired = (on: string, reason: string) => StoreImageRetirement.safeParse({ on, reason });

    expect(retired("2026-11-03", `  ${"a".repeat(300)} `)).toEqual({
      success: true,
      data: { on: "2026-11-03", reason: "a".repeat(300) },
    });
    expect(retired("2026-11-03", "   ").success).toBe(false);
    expect(retired("2026-11-03", "a".repeat(301)).success).toBe(false);
    expect(retired("3 November 2026", "Leg snapped").success).toBe(false);
  });

  it("give a retired image's date and reason with its link, never who retired it", () => {
    const url = "https://files.example/throne.jpg";
    const retired = { on: "2026-11-03", reason: "Leg snapped at the 2026 get-out" };
    const links = (given: unknown) => ({ links: [{ name: "throne.jpg", url, retired: given }] });

    expect(ItemImageLinks.safeParse(links(retired)).success).toBe(true);
    expect(ItemImageLinks.safeParse(links({ ...retired, reason: "" })).success).toBe(false);
    expect(ItemImageLinks.safeParse(links({ ...retired, by: "pat" })).success).toBe(false);
  });
});
