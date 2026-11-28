import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { StoreDescriptions, type StoreId } from "@app/shared";
import { parseJson } from "#/http/json.ts";
import { ifExists } from "#/storage/files.ts";
import { oneAtATime, writePrivateFile } from "#/storage/private-file.ts";

/**
 * Where the stores' image descriptions are kept, apart from the images, by each image's name
 * in its store (stores FR15, ADR 0043). Outside every production, so no production's change
 * reaches them. The names are valid ItemFileNames.
 */
export interface StoreDescriptionStore {
  /** The store's descriptions, by image name; an image with none isn't there. */
  list(store: StoreId): Promise<Map<string, string>>;
  /** Keeps an image's description, already trimmed and checked; "" removes it. */
  describe(store: StoreId, name: string, description: string): Promise<void>;
  /** Removes an image's description, if it has one, as when the image goes. */
  remove(store: StoreId, name: string): Promise<void>;
}

/** The descriptions with one image's changed: "" removes it. */
function withDescription(
  held: StoreDescriptions,
  store: StoreId,
  name: string,
  description: string,
) {
  const { [name]: _replaced, ...others } = held[store] ?? {};
  return { ...held, [store]: description ? { ...others, [name]: description } : others };
}

/** A store of descriptions over one document of them all, read and written whole. */
function describedIn(
  read: () => Promise<StoreDescriptions>,
  write: (held: StoreDescriptions) => Promise<void>,
) {
  // One change at a time, so two at once can't lose either.
  const inTurn = oneAtATime();
  const change = (store: StoreId, name: string, description: string) =>
    inTurn(async () => write(withDescription(await read(), store, name, description)));
  return {
    list: async (store) => new Map(Object.entries((await read())[store] ?? {})),
    describe: change,
    remove: (store, name) => change(store, name, ""),
  } satisfies StoreDescriptionStore;
}

export function inMemoryStoreDescriptionStore(): StoreDescriptionStore {
  let held: StoreDescriptions = {};
  return describedIn(
    async () => held,
    async (changed) => {
      held = changed;
    },
  );
}

/** The local file the descriptions are kept in, beside the productions' folders. */
const STORE_DESCRIPTIONS_FILE = "store-descriptions.json";

/** Local file: `<dataDir>/store-descriptions.json` (git-ignored), created with the first
 *  description. Free text the show's volunteers write, so kept owner-only. */
export function fileStoreDescriptionStore(dataDir: string): StoreDescriptionStore {
  const file = join(dataDir, STORE_DESCRIPTIONS_FILE);
  return describedIn(
    async () => {
      const text = await ifExists(() => readFile(file, "utf8"));
      return text === undefined ? {} : StoreDescriptions.parse(parseJson(text));
    },
    (held) => writePrivateFile(file, JSON.stringify(held, null, 2)),
  );
}
