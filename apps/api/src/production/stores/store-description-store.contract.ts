import { expect, it } from "vitest";
import type { StoreDescriptionStore } from "./store-description-store.ts";

/** The rules every store of image descriptions keeps, run against each implementation. */
export function behavesAsAStoreDescriptionStore(make: () => StoreDescriptionStore) {
  it("has no descriptions for a store nobody has described an image in", async () => {
    expect(await make().list("wardrobe")).toEqual(new Map());
  });

  it("keeps an image's description, by its name", async () => {
    const store = make();

    await store.describe("wardrobe", "crown.jpg", "Gold, fits a child's head");

    expect(await store.list("wardrobe")).toEqual(
      new Map([["crown.jpg", "Gold, fits a child's head"]]),
    );
  });

  it("replaces an image's description, keeping the others'", async () => {
    const store = make();
    await store.describe("wardrobe", "crown.jpg", "Gold");
    await store.describe("wardrobe", "cloak.jpg", "Red velvet");

    await store.describe("wardrobe", "crown.jpg", "Gold, fits a child's head");

    expect(await store.list("wardrobe")).toEqual(
      new Map([
        ["cloak.jpg", "Red velvet"],
        ["crown.jpg", "Gold, fits a child's head"],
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

    expect(await store.list("props")).toEqual(new Map([["crown.jpg", "Plastic, painted gold"]]));
  });
}
