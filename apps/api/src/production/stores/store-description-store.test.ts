import { mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { behavesAsAStoreDescriptionStore } from "./store-description-store.contract.ts";
import {
  fileStoreDescriptionStore,
  inMemoryStoreDescriptionStore,
} from "./store-description-store.ts";

describe("in-memory store descriptions", () => {
  behavesAsAStoreDescriptionStore(() => inMemoryStoreDescriptionStore());
});

describe("file store descriptions", () => {
  let dataDir: string;
  beforeEach(async () => {
    dataDir = await mkdtemp(join(tmpdir(), "store-descriptions-"));
  });
  afterEach(async () => {
    await rm(dataDir, { recursive: true, force: true });
  });

  behavesAsAStoreDescriptionStore(() => fileStoreDescriptionStore(dataDir));

  it("keeps them in one owner-only file beside the productions' folders, in none of them", async () => {
    await fileStoreDescriptionStore(dataDir).describe("wardrobe", "crown.jpg", "Gold");

    expect(await readdir(dataDir)).toEqual(["store-descriptions.json"]);
    expect((await stat(join(dataDir, "store-descriptions.json"))).mode & 0o777).toBe(0o600);
  });

  it("reads descriptions saved by an earlier run", async () => {
    await fileStoreDescriptionStore(dataDir).describe("wardrobe", "crown.jpg", "Gold");

    expect(await fileStoreDescriptionStore(dataDir).list("wardrobe")).toEqual(
      new Map([["crown.jpg", { description: "Gold" }]]),
    );
  });
});
