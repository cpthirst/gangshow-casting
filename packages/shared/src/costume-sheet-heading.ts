import { z } from "zod";
import { ItemNote, SaveItemNoteRequest } from "./item-note.ts";
import { ProductionId } from "./running-order.ts";

/** The most the costume sheets' instructions can hold, in characters
 *  (production-costume-sheets FR17). */
export const MAX_COSTUME_SHEET_INSTRUCTIONS_LENGTH = 2000;

/** An email address, or "" for none. */
const ContactEmail = z.union([z.literal(""), z.email().max(254)]);

/**
 * What heads every costume sheet in a production, which Admins set (production-costume-sheets
 * FR17, FR18): the instructions, line breaks kept, and the Wardrobe contact's email, the only
 * contact detail iCUE keeps (ADR 0045). Strict, so it can't carry anything else.
 */
export const CostumeSheetHeading = z.strictObject({
  productionId: ProductionId,
  /** "" when none. */
  instructions: z.string().max(MAX_COSTUME_SHEET_INSTRUCTIONS_LENGTH),
  /** "" when none. */
  contactEmail: ContactEmail,
  /** Goes up on every save, so a stale save can be refused, as item notes' does; 0 for a
   *  production nobody has saved one for. */
  revision: ItemNote.shape.revision.or(z.literal(0)),
});

/**
 * PUT /api/productions/{productionId}/costume-sheet-heading: both fields (trimmed; "" empties
 * one) and the revision they were based on, 0 for none saved yet. Admins only.
 * 200 returns the saved CostumeSheetHeading; 409 means someone else saved first.
 */
export const SaveCostumeSheetHeadingRequest = z.strictObject({
  instructions: z.string().trim().max(MAX_COSTUME_SHEET_INSTRUCTIONS_LENGTH),
  contactEmail: z.string().trim().pipe(ContactEmail),
  revision: SaveItemNoteRequest.shape.revision,
});

export type CostumeSheetHeading = z.infer<typeof CostumeSheetHeading>;
export type SaveCostumeSheetHeadingRequest = z.infer<typeof SaveCostumeSheetHeadingRequest>;
/** The heading's two fields, as a save gives them. */
export type CostumeSheetHeadingFields = Omit<SaveCostumeSheetHeadingRequest, "revision">;
