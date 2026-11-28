import { expect, it } from "vitest";
import type { StoreDescriptionStore } from "./store-description-store.ts";

const retired = { on: "2026-11-03", reason: "Leg snapped at the 2026 get-out" };

/** The rules every store of image details (descriptions and retirements) keeps, run against each implementation. */
export function behavesAsAStoreDescriptionStore(make: () => StoreDescriptionStore) {
  it("has no descriptions for a store nobody has described an image in", async () => {
    expect(await make().list("wardrobe")).toEqual(new Map());
  });

  it("keeps an image's description, by its name", async () => {
    const store = make();

    await store.describe("wardrobe", "crown.jpg", "Gold, fits a child's head");

    expect(await store.list("wardrobe")).toEqual(
      new Map([["crown.jpg", { description: "Gold, fits a child's head" }]]),
    );
  });

  it("replaces an image's description, keeping the others'", async () => {
    const store = make();
    await store.describe("wardrobe", "crown.jpg", "Gold");
    await store.describe("wardrobe", "cloak.jpg", "Red velvet");

    await store.describe("wardrobe", "crown.jpg", "Gold, fits a child's head");

    expect(await store.list("wardrobe")).toEqual(
      new Map([
        ["cloak.jpg", { description: "Red velvet" }],
        ["crown.jpg", { description: "Gold, fits a child's head" }],
      ]),
    );
  });

  it("removes an image's description, when cleared or when asked to", async () => {
    const store = make();
    await store.describe("wardrobe", "crown.jpg", "Gold");
    await store.describe("wardrobe", "cloak.jpg", "Red velvet");

    await store.describe("wardrobe", "crown.jpg", "");
    await store.remove("wardrobe", "cloak.jpg");

    expect(await store.list("wardrobe")).toEqual(new Map());
  });

  it("changes nothing when removing a description there isn't", async () => {
    const store = make();

    await store.remove("wardrobe", "crown.jpg");

    expect(await store.list("wardrobe")).toEqual(new Map());
  });

  it("keeps each store's descriptions apart", async () => {
    const store = make();
    await store.describe("props", "crown.jpg", "Plastic, painted gold");

    await store.describe("wardrobe", "crown.jpg", "Gold, fits a child's head");

    expect(await store.list("props")).toEqual(
      new Map([["crown.jpg", { description: "Plastic, painted gold" }]]),
    );
  });

  it("keeps an image's retirement beside its description, each kept when the other changes", async () => {
    const store = make();
    await store.describe("props", "throne.jpg", "Painted wood, heavy");

    await store.retire("props", "throne.jpg", retired);
    await store.describe("props", "throne.jpg", "Painted wood, very heavy");

    expect(await store.list("props")).toEqual(
      new Map([["throne.jpg", { description: "Painted wood, very heavy", retired }]]),
    );
  });

  it("keeps the retirement of an image with no description, when one is cleared", async () => {
    const store = make();
    await store.retire("props", "throne.jpg", retired);

    await store.describe("props", "throne.jpg", "");

    expect(await store.list("props")).toEqual(new Map([["throne.jpg", { retired }]]));
  });

  it("restores an image, keeping its description, and has nothing for one with none", async () => {
    const store = make();
    await store.describe("props", "throne.jpg", "Painted wood, heavy");
    await store.retire("props", "throne.jpg", retired);
    await store.retire("props", "barrel.jpg", retired);

    await store.retire("props", "throne.jpg", undefined);
    await store.retire("props", "barrel.jpg", undefined);
    await store.retire("props", "crown.jpg", undefined);

    expect(await store.list("props")).toEqual(
      new Map([["throne.jpg", { description: "Painted wood, heavy" }]]),
    );
  });

  it("removes an image's retirement with its description", async () => {
    const store = make();
    await store.describe("props", "throne.jpg", "Painted wood, heavy");
    await store.retire("props", "throne.jpg", retired);

    await store.remove("props", "throne.jpg");

    expect(await store.list("props")).toEqual(new Map());
  });

  it("moves an image's details to its new name, as when it's renamed", async () => {
    const store = make();
    await store.describe("props", "IMG_4021.jpg", "Painted wood, heavy");
    await store.retire("props", "IMG_4021.jpg", retired);

    await store.move("props", "IMG_4021.jpg", "throne.jpg");

    expect(await store.list("props")).toEqual(
      new Map([["throne.jpg", { description: "Painted wood, heavy", retired }]]),
    );
  });

  it("leaves the new name with no details when the image moved has none", async () => {
    const store = make();
    // Left behind under the new name, as by a rename outside the app (ADR 0043).
    await store.describe("props", "tiara.jpg", "Silver");

    await store.move("props", "crown.jpg", "tiara.jpg");

    expect(await store.list("props")).toEqual(new Map());
  });
}
