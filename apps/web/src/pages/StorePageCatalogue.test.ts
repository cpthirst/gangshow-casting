import { enableAutoUnmount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openAppAt } from "@/app.fixture.ts";
import {
  bytesOf,
  catchDownloads,
  exportUses,
  generateFrom,
  type SavedFile,
} from "@/services/export-file.fixture.ts";
import { standInCanvas } from "@/services/image-shrink.fixture.ts";
import { openProduction } from "@/services/production.ts";
import { signInAs } from "@/services/sign-in.fixture.ts";
import { useLocalSignIn } from "@/services/sign-in.ts";
import { asked, linkTo, STORAGE, serveStores } from "@/services/stores-api.fixture.ts";
import { jpgOf } from "@/utils/image.fixture.ts";
import { cellContents } from "@/utils/word/docx.fixture.ts";

// A store's Export to Word button (stores FR20, FR23, FR24): the catalogue's layout has tests
// of its own, in store-catalogue-document.test.ts, and the export's flow in
// useExports.test.ts. Made-up images only.

enableAutoUnmount(afterEach);

const props = ["wheel.gif", "barrel.jpg", "crown.jpg"];
const scenery = ["castle-backdrop.jpg", "throne.jpg", "well.png"];
let saved: SavedFile[];
let canvas: ReturnType<typeof standInCanvas>;

beforeEach(() => {
  useLocalSignIn();
  openProduction(undefined);
  saved = catchDownloads();
  canvas = standInCanvas();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  useLocalSignIn();
  document.body.innerHTML = "";
});

const exportButton = (wrapper: VueWrapper) =>
  wrapper.find<HTMLButtonElement>("main .word-export-button");
const exportCatalogue = (wrapper: VueWrapper) => generateFrom(wrapper, "Export to Word");
const catalogueCells = async () => cellContents(await bytesOf(saved[0]?.file)).flat();
const namesIn = (cells: Awaited<ReturnType<typeof catalogueCells>>) =>
  cells.map((cell) => cell.paragraphs.map((runs) => runs[0]?.text));

