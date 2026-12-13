import { CostumeSheetHeading, type CostumeSheetHeadingFields } from "@app/shared";
import {
  type Change,
  documentsInFiles,
  documentsInMemory,
  type ProductionDocuments,
} from "#/storage/production-documents.ts";

/** Where each production's costume sheet heading lives (production-costume-sheets FR17): one
 *  mutable document, no history. */
export interface CostumeSheetHeadingStore {
  /** The production's heading; empty at revision 0 until the first is saved. */
  get(productionId: string): Promise<CostumeSheetHeading>;
  /** Replaces the heading (revision + 1), if it's still at the given revision. */
  save(
    productionId: string,
    revision: number,
    fields: CostumeSheetHeadingFields,
  ): Promise<CostumeSheetHeading | "stale">;
}

/** A production's heading before anyone saves one. */
export const emptyCostumeSheetHeading = (productionId: string): CostumeSheetHeading => ({
  productionId,
  instructions: "",
  contactEmail: "",
  revision: 0,
});

function saved(
  current: CostumeSheetHeading,
  revision: number,
  fields: CostumeSheetHeadingFields,
): Change<CostumeSheetHeading, CostumeSheetHeading | "stale"> {
  if (current.revision !== revision) return { answer: "stale" };
  const heading = { ...current, ...fields, revision: revision + 1 };
  return { answer: heading, save: heading };
}

function costumeSheetHeadingStoreOver(
  files: ProductionDocuments<CostumeSheetHeading>,
): CostumeSheetHeadingStore {
  return {
    get: files.read,
    // Checked and saved in one turn, so two saves from the same revision can't both win.
    save: (productionId, revision, fields) =>
      files.change(productionId, (current) => saved(current, revision, fields)),
  };
}

export const inMemoryCostumeSheetHeadingStore = () =>
  costumeSheetHeadingStoreOver(
    documentsInMemory<CostumeSheetHeading>([], emptyCostumeSheetHeading),
  );

/** Local file: `<dataDir>/<productionId>/costume-sheet-heading.json` (git-ignored), created
 *  with the first save. It holds a volunteer's email (ADR 0045), so kept owner-only. */
export const fileCostumeSheetHeadingStore = (dataDir: string) =>
  costumeSheetHeadingStoreOver(
    documentsInFiles({
      dataDir,
      fileName: "costume-sheet-heading.json",
      label: "Costume sheet heading",
      schema: CostumeSheetHeading,
      empty: emptyCostumeSheetHeading,
    }),
  );
