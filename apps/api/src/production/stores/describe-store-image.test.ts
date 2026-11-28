import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ItemImageLinks } from "@app/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDeleteStoreImage } from "./delete-store-image.ts";
import { createDescribeStoreImage } from "./describe-store-image.ts";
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
  const describeImage = createDescribeStoreImage(images, descriptions);
  return {
    describeImage: (name: string, body: unknown, store = "wardrobe") =>
      describeImage({
        pathParameters: { storeId: store },
        queryStringParameters: { name },
        body: JSON.stringify(body),
      }),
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

describe("describing a store's image", () => {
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

  it.each([{}, { description: 3 }, { description: "Gold", name: "tiara.jpg" }])(
    "refuses the body %j, which isn't a description",
    async (body) => {
      expect((await aStore().describeImage("crown.jpg", body)).statusCode).toBe(400);
    },
  );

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
});