describe("A store's Word catalogue", () => {
  it("can be exported by someone with only Casting", async () => {
    await signInAs(["casting"], "pat");
    serveStores({ held: { scenery: [], props, wardrobe: [] } });
    const { wrapper } = await openAppAt("/stores/props");

    expect(exportButton(wrapper).text()).toBe("Export to Word");
  });

  it("downloads as a Word document named for the store, every image in name order", async () => {
    serveStores({
      held: { scenery: [], props, wardrobe: [] },
      described: { "props/crown.jpg": "Gold, child's size" },
    });
    const { wrapper } = await openAppAt("/stores/props");

    await exportCatalogue(wrapper);

    expect(saved.map(({ name }) => name)).toEqual(["Props stores.docx"]);
    expect(namesIn(await catalogueCells())).toEqual([
      ["barrel.jpg"],
      ["crown.jpg", "Gold, child's size"],
      ["wheel.gif"],
      [],
    ]);
    expect(exportUses()).toEqual([{ event: "export", export: "word-store-catalogue" }]);
  });

  it("holds each image shrunk to print size, leaving the stored image as it was", async () => {
    const fetch = serveStores({
      held: { scenery, props: [], wardrobe: [] },
      pictures: { "castle-backdrop.jpg": jpgOf(4000, 3000) },
    });
    const { wrapper } = await openAppAt("/stores/scenery");

    await exportCatalogue(wrapper);

    const [castle] = await catalogueCells();
    expect(castle?.pictures.map(({ bytes }) => bytes)).toEqual([jpgOf(450, 338)]);
    // Storage is only read: nothing is sent back to it, nor to the API.
    const sent = fetch.mock.calls.filter(([, init]) => (init?.method ?? "GET") !== "GET");
    expect(sent.filter(([url]) => url !== "/api/usage")).toEqual([]);
  });

  it("takes the images one at a time, each fetched only once the one before is shrunk", async () => {
    const fetch = serveStores({ held: { scenery, props: [], wardrobe: [] } });
    const { wrapper } = await openAppAt("/stores/scenery");

    await exportCatalogue(wrapper);

    const fetchedAt = (name: string) =>
      fetch.mock.invocationCallOrder[fetch.mock.calls.findIndex(([url]) => url === linkTo(name))];
    const decodedAt = canvas.decode.mock.invocationCallOrder;
    expect(decodedAt).toHaveLength(3);
    expect(fetchedAt("throne.jpg")).toBeGreaterThan(decodedAt[0] ?? Infinity);
    expect(fetchedAt("well.png")).toBeGreaterThan(decodedAt[1] ?? Infinity);
  });

  it("asks for fresh links before the first ones run out, on a store slow to export", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 10, 29, 10, 0) });
    const fetch = serveStores({ held: { scenery, props: [], wardrobe: [] } });
    const { wrapper } = await openAppAt("/stores/scenery");
    // Each image takes three minutes; a link lasts five.
    const decode = canvas.decode.getMockImplementation();
    canvas.decode.mockImplementation(async (file) => {
      vi.setSystemTime(Date.now() + 3 * 60_000);
      return decode ? decode(file) : Promise.reject(new Error("no stand-in"));
    });
    const linksAsked = () => asked(fetch, (url) => url === "/api/stores/scenery/image-links");
    const before = linksAsked().length;

    await exportCatalogue(wrapper);

    expect(linksAsked().length - before).toBe(2);
    expect((await catalogueCells()).map((cell) => cell.pictures.length)).toEqual([1, 1, 1, 0]);
    vi.useRealTimers();
  });

  it("shows that it's working, and can't be chosen again, until it's done", async () => {
    serveStores({ held: { scenery, props: [], wardrobe: [] } });
    const { wrapper } = await openAppAt("/stores/scenery");

    await exportButton(wrapper).trigger("click");

    expect(exportButton(wrapper).text()).toBe("Exporting…");
    expect(exportButton(wrapper).attributes("disabled")).toBeDefined();
    await vi.waitFor(() => expect(saved).toHaveLength(1));
    await flushPromises();
    expect(exportButton(wrapper).text()).toBe("Export to Word");
    expect(asked(vi.mocked(fetch), (url) => url.startsWith(STORAGE))).toHaveLength(3);
  });

  it("leaves an image that can't be fetched its name and description beside a blank space, and says how many were missed", async () => {
    serveStores({
      held: { scenery, props: [], wardrobe: [] },
      described: { "scenery/well.png": "Wishing well, wooden" },
      gone: "well.png",
    });
    const { wrapper } = await openAppAt("/stores/scenery");

    await exportCatalogue(wrapper);

    const cells = await catalogueCells();
    expect(namesIn(cells).slice(0, 3)).toEqual([
      ["castle-backdrop.jpg"],
      ["throne.jpg"],
      ["well.png", "Wishing well, wooden"],
    ]);
    expect(cells.map((cell) => cell.pictures.length)).toEqual([1, 1, 0, 0]);
    expect(wrapper.get("[data-test=catalogue-missed]").text()).toBe(
      "1 image couldn't be added to the catalogue.",
    );
  });

  it("counts an image that won't decode as missed", async () => {
    serveStores({
      held: { scenery, props: [], wardrobe: [] },
      pictures: { "throne.jpg": new Uint8Array([1, 2, 3]) },
    });
    const { wrapper } = await openAppAt("/stores/scenery");

    await exportCatalogue(wrapper);

    expect((await catalogueCells()).map((cell) => cell.pictures.length)).toEqual([1, 0, 1, 0]);
    expect(wrapper.find("[data-test=catalogue-missed]").exists()).toBe(true);
  });

  it("downloads nothing, and says to try again, if the store can't be read when it starts", async () => {
    serveStores({ held: { scenery, props: [], wardrobe: [] } });
    const { wrapper } = await openAppAt("/stores/scenery");
    serveStores({ failing: "scenery" });

    await exportCatalogue(wrapper);

    expect(saved).toEqual([]);
    expect(exportUses()).toEqual([]);
    expect(wrapper.get("[data-test=catalogue-error]").text()).toBe(
      "Couldn't make the catalogue. Try again.",
    );
  });

  it("ends with the retired images, marked", async () => {
    serveStores({
      held: { scenery: [], props, wardrobe: [] },
      retired: { "props/barrel.jpg": { on: "2026-11-03", reason: "Hoops rusted through" } },
    });
    const { wrapper } = await openAppAt("/stores/props");

    await exportCatalogue(wrapper);

    expect(namesIn(await catalogueCells()).at(-2)).toEqual([
      "barrel.jpg",
      "Retired 3 November 2026",
      "Hoops rusted through",
    ]);
  });

  it("says nothing of a catalogue on another store switched to while it was made", async () => {
    serveStores({ held: { scenery, props, wardrobe: [] }, gone: "well.png" });
    const { wrapper, router } = await openAppAt("/stores/scenery");

    await exportButton(wrapper).trigger("click");
    await router.push("/stores/props");
    await vi.waitFor(() => expect(saved).toHaveLength(1));
    await flushPromises();

    expect(wrapper.get("main h1").text()).toBe("Props stores");
    expect(wrapper.find("[data-test=catalogue-missed]").exists()).toBe(false);
    expect(wrapper.get("[data-test=announcement]").text()).toBe("");
  });

  it("isn't offered for a store with no images", async () => {
    serveStores({ held: { scenery: [], props, wardrobe: [] } });
    const { wrapper } = await openAppAt("/stores/wardrobe");

    expect(wrapper.find("[data-test=no-images]").exists()).toBe(true);
    expect(exportButton(wrapper).exists()).toBe(false);
  });
});
