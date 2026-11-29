import {
  Document,
  Footer,
  HeightRule,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { dayOf } from "@/utils/dates.ts";
import type { ImageSize } from "@/utils/image-size.ts";
import {
  A4,
  CELL_SPACING,
  LINE_HEIGHT,
  logoHeader,
  MARGIN,
  SHOW_NAME,
  SMALL_LOGO,
  TEXT_WIDTH,
  wordStyles,
} from "./word-styles.ts";

// A store's catalogue (stores FR20 to FR22, FR24): every image, four to an A4 portrait page in
// a two-by-two grid, each fitted to its quarter in its own shape, with its name in bold and its
// description beneath. Each page is headed with the show and the store, and numbered and dated
// at its foot. Text goes in as plain runs, never as markup (ADR 0022).

/** An image to show, with its picture if it's one Word can hold. */
export interface CatalogueImage {
  name: string;
  description?: string;
  picture?: ImageSize & { data: Uint8Array };
}

// In twentieths of a point. Each row of two is half the page, less room for the paragraph Word
// keeps after a table, so two rows always fit a page and a third never does.
const QUARTER = {
  width: TEXT_WIDTH / 2,
  height: Math.floor((A4.height - MARGIN.top - MARGIN.bottom - 2 * LINE_HEIGHT) / 2),
};
const CELL_MARGIN = 120;
const PICTURE_SPACING = { after: 60 };
// A pessimistic count of an 11 pt line's characters across a quarter, so a description's
// lines are never more than its room for them.
const CHARACTERS_PER_LINE = 34;
// Word sizes pictures in pixels, 96 to the inch: 15 twentieths of a point each.
const TWIPS_PER_PIXEL = 15;

const linesOf = (description: string) =>
  description
    .split(/\r?\n/)
    .reduce((lines, line) => lines + Math.max(1, Math.ceil(line.length / CHARACTERS_PER_LINE)), 0);

/** The picture's size in pixels: as large as the room left beside its words allows, never
 *  larger than it is, and never stretched. */
function fitted({ width, height }: ImageSize, description: string | undefined) {
  const textLines = 1 + (description === undefined ? 0 : linesOf(description));
  const room = {
    width: Math.floor((QUARTER.width - 2 * CELL_MARGIN) / TWIPS_PER_PIXEL),
    height: Math.floor(
      (QUARTER.height - 2 * CELL_MARGIN - PICTURE_SPACING.after - textLines * LINE_HEIGHT) /
        TWIPS_PER_PIXEL,
    ),
  };
  const scale = Math.min(1, room.width / width, room.height / height);
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

const quarter = (paragraphs: Paragraph[]) =>
  new TableCell({
    margins: {
      top: CELL_MARGIN,
      bottom: CELL_MARGIN,
      left: CELL_MARGIN,
      right: CELL_MARGIN,
    },
    children: paragraphs.length > 0 ? paragraphs : [new Paragraph({})],
  });

// Descriptions keep the line breaks they were typed with.
const descriptionParagraph = (description: string) =>
  new Paragraph({
    spacing: CELL_SPACING,
    children: description
      .split(/\r?\n/)
      .map((line, i) => new TextRun({ text: line, break: i > 0 ? 1 : 0 })),
  });

const imageQuarter = ({ name, description, picture }: CatalogueImage) =>
  quarter([
    ...(picture
      ? [
          new Paragraph({
            spacing: PICTURE_SPACING,
            children: [
              new ImageRun({
                type: picture.type,
                data: picture.data,
                transformation: fitted(picture, description),
              }),
            ],
          }),
        ]
      : []),
    new Paragraph({ spacing: CELL_SPACING, children: [new TextRun({ text: name, bold: true })] }),
    ...(description === undefined ? [] : [descriptionParagraph(description)]),
  ]);

/** The images two to a row, the last row's spare quarter left empty. */
function rowsOf(images: CatalogueImage[]) {
  const rows: TableRow[] = [];
  for (let i = 0; i < images.length; i += 2) {
    const pair = images.slice(i, i + 2);
    rows.push(
      new TableRow({
        height: { value: QUARTER.height, rule: HeightRule.EXACT },
        cantSplit: true,
        children: [0, 1].map((at) => {
          const shown = pair[at];
          return shown ? imageQuarter(shown) : quarter([]);
        }),
      }),
    );
  }
  return rows;
}

const footer = (made: Date) =>
  new Footer({
    children: [
      new Paragraph({
        children: [
          new TextRun({ children: ["Page ", PageNumber.CURRENT] }),
          new TextRun({ text: ` · Made ${dayOf(made.toISOString())}` }),
        ],
      }),
    ],
  });

/** The store's catalogue, as a Word document: store is its title, "Props stores". */
export const storeCatalogueDocument = (store: string, images: CatalogueImage[], made: Date) =>
  new Document({
    title: store,
    styles: wordStyles,
    sections: [
      {
        // The header a quarter inch from the top, so the logo stays clear of the images.
        properties: { page: { size: A4, margin: { ...MARGIN, header: 360, footer: 360 } } },
        headers: { default: logoHeader(SMALL_LOGO, `${SHOW_NAME}: ${store}`) },
        footers: { default: footer(made) },
        children: [
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            // Fixed, so Word keeps each quarter its width rather than fitting it to its text.
            layout: TableLayoutType.FIXED,
            columnWidths: [QUARTER.width, QUARTER.width],
            rows: rowsOf(images),
          }),
        ],
      },
    ],
  });

/** The store's catalogue as a .docx file. */
export const storeCatalogueFile = (store: string, images: CatalogueImage[], made: Date) =>
  Packer.toBlob(storeCatalogueDocument(store, images, made));
