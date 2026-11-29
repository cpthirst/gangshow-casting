import { ItemImageLinks, type StoreId, storeTitle } from "@app/shared";
import { sortFiles } from "@/utils/file-display.ts";
import { imageSize } from "@/utils/image-size.ts";
import type { ShowHalf } from "@/utils/overview.ts";
import type { PropsListHalf } from "@/utils/props.ts";
import { exportFileName, saveFile } from "./export-file.ts";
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

/** A store's every image, in name order, each fetched through a fresh short-lived link, one at
 *  a time, straight from storage: never with the API's sign-in. One that can't be fetched
 *  throws. An image Word can't hold, such as a WebP, comes with no picture. */
async function storeImages(store: StoreId) {
  const { links } = await loadRequired(storeImageLinksPath(store), ItemImageLinks);
  const images = [];
  for (const { name, description, url } of sortFiles(links)) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = new Uint8Array(await res.arrayBuffer());
    const size = imageSize(data);
    images.push({
      name,
      ...(description && { description }),
      ...(size && { picture: { ...size, data } }),
    });
  }
  return images;
}

/** A store's catalogue, named for the store: "Props stores.docx". */
export const downloadStoreCatalogue = (store: StoreId, day = new Date()) =>
  save(
    async () => {
      const images = await storeImages(store);
      const { storeCatalogueFile } = await import("@/utils/word/store-catalogue-document.ts");
      return storeCatalogueFile(storeTitle(store), images, day);
    },
    `${storeTitle(store)}.docx`,
  );
