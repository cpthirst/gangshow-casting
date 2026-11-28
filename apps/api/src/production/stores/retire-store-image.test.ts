import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { putStoreImages, storeImagesIn } from "./store-image.fixture.ts";

let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "store-retirements-"));
  await putStoreImages(folder, "wardrobe", "cloak.jpg", "crown.jpg", "measurements.pdf");
});
afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

const aStore = () => storeImagesIn(folder);
const SNAPPED = { on: "2026-11-03", reason: "Leg snapped at the 2026 get-out" };

describe("retiring a store's image", () => {
  it("keeps when and why, giving them with its link, which still opens", async () => {
    const store = aStore();

    const res = await store.retire("crown.jpg", { ...SNAPPED, reason: "  Dented  " });

    expect(res.statusCode).toBe(204);
    expect(await store.details()).toEqual({
      "cloak.jpg": {},
      "crown.jpg": { retired: { on: "2026-11-03", reason: "Dented" } },
    });
    expect(await store.linkTo("crown.jpg")).toBe(200);
  });

  it("keeps the image's description beside its retirement", async () => {
    const store = aStore();
    await store.describeImage("crown.jpg", { description: "Gold, fits a child's head" });

    await store.retire("crown.jpg", SNAPPED);

    expect((await store.details())["crown.jpg"]).toEqual({
      description: "Gold, fits a child's head",
      retired: SNAPPED,
    });
  });

  it.each([
    {},
    { on: "2026-11-03" },
    { on: "2026-11-03", reason: "   " },
    { on: "2026-11-03", reason: "a".repeat(301) },
    { on: "3 November 2026", reason: "Dented" },
    { ...SNAPPED, by: "stage-manager" },
  ])("refuses the body %j, which isn't a day and a reason", async (body) => {
    const store = aStore();

    expect((await store.retire("crown.jpg", body)).statusCode).toBe(400);
    expect((await store.details())["crown.jpg"]).toEqual({});
  });

  it("answers 400 for a name that could reach another folder", async () => {
    expect((await aStore().retire("../props/crown.png", SNAPPED)).statusCode).toBe(400);
  });

  it("answers 404 for an image deleted since the page loaded, keeping no retirement for it", async () => {
    const store = aStore();
    await store.remove("cloak.jpg");

    expect((await store.retire("cloak.jpg", SNAPPED)).statusCode).toBe(404);
    await putStoreImages(folder, "wardrobe", "cloak.jpg");
    expect((await store.details())["cloak.jpg"]).toEqual({});
  });

  it("answers 404 for a file in the store that isn't an image, or a department with no store", async () => {
    const store = aStore();

    expect((await store.retire("measurements.pdf", SNAPPED)).statusCode).toBe(404);
    expect((await store.retire("crown.jpg", SNAPPED, { store: "sfx" })).statusCode).toBe(404);
  });
});

describe("deleting a retired image", () => {
  it("takes its date and reason with it, so a new image of its name isn't retired", async () => {
    const store = aStore();
    await store.retire("crown.jpg", SNAPPED);

    expect((await store.remove("crown.jpg")).statusCode).toBe(204);
    await putStoreImages(folder, "wardrobe", "crown.jpg");

    expect((await store.details())["crown.jpg"]).toEqual({});
  });
});
