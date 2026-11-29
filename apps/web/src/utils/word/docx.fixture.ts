import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { strFromU8, unzipSync } from "fflate";

/** One run of text in a paragraph, with the formatting a test cares about. */
export interface Run {
  text: string;
  bold: boolean;
  italic: boolean;
  /** "B8301A", as Word stores it; undefined for the default colour. */
  color: string | undefined;
}

export type Block =
  | {
      kind: "paragraph";
      style: string | undefined;
      text: string;
      runs: Run[];
      pageBreakBefore: boolean;
    }
  | { kind: "table"; rows: { header: boolean; cells: string[] }[] };

const textOf = (xml: string) =>
  [...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)]
    .map((match) => unescapeXml(match[1] ?? ""))
    .join("");

const runsOf = (xml: string): Run[] =>
  [...xml.matchAll(/<w:r>(.*?)<\/w:r>/gs)].map(([, run = ""]) => ({
    text: textOf(run),
    bold: /<w:b\/>|<w:b w:val="true"\/>/.test(run),
    italic: /<w:i\/>|<w:i w:val="true"\/>/.test(run),
    color: /<w:color w:val="([0-9A-Fa-f]{6})"\/>/.exec(run)?.[1]?.toUpperCase(),
  }));

/** Each table row's XML in a part of the document, top to bottom, across every table. */
const rowsOf = (xml: string) =>
  [...xml.matchAll(/<w:tr(?:\s[^>]*)?>(.*?)<\/w:tr>/gs)].map(([, row = ""]) => row);

/** Each cell's XML in a table row. */
const cellsOf = (row: string) =>
  [...row.matchAll(/<w:tc>(.*?)<\/w:tc>/gs)].map(([, cell = ""]) => cell);

/** The body of a .docx, top to bottom, as paragraphs and tables: enough to check what a
 *  document says, and how, without opening Word. Empty paragraphs are left out. */
export function readDocx(file: Uint8Array): Block[] {
  const xml = documentXml(file);
  const blocks: Block[] = [];
  for (const [element] of xml.matchAll(/<w:tbl>.*?<\/w:tbl>|<w:p(?:\s[^>]*)?>.*?<\/w:p>/gs)) {
    if (element.startsWith("<w:tbl>")) {
      const rows = rowsOf(element).map((row) => ({
        header: row.includes("<w:tblHeader"),
        cells: cellsOf(row).map(textOf),
      }));
      blocks.push({ kind: "table", rows });
      continue;
    }
    const text = textOf(element);
    const pageBreakBefore =
      element.includes("<w:pageBreakBefore") || element.includes('w:type="page"');
    if (text === "" && !pageBreakBefore) continue;
    blocks.push({
      kind: "paragraph",
      style: /<w:pStyle w:val="([^"]+)"\/>/.exec(element)?.[1],
      text,
      runs: runsOf(element),
      pageBreakBefore,
    });
  }
  return blocks;
}

/** The document's raw XML, to check what is not in it. */
export const documentXml = (file: Uint8Array) =>
  strFromU8(unzipSync(file)["word/document.xml"] ?? new Uint8Array());

/** The text of every paragraph, with its style: the document's outline at a glance. */
export const outline = (blocks: Block[]) =>
  blocks.flatMap((block) =>
    block.kind === "paragraph" ? [`${block.style ?? "-"}: ${block.text}`] : [],
  );

const unescapeXml = (text: string) =>
  text
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");

/** Each table row's set height in twentieths of a point (undefined where Word sizes it to
 *  fit), across every table in the document, top to bottom. */
export const rowHeights = (file: Uint8Array) =>
  rowsOf(documentXml(file)).map((row) => {
    const height = /<w:trHeight [^>]*w:val="(\d+)"/.exec(row)?.[1];
    return height === undefined ? undefined : Number(height);
  });

/** Each table cell's shading, as its pattern, pattern colour and fill ("thinDiagCross
 *  BFBFBF on FFFFFF"), or "" where it has none: a row each, across every table in the
 *  document, top to bottom, as readDocx lists them. */
export const cellShadings = (file: Uint8Array) =>
  rowsOf(documentXml(file)).map((row) =>
    cellsOf(row).map((cell) => {
      const shading = /<w:shd [^>]*\/>/.exec(cell)?.[0];
      if (shading === undefined) return "";
      const attribute = (name: string) => new RegExp(`w:${name}="([^"]+)"`).exec(shading)?.[1];
      return `${attribute("val")} ${attribute("color")} on ${attribute("fill")}`;
    }),
  );

/** The page's size, the height left for content once the top and bottom margins are
 *  taken off, and the header's distance from the top, in twentieths of a point, as the document's last section sets them. */
export function pageOf(file: Uint8Array) {
  const xml = documentXml(file);
  const number = (pattern: RegExp) => Number(pattern.exec(xml)?.[1] ?? Number.NaN);
  const width = number(/<w:pgSz [^>]*w:w="(\d+)"/);
  const height = number(/<w:pgSz [^>]*w:h="(\d+)"/);
  const top = number(/<w:pgMar [^>]*w:top="(\d+)"/);
  const bottom = number(/<w:pgMar [^>]*w:bottom="(\d+)"/);
  // How far the header sits from the top of the page.
  const header = number(/<w:pgMar [^>]*w:header="(\d+)"/);
  return { width, height, bodyHeight: height - top - bottom, header };
}

