import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { behavesAsACostumeSheetHeadingStore } from "./costume-sheet-heading-store.contract.ts";
import {
  fileCostumeSheetHeadingStore,
  inMemoryCostumeSheetHeadingStore,
} from "./costume-sheet-heading-store.ts";

describe("in-memory costume sheet heading store", () => {
  behavesAsACostumeSheetHeadingStore(() => inMemoryCostumeSheetHeadingStore());
});

describe("file costume sheet heading store", () => {
  let dataDir: string;
  beforeEach(async () => {
    dataDir = await mkdtemp(join(tmpdir(), "costume-sheet-heading-"));
  });
  afterEach(async () => {
    await rm(dataDir, { recursive: true, force: true });
  });

  behavesAsACostumeSheetHeadingStore(() => fileCostumeSheetHeadingStore(dataDir));

  it("keeps the heading in an owner-only file in the production's folder", async () => {
    await fileCostumeSheetHeadingStore(dataDir).save("2027", 0, {
      instructions: "Black pumps",
      contactEmail: "",
    });

    const path = join(dataDir, "2027", "costume-sheet-heading.json");
    expect(JSON.parse(await readFile(path, "utf8")).instructions).toBe("Black pumps");
    expect((await stat(path)).mode & 0o777).toBe(0o600);
  });

  it("refuses a production id that isn't a safe folder name", async () => {
    await expect(fileCostumeSheetHeadingStore(dataDir).get("../etc")).rejects.toThrow();
  });
});
