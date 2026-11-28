import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ItemImageLinks } from "@app/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDeleteStoreImage } from "./delete-store-image.ts";
import { createEditStoreImage } from "./edit-store-image.ts";
import { createGetStoreImageLink } from "./get-store-image-link.ts";
import { createGetStoreImageLinks } from "./get-store-image-links.ts";
import { inMemoryStoreDescriptionStore } from "./store-description-store.ts";
import { putStoreImages } from "./store-image.fixture.ts";
import { folderStoreImageStore } from "./store-image-store.ts";

let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "store-descriptions-"));
  await putStoreImages(folder, "wardrobe", "cloak.jpg", "crown.jpg", "measurements.pdf");
});
afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

function aStore() {
  const images = folderStoreImageStore(folder);
  const descriptions = inMemoryStoreDescriptionStore();
  const editImage = createEditStoreImage(images, descriptions);
  const edit = (name: string, body: unknown, store = "wardrobe") =>
    editImage({
      pathParameters: { storeId: store },
      queryStringParameters: { name },
      body: JSON.stringify(body),
    });
  return {
    edit,
    /** Saves the dialog with the image's name as it is. */
    describeImage: (name: string, body: { description: unknown }, store = "wardrobe") =>
      edit(name, { name, ...body }, store),
    rename: (name: string, to: string, description = "") => edit(name, { name: to, description }),
    linkTo: async (name: string) =>
      (
        await createGetStoreImageLink(images)({
          pathParameters: { storeId: "wardrobe" },
          queryStringParameters: { name },
        })
      ).statusCode,
    remove: (name: string) =>
      createDeleteStoreImage(
        images,
        descriptions,
      )({ pathParameters: { storeId: "wardrobe" }, queryStringParameters: { name } }),
    async described() {
      const res = await createGetStoreImageLinks(
        images,
        descriptions,
      )({ pathParameters: { storeId: "wardrobe" } });
      const { links } = ItemImageLinks.parse(JSON.parse(res.body ?? ""));
      return Object.fromEntries(links.map(({ name, description }) => [name, description]));
    },
  };
}

describe("editing a store's image", () => {
  it("keeps the description, trimmed, giving it with the image's link", async () => {
    const store = aStore();

    const res = await store.describeImage("cloak.jpg", {
      description: "  Red velvet, long, a few moth holes ",
    });

    expect(res.statusCode).toBe(204);
    expect(await store.described()).toEqual({
      "cloak.jpg": "Red velvet, long, a few moth holes",
      "crown.jpg": undefined,
    });
  });

  it("removes the description when it's cleared", async () => {
    const store = aStore();
    await store.describeImage("crown.jpg", { description: "Gold, fits a child's head" });

    expect((await store.describeImage("crown.jpg", { description: "" })).statusCode).toBe(204);
    expect((await store.described())["crown.jpg"]).toBeUndefined();
  });

  it("refuses a description over 300 characters, keeping the one it had", async () => {
    const store = aStore();
    await store.describeImage("crown.jpg", { description: "Gold, fits a child's head" });

    const res = await store.describeImage("crown.jpg", { description: "a".repeat(301) });

    expect(res.statusCode).toBe(400);
    expect((await store.described())["crown.jpg"]).toBe("Gold, fits a child's head");
  });

  it.each([
    {},
    { name: "crown.jpg" },
    { name: "crown.jpg", description: 3 },
    { description: "Gold" },
    { name: "crown.jpg", description: "Gold", retired: true },
  ])("refuses the body %j, which isn't a name and description", async (body) => {
    expect((await aStore().edit("crown.jpg", body)).statusCode).toBe(400);
  });

  it("answers 400 for a name that could reach another folder", async () => {
    const res = await aStore().describeImage("../props/crown.png", { description: "Gold" });

    expect(res.statusCode).toBe(400);
  });

  it("answers 404 for an image removed since the page loaded, describing nothing", async () => {
    const store = aStore();
    await store.remove("cloak.jpg");

    const res = await store.describeImage("cloak.jpg", { description: "Red velvet" });

    expect(res.statusCode).toBe(404);
    expect(await store.described()).toEqual({ "crown.jpg": undefined });
  });

  it("answers 404 for a file in the store that isn't an image, or a department with no store", async () => {
    const store = aStore();

    expect(
      (await store.describeImage("measurements.pdf", { description: "Sizes" })).statusCode,
    ).toBe(404);
    expect(
      (await store.describeImage("crown.jpg", { description: "Gold" }, "sfx")).statusCode,
    ).toBe(404);
  });

  it("removes an image's description with it, so a new image of its name has none", async () => {
    const store = aStore();
    await store.describeImage("crown.jpg", { description: "Gold, fits a child's head" });

    await store.remove("crown.jpg");
    await putStoreImages(folder, "wardrobe", "crown.jpg");

    expect((await store.described())["crown.jpg"]).toBeUndefined();
  });

  it("renames the image, which opens under its new name and no longer its old", async () => {
    const store = aStore();

    expect((await store.rename("crown.jpg", "gold-crown.jpg")).statusCode).toBe(204);

    expect(Object.keys(await store.described())).toEqual(["cloak.jpg", "gold-crown.jpg"]);
    expect(await store.linkTo("gold-crown.jpg")).toBe(200);
    expect(await store.linkTo("crown.jpg")).toBe(404);
  });

  it("keeps the description, as saved with the new name, under it", async () => {
    const store = aStore();
    await store.describeImage("crown.jpg", { description: "Gold, fits a child's head" });

    await store.rename("crown.jpg", "gold-crown.jpg", "Gold, fits a child's head");
    await putStoreImages(folder, "wardrobe", "crown.jpg");

    expect(await store.described()).toEqual({
      "cloak.jpg": undefined,
      "crown.jpg": undefined,
      "gold-crown.jpg": "Gold, fits a child's head",
    });
  });

  it("answers 400 for a new name with another extension, changing nothing", async () => {
    const store = aStore();

    expect((await store.rename("crown.jpg", "crown.png")).statusCode).toBe(400);
    expect((await store.rename("crown.jpg", "crown")).statusCode).toBe(400);
    expect(Object.keys(await store.described())).toEqual(["cloak.jpg", "crown.jpg"]);
  });

  it("answers 400 for a new name that could reach another folder, changing nothing", async () => {
    const store = aStore();
    await store.describeImage("crown.jpg", { description: "Gold" });

    const res = await store.rename("crown.jpg", "../other/x.jpg", "Silver");

    expect(res.statusCode).toBe(400);
    expect(await store.described()).toEqual({ "cloak.jpg": undefined, "crown.jpg": "Gold" });
  });

  it("refuses a name another image has, saying so and changing neither", async () => {
    const store = aStore();
    await store.describeImage("crown.jpg", { description: "Gold" });
    await store.describeImage("cloak.jpg", { description: "Red velvet" });

    const res = await store.rename("crown.jpg", "cloak.jpg", "Silver");

    expect(res.statusCode).toBe(409);
    expect(JSON.parse(res.body ?? "")).toEqual({ message: "cloak.jpg is already in the store." });
    expect(await store.described()).toEqual({ "cloak.jpg": "Red velvet", "crown.jpg": "Gold" });
  });

  it("answers 404 for an image renamed or removed since the page loaded", async () => {
    const store = aStore();
    await store.rename("crown.jpg", "gold-crown.jpg");

    const res = await store.rename("crown.jpg", "tiara.jpg", "Gold");

    expect(res.statusCode).toBe(404);
    expect(Object.keys(await store.described())).toEqual(["cloak.jpg", "gold-crown.jpg"]);
  });
});
