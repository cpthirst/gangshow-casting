import { z } from "zod";
import {
  type Access,
  type AnyOf,
  type DepartmentId,
  departments,
  mayChange,
  STAGE_GROUP,
  WARDROBE_GROUP,
} from "./api-routes.ts";
import { UploadedFileName } from "./file-name.ts";

/**
 * The show's stores: what a Production department keeps from one show to the next, outside
 * every production (stores FR2, ADR 0043). Each is its department's, named by it, in the
 * sidebar's order. A store added later joins this list only (FR3).
 */
export const storeIds = ["scenery", "props", "wardrobe"] as const satisfies readonly DepartmentId[];
export type StoreId = (typeof storeIds)[number];

/** A store: who may change it, what its upload area says its images must be, and what each of
 *  its images shows. */
export interface Store {
  /** Any one of these allows a change, as well as an admin. */
  changedBy: AnyOf;
  /** The rule against photos of cast members, which stands in for checking each image
   *  (ADR 0010). */
  uploadRule: string;
  /** What each image shows, in the singular, as its page counts what's ticked: "prop", so
   *  "Retire 2 props". */
  item: string;
}

/**
 * Each store, stated once, for the API and the page (stores FR4, FR5). Each is changed by its
 * own department's permission only: never a Director's, who changes a production's
 * departments, nor Tech's, who shares a production's scenery but not the Scenery store.
 */
export const stores: Readonly<Record<StoreId, Store>> = {
  scenery: {
    changedBy: [STAGE_GROUP],
    uploadRule: "Scenery and set images only: no photos of cast members.",
    item: "set",
  },
  props: {
    changedBy: [STAGE_GROUP],
    uploadRule: "Props images only: no photos of cast members.",
    item: "prop",
  },
  wardrobe: {
    changedBy: [WARDROBE_GROUP],
    uploadRule: "Costume designs and images only: no photos of cast members.",
    item: "costume",
  },
};

/** Whether access allows changing a store: an admin may change every one. */
export const mayChangeStore = (access: Access, store: StoreId) =>
  mayChange(access, stores[store].changedBy);

/** The store an id names, or undefined: a department such as SFX has none. */
export const storeOf = (id: unknown): StoreId | undefined => storeIds.find((store) => store === id);

/** A store's page, as the router and the Usage page name it. */
export const storePageName = (store: StoreId) => `${store}-stores` as const;

/** A store's title: "Scenery stores". */
export const storeTitle = (store: StoreId) => `${departments[store].name} stores`;

/** GET /api/stores/image-counts: how many images each store in the shared list holds, from one
 *  request, for the Stores overview (stores FR27). */
export const StoreImageCounts = z.strictObject({
  counts: z.record(z.enum(storeIds), z.number().int().min(0)),
});
export type StoreImageCounts = z.infer<typeof StoreImageCounts>;

/** The most a stores image's description holds, in characters (stores FR15). */
export const MAX_DESCRIPTION_LENGTH = 300;

/** A stores image's description, as kept and given with its link: an image with none has none,
 *  never "" (stores FR15, FR17). */
export const StoreImageDescription = z.string().min(1).max(MAX_DESCRIPTION_LENGTH);

/** A retired stores image's record, kept and sent as PUT /api/stores/{storeId}/retirements?name=…
 *  (stores FR29 to FR31): the day it was retired, and why, trimmed before its length is
 *  checked, which it needs; a reason takes a description's limit. The image stays in the
 *  store. Who retired it isn't kept: it would hold a team member's username for years. */
export const StoreImageRetirement = z.strictObject({
  on: z.iso.date(),
  reason: z.string().trim().min(1).max(MAX_DESCRIPTION_LENGTH),
});
export type StoreImageRetirement = z.infer<typeof StoreImageRetirement>;

/** What's kept about a stores image beside the image itself: its description and, once
 *  retired, its retirement. An image with neither has no details. */
export const StoreImageDetails = z.strictObject({
  description: StoreImageDescription.optional(),
  retired: StoreImageRetirement.optional(),
});
export type StoreImageDetails = z.infer<typeof StoreImageDetails>;

/** Every store's image details, by store then image name, as the API keeps them locally: a
 *  store or image with none is left out. */
export const StoreDescriptions = z.partialRecord(
  z.enum(storeIds),
  z.record(z.string(), StoreImageDetails),
);
export type StoreDescriptions = z.infer<typeof StoreDescriptions>;

/** PUT /api/stores/{storeId}/images?name=…: the image's name, which renames it if it differs,
 *  keeping its extension (stores FR16), and its description, trimmed before its length is
 *  checked, as notes are; "" clears it (FR15). Both save together, so a refused name changes
 *  neither. */
export const EditStoreImageRequest = z.strictObject({
  name: UploadedFileName,
  description: z.string().trim().max(MAX_DESCRIPTION_LENGTH),
});
export type EditStoreImageRequest = z.infer<typeof EditStoreImageRequest>;

/** The stores' folder in file storage, beside the productions', whose folders are their
 *  years, so no production's clean-up reaches it (ADR 0036, ADR 0043). */
export const STORES_FOLDER = "stores";

/** A store's place in file storage: `stores/<store>/`. */
export const storeFolderOf = (store: StoreId) => `${STORES_FOLDER}/${store}/`;
