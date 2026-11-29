import { Packer } from "docx";
import { describe, expect, it } from "vitest";
import { jpgOf } from "@/utils/image.fixture.ts";
import {
  cellContents,
  defaultFooters,
  defaultHeaders,
  documentXml,
  logoBytes,
  pageOf,
  readDocx,
  rowHeights,
} from "./docx.fixture.ts";
import { type CatalogueImage, storeCatalogueDocument } from "./store-catalogue-document.ts";
import { LINE_HEIGHT, TEXT_WIDTH } from "./word-styles.ts";

// Made-up images, as the export shrinks them to JPEGs: rope tall and wheel wide.
const image = (
  name: string,
  [width, height]: [number, number],
  description?: string,
): CatalogueImage => ({
  name,
  ...(description && { description }),
  picture: { data: jpgOf(width, height), width, height },
});
const props: CatalogueImage[] = [
  image("barrel.jpg", [450, 338]),
  image("crown.jpg", [450, 338], "Gold, child's size"),
  image("lantern.png", [450, 450]),
  image("rope.jpg", [163, 650], "Hemp, 20 metres, frayed at one end"),
  image("throne.jpg", [450, 600], "Painted wood, heavy"),
  image("wheel.gif", [450, 60]),
];

const MADE = new Date(2026, 10, 28, 10, 0);

const catalogueOf = async (images = props) =>
  new Uint8Array(
    await (await Packer.toBlob(storeCatalogueDocument("Props stores", images, MADE))).arrayBuffer(),
  );

/** Each table row's cells, by the name in bold at the top of each. */
const namesIn = (file: Uint8Array) =>
  cellContents(file).map((row) => row.map((cell) => cell.paragraphs[0]?.[0]?.text ?? ""));

const quarterOf = (file: Uint8Array, name: string) =>
  cellContents(file)
    .flat()
    .find((cell) => cell.paragraphs[0]?.[0]?.text === name);

describe("a store's catalogue", () => {
  it("sets four images to an A4 portrait page, two by two, in the order given", async () => {
    const file = await catalogueOf();

    const page = pageOf(file);
    expect(page).toMatchObject({ width: 11906, height: 16838 });
    expect(namesIn(file)).toEqual([
      ["barrel.jpg", "crown.jpg"],
      ["lantern.png", "rope.jpg"],
      ["throne.jpg", "wheel.gif"],
    ]);
    // Each row of two is a fixed height, two to a page and never three, and none splits.
    const heights = rowHeights(file);
    expect(heights).toHaveLength(3);
    for (const height of heights) {
      expect(height).toBeDefined();
      expect(2 * (height ?? 0)).toBeLessThan(page.bodyHeight);
      expect(3 * (height ?? 0)).toBeGreaterThan(page.bodyHeight);
    }
    expect(documentXml(file).match(/<w:cantSplit\/>/g)).toHaveLength(3);
  });

  it("leaves the last page's spare quarters empty", async () => {
    const file = await catalogueOf(props.slice(0, 5));

    expect(namesIn(file).at(-1)).toEqual(["throne.jpg", ""]);
  });

  it("shows each image with its name in bold and its description beneath", async () => {
    const file = await catalogueOf();

    const crown = quarterOf(file, "crown.jpg");
    expect(crown?.pictures.map(({ bytes }) => bytes)).toEqual([props[1]?.picture?.data]);
    expect(crown?.paragraphs).toEqual([
      [expect.objectContaining({ text: "crown.jpg", bold: true })],
      [expect.objectContaining({ text: "Gold, child's size", bold: false })],
    ]);
  });

  it("shows only the name beneath an image with no description", async () => {
    const file = await catalogueOf();

    const barrel = quarterOf(file, "barrel.jpg");
    expect(barrel?.pictures).toHaveLength(1);
    expect(barrel?.paragraphs).toEqual([
      [expect.objectContaining({ text: "barrel.jpg", bold: true })],
    ]);
  });

  it("fits each image within its quarter in its own shape, leaving room for its words", async () => {
    const file = await catalogueOf();
    const [height = 0] = rowHeights(file);
    // The quarter's own margins, as a cell pads its contents.
    const margins = 2 * 120;

    for (const { name, picture } of props.filter(({ name }) => /^(rope|wheel)/.test(name))) {
      const [shown] = quarterOf(file, name)?.pictures ?? [];
      const lines = quarterOf(file, name)?.paragraphs.length ?? 0;
      expect(shown?.width).toBeLessThanOrEqual(TEXT_WIDTH / 2 - margins);
      expect((shown?.height ?? 0) + lines * LINE_HEIGHT + margins).toBeLessThanOrEqual(height);
      // To the nearest pixel, as Word sizes pictures.
      const shape = (shown?.width ?? 0) / (shown?.height ?? 1);
      expect(Math.abs(shape / ((picture?.width ?? 0) / (picture?.height ?? 1)) - 1)).toBeLessThan(
        0.02,
      );
    }
  });

  it("leaves a blank space above the name of an image it couldn't have", async () => {
    const file = await catalogueOf([{ name: "well.png", description: "Wishing well" }]);

    expect(quarterOf(file, "well.png")).toEqual({
      pictures: [],
      paragraphs: [
        [expect.objectContaining({ text: "well.png", bold: true })],
        [expect.objectContaining({ text: "Wishing well" })],
      ],
    });
  });

  it("stays under 25 MB for 200 phone photos at print size", async () => {
    // Bigger than a print-size JPEG of a photo: at 450 by 650 and the export's quality, one
    // comes to about 60 to 100 KB. Random bytes, so the document's zip can't shrink them.
    const photo = (i: number): CatalogueImage => {
      const data = new Uint8Array(110_000);
      for (let at = 0; at < data.length; at += 65_536) {
        crypto.getRandomValues(data.subarray(at, at + 65_536));
      }
      return { name: `photo-${i}.jpg`, picture: { data, width: 450, height: 650 } };
    };

    // Ten, as the document grows by each photo alone: 200 would hog the gate's test workers.
    const file = await catalogueOf(Array.from({ length: 10 }, (_, i) => photo(i)));

    expect(file.byteLength / 10).toBeLessThan(25_000_000 / 200);
  });

  it("heads every page with the logo, the show and the store, and gives its number and the day it was made at its foot", async () => {
    const file = await catalogueOf();

    expect(defaultHeaders(file)).toEqual([
      expect.objectContaining({
        text: "Chester Gang Show: Props stores",
        pictures: [logoBytes()],
      }),
    ]);
    expect(defaultFooters(file)).toEqual([
      // Word fills in each page's number, from the PAGE field after "Page ".
      expect.objectContaining({ text: "Page  · Made 28 November 2026", fields: ["PAGE"] }),
    ]);
  });

  it("writes descriptions as plain text, never as markup", async () => {
    const file = await catalogueOf([image("crown.jpg", [450, 338], "<b>bold</b>")]);

    expect(quarterOf(file, "crown.jpg")?.paragraphs[1]).toEqual([
      expect.objectContaining({ text: "<b>bold</b>", bold: false }),
    ]);
    expect(documentXml(file)).not.toContain("<b>");
  });

  it("keeps a description's line breaks", async () => {
    const file = await catalogueOf([image("crown.jpg", [450, 338], "Gold\nChild's size")]);

    expect(quarterOf(file, "crown.jpg")?.paragraphs[1]?.map(({ text }) => text)).toEqual([
      "Gold",
      "Child's size",
    ]);
    expect(documentXml(file)).toMatch(/<w:t[^>]*>Gold<\/w:t><\/w:r><w:r>.*?<w:br\/>/s);
  });
});

