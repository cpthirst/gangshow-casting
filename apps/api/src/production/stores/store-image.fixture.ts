import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ItemImageLinks, type StoreId, storeFolderOf } from "@app/shared";
import { createDeleteStoreImage } from "./delete-store-image.ts";
import { createEditStoreImage } from "./edit-store-image.ts";
import { createGetStoreImageLink } from "./get-store-image-link.ts";
import { createGetStoreImageLinks } from "./get-store-image-links.ts";
import { createRestoreStoreImage } from "./restore-store-image.ts";
import { createRetireStoreImage } from "./retire-store-image.ts";
import { inMemoryStoreDescriptionStore } from "./store-description-store.ts";
import { folderStoreImageStore } from "./store-image-store.ts";

/** Puts made-up images straight into a store's local folder, as someone could outside the app. */
export async function putStoreImages(folder: string, store: StoreId, ...names: string[]) {
  const place = join(folder, storeFolderOf(store));
  await mkdir(place, { recursive: true });
  for (const name of names) await writeFile(join(place, name), "made-up");
}

/** Which store a helper acts on: the Wardrobe store unless told otherwise. */
type InStore = { store?: string };

/** The routes that change and give a store's images and their details, on the images in
 *  `folder`, each acting on the Wardrobe store unless told otherwise. */
export function storeImagesIn(folder: string) {
  const images = folderStoreImageStore(folder);
  const descriptions = inMemoryStoreDescriptionStore();
  const named = (name: string, { store = "wardrobe" }: InStore = {}) => ({
    pathParameters: { storeId: store },
    queryStringParameters: { name },
  });
  const edit = (name: string, body: unknown, options: InStore = {}) =>
    createEditStoreImage(
      images,
      descriptions,
    )({ ...named(name, options), body: JSON.stringify(body) });
  async function details() {
    const res = await createGetStoreImageLinks(
      images,
      descriptions,
    )({ pathParameters: { storeId: "wardrobe" } });
    const { links } = ItemImageLinks.parse(JSON.parse(res.body ?? ""));
    return Object.fromEntries(links.map(({ name, url: _url, ...each }) => [name, each]));
  }
  return {
    edit,
    /** Saves the dialog with the image's name as it is. */
    describeImage: (name: string, body: { description: unknown }, options: InStore = {}) =>
      edit(name, { name, ...body }, options),
    rename: (name: string, to: string, { description = "" } = {}) =>
      edit(name, { name: to, description }),
    linkTo: async (name: string) => (await createGetStoreImageLink(images)(named(name))).statusCode,
    remove: (name: string) => createDeleteStoreImage(images, descriptions)(named(name)),
    retire: (name: string, body: unknown, options: InStore = {}) =>
      createRetireStoreImage(
        images,
        descriptions,
      )({ ...named(name, options), body: JSON.stringify(body) }),
    restore: (name: string, options: InStore = {}) =>
      createRestoreStoreImage(images, descriptions)(named(name, options)),
    /** Each image's details, as its link gives them, by name. */
    details,
    /** Each image's description, by name. */
    async described() {
      const each = Object.entries(await details());
      return Object.fromEntries(each.map(([name, { description }]) => [name, description]));
    },
  };
}