/** A paragraph style's font, size (in half-points) and spacing before and after (in
 *  twentieths of a point), as the document's styles define it; "defaults" reads the
 *  document's defaults, which every style starts from. */
export function styleOf(file: Uint8Array, styleId: string) {
  const xml = strFromU8(unzipSync(file)["word/styles.xml"] ?? new Uint8Array());
  const style =
    styleId === "defaults"
      ? /<w:docDefaults>(.*?)<\/w:docDefaults>/s.exec(xml)?.[1]
      : new RegExp(`<w:style [^>]*w:styleId="${styleId}"[^>]*>(.*?)</w:style>`, "s").exec(xml)?.[1];
  const number = (pattern: RegExp) => {
    const value = pattern.exec(style ?? "")?.[1];
    return value === undefined ? undefined : Number(value);
  };
  return {
    font: /<w:rFonts [^>]*w:ascii="([^"]+)"/.exec(style ?? "")?.[1],
    size: number(/<w:sz w:val="(\d+)"/),
    before: number(/<w:spacing [^>]*w:before="(\d+)"/),
    after: number(/<w:spacing [^>]*w:after="(\d+)"/),
  };
}

/** Each table's column widths, as shares of the table that add up to 100, rounded to the
 *  nearest whole number: how the columns are laid out across the page. */
export const columnShares = (file: Uint8Array) =>
  [...documentXml(file).matchAll(/<w:tblGrid>(.*?)<\/w:tblGrid>/gs)].map(([, grid = ""]) => {
    const widths = [...grid.matchAll(/<w:gridCol w:w="(\d+)"/g)].map(([, width]) => Number(width));
    const total = widths.reduce((sum, width) => sum + width, 0);
    return widths.map((width) => Math.round((width / total) * 100));
  });

const relsOf = (files: Record<string, Uint8Array>, part: string) => {
  const xml = strFromU8(files[part] ?? new Uint8Array());
  return new Map(
    [...xml.matchAll(/<Relationship [^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g)].map(
      ([, id = "", target = ""]) => [id, target],
    ),
  );
};

/** The headers or footers every page uses, as Word applies them to the document's sections:
 *  each one's text, the fields in it ("PAGE"), its paragraph alignments, and the bytes and
 *  width of each picture in it. */
function defaultParts(file: Uint8Array, part: "header" | "footer") {
  const files = unzipSync(file);
  const documentRels = relsOf(files, "word/_rels/document.xml.rels");
  return [...documentXml(file).matchAll(new RegExp(`<w:${part}Reference [^>]*/>`, "g"))]
    .filter(([reference]) => reference.includes('w:type="default"'))
    .map(([reference]) => {
      const target = documentRels.get(/r:id="([^"]+)"/.exec(reference)?.[1] ?? "") ?? "";
      const xml = strFromU8(files[`word/${target}`] ?? new Uint8Array());
      const pictures = relsOf(files, `word/_rels/${target}.rels`);
      return {
        text: textOf(xml),
        fields: [...xml.matchAll(/<w:instrText[^>]*>([^<]*)<\/w:instrText>/g)].map(
          ([, field = ""]) => field.trim(),
        ),
        alignments: [...xml.matchAll(/<w:jc w:val="([^"]+)"\/>/g)].map(([, value]) => value),
        pictures: [...xml.matchAll(/<a:blip r:embed="([^"]+)"/g)].map(
          ([, id = ""]) => files[`word/${pictures.get(id) ?? ""}`],
        ),
        // In centimetres, to one place: Word stores them in EMUs, 360,000 to the centimetre.
        pictureWidths: [...xml.matchAll(/<wp:extent cx="(\d+)"/g)].map(
          ([, emus]) => Math.round(Number(emus) / 36_000) / 10,
        ),
      };
    });
}

/** The headers every page uses. */
export const defaultHeaders = (file: Uint8Array) => defaultParts(file, "header");

/** The footers every page uses. */
export const defaultFooters = (file: Uint8Array) => defaultParts(file, "footer");

/** Each table cell's content, a row each, across every table in the document, top to bottom:
 *  the runs of each paragraph with text, and each picture's bytes and size in twentieths of a
 *  point, as the page's widths and heights are. */
export function cellContents(file: Uint8Array) {
  const files = unzipSync(file);
  const rels = relsOf(files, "word/_rels/document.xml.rels");
  // Word stores a picture's size in EMUs, 635 to the twentieth of a point.
  const twips = (emus = "") => Number(emus) / 635;
  return rowsOf(documentXml(file)).map((row) =>
    cellsOf(row).map((cell) => ({
      paragraphs: [...cell.matchAll(/<w:p(?:\s[^>]*)?>.*?<\/w:p>/gs)]
        .map(([paragraph]) => runsOf(paragraph).filter((run) => run.text !== ""))
        .filter((runs) => runs.length > 0),
      pictures: [
        ...cell.matchAll(/<wp:extent cx="(\d+)" cy="(\d+)".*?<a:blip r:embed="([^"]+)"/gs),
      ].map(([, cx, cy, id = ""]) => ({
        bytes: files[`word/${rels.get(id) ?? ""}`],
        width: twips(cx),
        height: twips(cy),
      })),
    })),
  );
}

/** The Chester Gang Show logo every document's header carries, as the file in assets. */
export const logoBytes = () => new Uint8Array(readFileSync(resolve("src/assets/logo-small.jpg")));
