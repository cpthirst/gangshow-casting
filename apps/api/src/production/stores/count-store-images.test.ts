import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { StoreImageCounts } from "@app/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createCountStoreImages } from "./count-store-images.ts";
import { putStoreImages } from "./store-image.fixture.ts";
import { folderStoreImageStore } from "./store-image-store.ts";

let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "store-image-counts-"));
});
afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

describe("the stores' image counts", () => {
  it("answers with how many images each store holds, counting none of its other files", async () => {
    await putStoreImages(folder, "scenery", "throne.jpg", "castle-backdrop.png", "build-list.pdf");
    await putStoreImages(folder, "props", "crown.png");

    const res = await createCountStoreImages(folderStoreImageStore(folder))({});

    expect(res.statusCode).toBe(200);
    expect(StoreImageCounts.parse(JSON.parse(res.body ?? "")).counts).toEqual({
      scenery: 2,
      props: 1,
      wardrobe: 0,
    });
  });
});
