import { enableAutoUnmount, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openAppAt } from "@/app.fixture.ts";
import {
  bytesOf,
  catchDownloads,
  exportUses,
  generateFrom,
  type SavedFile,
} from "@/services/export-file.fixture.ts";
import { openProduction } from "@/services/production.ts";
import { signInAs } from "@/services/sign-in.fixture.ts";
import { useLocalSignIn } from "@/services/sign-in.ts";
import { STORED_PICTURE, serveStores } from "@/services/stores-api.fixture.ts";
import { cellContents } from "@/utils/word/docx.fixture.ts";

// A store's Export to Word button (stores FR20, FR24): the catalogue's layout has tests of its
// own, in store-catalogue-document.test.ts. Made-up images only.

enableAutoUnmount(afterEach);

const props = ["wheel.gif", "barrel.jpg", "crown.jpg"];
let saved: SavedFile[];

beforeEach(() => {
  useLocalSignIn();
  openProduction(undefined);
  saved = catchDownloads();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  useLocalSignIn();
  document.body.innerHTML = "";
});

const exportButton = (wrapper: VueWrapper) =>
  wrapper.findAll("main button").find((button) => button.text() === "Export to Word");
const exportCatalogue = (wrapper: VueWrapper) => generateFrom(wrapper, "Export to Word");

describe("A store's Word catalogue", () => {
  it("can be exported by someone with only Casting", async () => {
    await signInAs(["casting"], "pat");
    serveStores({ held: { scenery: [], props, wardrobe: [] } });
    const { wrapper } = await openAppAt("/stores/props");

    expect(exportButton(wrapper)?.classes()).toContain("word-export-button");
  });

  it("downloads as a Word document named for the store, every image in name order", async () => {
    serveStores({
      held: { scenery: [], props, wardrobe: [] },
      described: { "props/crown.jpg": "Gold, child's size" },
    });
    const { wrapper } = await openAppAt("/stores/props");

    await exportCatalogue(wrapper);

    expect(saved.map(({ name }) => name)).toEqual(["Props stores.docx"]);
    const cells = cellContents(await bytesOf(saved[0]?.file)).flat();
    expect(cells.map((cell) => cell.paragraphs.map((runs) => runs[0]?.text))).toEqual([
      ["barrel.jpg"],
      ["crown.jpg", "Gold, child's size"],
      ["wheel.gif"],
      [],
    ]);
    expect(cells[0]?.pictures.map(({ bytes }) => bytes)).toEqual([STORED_PICTURE]);
    expect(wrapper.get("[data-test=announcement]").text()).toBe("Catalogue exported.");
  });

  it("is recorded for the Usage page once it's made, and not when it fails", async () => {
    serveStores({ held: { scenery: [], props, wardrobe: [] }, gone: "crown.jpg" });
    const { wrapper } = await openAppAt("/stores/props");
    await exportCatalogue(wrapper);
    expect(exportUses()).toEqual([]);

    serveStores({ held: { scenery: [], props, wardrobe: [] } });
    await exportCatalogue(wrapper);

    expect(exportUses()).toEqual([{ event: "export", export: "word-store-catalogue" }]);
  });

  it("isn't offered for a store with no images", async () => {
    serveStores({ held: { scenery: [], props, wardrobe: [] } });
    const { wrapper } = await openAppAt("/stores/wardrobe");

    expect(wrapper.find("[data-test=no-images]").exists()).toBe(true);
    expect(exportButton(wrapper)).toBeUndefined();
  });

  it("says so when an image couldn't be fetched, and saves nothing", async () => {
    serveStores({ held: { scenery: [], props, wardrobe: [] }, gone: "crown.jpg" });
    const { wrapper } = await openAppAt("/stores/props");

    await exportCatalogue(wrapper);

    expect(saved).toEqual([]);
    expect(wrapper.get("[data-test=catalogue-error]").text()).toBe(
      "Couldn't export the catalogue. Try again.",
    );
  });
});
