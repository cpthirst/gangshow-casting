import { FILE_LINK_SECONDS, ItemImageLinks, type StoreId, storeTitle } from "@app/shared";
import { sortFiles } from "@/utils/file-display.ts";
import type { ShowHalf } from "@/utils/overview.ts";
import { PRINT_BOX } from "@/utils/print-size.ts";
import type { PropsListHalf } from "@/utils/props.ts";
import { exportFileName, saveFile } from "./export-file.ts";
import { shrinkImage } from "./image-shrink.ts";
import type { LatestCostumeSheets, LatestShow } from "./latest-show.ts";
import { loadRequired } from "./load-data.ts";
import { storeImageLinksPath } from "./production.ts";

// The Word exports are built in the browser, and their library is loaded only when one is
// used, so it never weighs on the page's first load (ADR 0022). Each returns false if the
// file couldn't be made, so nothing was saved.

async function save(make: () => Promise<Blob>, name: string) {
  try {
    saveFile(await make(), name);
    return true;
  } catch {
    return false;
  }
}

/** The By item view as the Item Overview. */
export const downloadItemOverview = (title: string, halves: ShowHalf[], day = new Date()) =>
  save(
    async () =>
      (await import("@/utils/word/item-overview-document.ts")).itemOverviewFile(title, halves),
    exportFileName(title, day, "item overview", "docx"),
  );

/** A casting sheet for every cast member. */
export const downloadCastingSheets = (show: LatestShow, day = new Date()) =>
  save(
    async () =>
      (await import("@/utils/word/cast-member-sheets-document.ts")).castingSheetsFile(show),
    exportFileName(show.order.title, day, "casting sheets", "docx"),
  );

/** A costume sheet for every cast member. */
export const downloadCostumeSheets = (show: LatestCostumeSheets, day = new Date()) =>
  save(
    async () =>
      (await import("@/utils/word/cast-member-sheets-document.ts")).costumeSheetsFile(show),
    exportFileName(show.order.title, day, "costume sheets", "docx"),
  );

/** The whole show's props list. */
export const downloadPropsList = (title: string, halves: PropsListHalf[], day = new Date()) =>
  save(
    async () => (await import("@/utils/word/props-list-document.ts")).propsListFile(title, halves),
    exportFileName(title, day, "props list", "docx"),
  );

/** The image at a short-lived link, shrunk to print size; undefined if it can't be fetched,
 *  straight from storage and never with the API's sign-in, or won't decode. */
async function printedImage(url: string) {
  try {
    const res = await fetch(url);
    return res.ok ? await shrinkImage(await res.blob(), PRINT_BOX) : undefined;
  } catch {
    return undefined;
  }
}

// A link lasts FILE_LINK_SECONDS: a long export asks for fresh ones a minute before they run out.
const LINKS_FRESH_FOR_MS = (FILE_LINK_SECONDS - 60) * 1000;

/** A store's every image, in name order, each fetched through its short-lived link. One at a
 *  time, so only one full-size photo is ever held at once (stores FR23). Links are asked for
 *  again as they near their end; if that fails, the old ones are tried, and miss. */
async function storeImages(store: StoreId) {
  const linksNow = async () => ({
    at: Date.now(),
    links: (await loadRequired(storeImageLinksPath(store), ItemImageLinks)).links,
  });
  let current = await linksNow();
  const images = [];
  for (const { url: _first, ...image } of sortFiles(current.links)) {
    if (Date.now() - current.at > LINKS_FRESH_FOR_MS)
      current = await linksNow().catch(() => current);
    const url = current.links.find((link) => link.name === image.name)?.url;
    const picture = url === undefined ? undefined : await printedImage(url);
    images.push({ ...image, ...(picture && { picture }) });
  }
  return images;
}

/** A store's catalogue, named for the store: "Props stores.docx". Once saved, how many images
 *  it couldn't hold; undefined if it couldn't be made. */
export async function downloadStoreCatalogue(store: StoreId, day = new Date()) {
  let missed = 0;
  const saved = await save(
    async () => {
      const images = await storeImages(store);
      missed = images.filter((image) => !image.picture).length;
      const { storeCatalogueFile } = await import("@/utils/word/store-catalogue-document.ts");
      return storeCatalogueFile(storeTitle(store), images, day);
    },
    `${storeTitle(store)}.docx`,
  );
  return saved ? { missed } : undefined;
}
