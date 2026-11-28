import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { putStoreImages, storeImagesIn } from "./store-image.fixture.ts";

let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "store-restores-"));
  await putStoreImages(folder, "wardrobe", "cloak.jpg", "crown.jpg");
});
afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

const aStore = () => storeImagesIn(folder);

describe("restoring a store's image", () => {
  it("removes its retirement, keeping its description", async () => {
    const store = aStore();
    await store.describeImage("crown.jpg", { description: "Gold, fits a child's head" });
    await store.retire("crown.jpg", { on: "2026-11-03", reason: "Dented" });

    expect((await store.restore("crown.jpg")).statusCode).toBe(204);

    expect((await store.details())["crown.jpg"]).toEqual({
      description: "Gold, fits a child's head",
    });
  });

  it("changes nothing for an image that isn't retired", async () => {
    const store = aStore();

    expect((await store.restore("crown.jpg")).statusCode).toBe(204);
    expect((await store.details())["crown.jpg"]).toEqual({});
  });

  it("answers 404 for an image deleted since the page loaded, or a department with no store", async () => {
    const store = aStore();
    await store.remove("cloak.jpg");

    expect((await store.restore("cloak.jpg")).statusCode).toBe(404);
    expect((await store.restore("crown.jpg", { store: "sfx" })).statusCode).toBe(404);
  });

  it("answers 400 for a name that could reach another folder", async () => {
    expect((await aStore().restore("../props/crown.png")).statusCode).toBe(400);
  });
});