describe("a store's catalogue with retired images", () => {
  const retired = (shown: CatalogueImage, on: string, reason: string): CatalogueImage => ({
    ...shown,
    retired: { on, reason },
  });
  const store = [
    image("barrel.jpg", [450, 338]),
    retired(image("crown.jpg", [450, 338]), "2026-10-01", "Lost on tour"),
    image("lantern.png", [450, 450]),
    image("rope.jpg", [163, 650]),
    retired(
      image("throne.jpg", [450, 600], "Painted wood, heavy"),
      "2026-11-03",
      "Leg snapped at the 2026 get-out",
    ),
  ];
  /** The document's tables, by the names in their quarters, and where a page is broken. */
  const layoutOf = (file: Uint8Array) =>
    readDocx(file).map((block) =>
      block.kind === "table" ? "table" : block.pageBreakBefore ? "new page" : block.text,
    );

  it("ends with them, in name order, on a page of their own", async () => {
    const file = await catalogueOf(store);

    expect(layoutOf(file)).toEqual(["table", "new page", "table"]);
    expect(namesIn(file)).toEqual([
      ["barrel.jpg", "lantern.png"],
      ["rope.jpg", ""],
      ["crown.jpg", "throne.jpg"],
    ]);
  });

  it("marks each retired, with the day and why, before its description", async () => {
    const file = await catalogueOf(store);

    const throne = quarterOf(file, "throne.jpg");
    expect(throne?.pictures).toHaveLength(1);
    expect(throne?.paragraphs.map((runs) => runs.map(({ text }) => text).join(""))).toEqual([
      "throne.jpg",
      "Retired 3 November 2026",
      "Leg snapped at the 2026 get-out",
      "Painted wood, heavy",
    ]);
  });

  it("has no page for them when nothing is retired", async () => {
    const file = await catalogueOf(store.filter((shown) => !shown.retired));

    expect(layoutOf(file)).toEqual(["table"]);
  });

  it("holds them all, each marked, when every image is retired", async () => {
    const file = await catalogueOf(store.filter((shown) => shown.retired));

    expect(layoutOf(file)).toEqual(["table"]);
    expect(quarterOf(file, "crown.jpg")?.paragraphs[1]?.[0]?.text).toBe("Retired 1 October 2026");
  });
});
