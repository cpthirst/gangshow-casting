import { unprintedHeadingColour } from "@app/shared";
import {
  AlignmentType,
  Header,
  ImageRun,
  type IStylesOptions,
  Paragraph,
  Tab,
  TableCell,
  TextRun,
} from "docx";
import logo from "@/assets/logo-small.jpg?inline";
import { itemHeading } from "@/utils/overview.ts";

// How the Word exports look: Word's default font, Aptos, with headings spaced more the
// higher they are, so the document reads like one made in Word today. Sizes are in
// half-points and spacing in twentieths of a point, as Word stores them.

/** The show, as a document names it. */
export const SHOW_NAME = "Chester Gang Show";

const FONT = "Aptos";
/** Body text: 11 pt. */
export const BODY_SIZE = 22;

/** One line of text of a size, in twentieths of a point: Word sets a line at about 1.2 times
 *  the text's size. */
export const lineHeightOf = (size: number) => Math.round((size / 2) * 1.2 * 20);

/** One line of body text. */
export const LINE_HEIGHT = lineHeightOf(BODY_SIZE);

/** Word's usual font sizes, in points. */
const WORD_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];

/** The next of Word's usual sizes down; the smallest stays. */
export function oneSizeSmaller(size: number) {
  const smaller = WORD_SIZES.filter((points) => points * 2 < size).at(-1);
  return smaller === undefined ? size : smaller * 2;
}

/** A size as a document sets it: as it is, or changed for that document. */
export type Sizing = (size: number) => number;
export const asItIs: Sizing = (size) => size;

/** A4 portrait, in twentieths of a point. */
export const A4 = { width: 11906, height: 16838 };

/** A4 with inch margins, and the text width between them, so fixed column widths always
 *  match the page. */
export const MARGIN = { top: 1440, bottom: 1440, left: 1440, right: 1440 };
export const TEXT_WIDTH = A4.width - MARGIN.left - MARGIN.right;

/** Column widths across a page's text width, from each column's percentage share. */
export const widthsOf = (textWidth: number, shares: number[]) =>
  shares.map((share) => Math.round((textWidth * share) / 100));

const heading = (size: number, before: number, after: number) => ({
  run: { font: FONT, size, bold: true },
  paragraph: { spacing: { before, after } },
});

/** The styles, every size set by `sized`. */
export const wordStylesSized = (sized: Sizing): IStylesOptions => ({
  default: {
    document: {
      run: { font: FONT, size: sized(BODY_SIZE) },
      paragraph: { spacing: { after: 120 } },
    },
    heading1: heading(sized(36), 360, 200),
    heading2: heading(sized(28), 280, 140),
    heading3: heading(sized(24), 200, 100),
  },
});

export const wordStyles = wordStylesSized(asItIs);

/** Text in a table cell: no space after it, so rows stay as tall as they're set. */
export const CELL_SPACING = { after: 0 };

/** Free text as runs that keep the line breaks it was typed with. */
export const typedLines = (text: string) =>
  text.split(/\r?\n/).map((line, i) => new TextRun({ text: line, break: i > 0 ? 1 : 0 }));

/** Free text in a table cell, keeping its line breaks. */
export const cellParagraph = (text: string) =>
  new Paragraph({ spacing: CELL_SPACING, children: typedLines(text) });

/** A table cell holding one line of plain text; rowSpan runs it down beside that many rows. */
export const cell = (text: string, { bold = false, rowSpan = 1 } = {}) =>
  new TableCell({
    rowSpan,
    children: [new Paragraph({ spacing: CELL_SPACING, children: [new TextRun({ text, bold })] })],
  });

/** An item's heading, as on screen: an unprinted item's title in the grid's red italics,
 *  then the badge's words. */
export const itemHeadingRuns = (item: { number: number | null; title: string }) =>
  item.number === null
    ? [
        new TextRun({
          text: item.title,
          italics: true,
          color: unprintedHeadingColour.slice(1).toUpperCase(),
        }),
        new TextRun({ text: " · Not in printed programme" }),
      ]
    : [new TextRun({ text: itemHeading(item) })];

// Half the logo's 360 × 146 pixels: about 5 cm across.
const LOGO_SIZE = { width: 180, height: 73 };
/** A quarter of the logo's pixels, about 2.4 cm across, for pages with little room to spare. */
export const SMALL_LOGO = { width: 90, height: 37 };

/** The Chester Gang Show logo, on the left of every page's header, with any words beside it.
 *  The image is inlined, so the document needs nothing from the network to be made. */
export const logoHeader = (size = LOGO_SIZE, words?: string) =>
  new Header({
    children: [
      new Paragraph({
        alignment: AlignmentType.LEFT,
        children: [
          new ImageRun({ type: "jpg", data: logo, transformation: size }),
          ...(words === undefined ? [] : [new TextRun({ children: [new Tab(), words] })]),
        ],
      }),
    ],
  });
