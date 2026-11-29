import { Packer } from "docx";
import { describe, expect, it } from "vitest";
import { gifOf, jpgOf, pngOf } from "@/utils/image.fixture.ts";
import { imageSize } from "@/utils/image-size.ts";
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
import { TEXT_WIDTH } from "./word-styles.ts";

// Made-up images, sized as a test needs them: rope tall and wheel wide.
const image = (name: string, data: Uint8Array, description?: string): CatalogueImage => {
  const size = imageSize(data);
  return { name, ...(description && { description }), ...(size && { picture: { ...size, data } }) };
};
const props: CatalogueImage[] = [
  image("barrel.jpg", jpgOf(800, 600)),
  image("crown.jpg", jpgOf(800, 600), "Gold, child's size"),
  image("lantern.png", pngOf(600, 600)),
  image("rope.jpg", jpgOf(500, 2000)),
  image("throne.jpg", jpgOf(600, 800), "Painted wood, heavy"),
  image("wheel.gif", gifOf(3000, 400)),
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

  it("fits each image within its quarter in its own shape", async () => {
    const file = await catalogueOf();
    const [height = 0] = rowHeights(file);

    for (const [name, width, tall] of [
      ["rope.jpg", 500, 2000],
      ["wheel.gif", 3000, 400],
    ] as const) {
      const [picture] = quarterOf(file, name)?.pictures ?? [];
      expect(picture?.width).toBeLessThanOrEqual(TEXT_WIDTH / 2);
      expect(picture?.height).toBeLessThanOrEqual(height);
      // To the nearest pixel, as Word sizes pictures.
      const shape = (picture?.width ?? 0) / (picture?.height ?? 1);
      expect(Math.abs(shape / (width / tall) - 1)).toBeLessThan(0.02);
    }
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
    const file = await catalogueOf([image("crown.jpg", jpgOf(800, 600), "<b>bold</b>")]);

    expect(quarterOf(file, "crown.jpg")?.paragraphs[1]).toEqual([
      expect.objectContaining({ text: "<b>bold</b>", bold: false }),
    ]);
    expect(documentXml(file)).not.toContain("<b>");
  });

  it("keeps a description's line breaks", async () => {
    const file = await catalogueOf([image("crown.jpg", jpgOf(800, 600), "Gold\nChild's size")]);

    expect(readDocx(file).find((block) => block.kind === "table")).toEqual({
      kind: "table",
      rows: [{ header: false, cells: ["crown.jpgGoldChild's size", ""] }],
    });
  });
});
