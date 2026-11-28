import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  StoreDescriptions,
  type StoreId,
  type StoreImageDetails,
  type StoreImageRetirement,
} from "@app/shared";
import { parseJson } from "#/http/json.ts";
import { ifExists } from "#/storage/files.ts";
import { oneAtATime, writePrivateFile } from "#/storage/private-file.ts";

/**
 * Where the stores' image details are kept, apart from the images, by each image's name in its
 * store: its description and, once retired, its retirement (stores FR15, FR29, ADR 0043).
 * Outside every production, so no production's change reaches them. The names are valid
 * ItemFileNames.
 */
export interface StoreDescriptionStore {
  /** The store's details, by image name; an image with none isn't there. */
  list(store: StoreId): Promise<Map<string, StoreImageDetails>>;
  /** Keeps an image's description, already trimmed and checked; "" removes it. Its
   *  retirement, if any, stays. */
  describe(store: StoreId, name: string, description: string): Promise<void>;
  /** Keeps an image's retirement, already checked; undefined restores it. Its description, if
   *  any, stays. */
  retire(store: StoreId, name: string, retirement: StoreImageRetirement | undefined): Promise<void>;
  /** Moves an image's details to a new name, as when it's renamed, replacing any the name had:
   *  one with none leaves the new name none. */
  move(store: StoreId, from: string, to: string): Promise<void>;
  /** Removes an image's details, if it has any, as when the image goes. */
  remove(store: StoreId, name: string): Promise<void>;
}

/** An image's details, with only what it has: exactOptionalPropertyTypes keeps undefined out. */
const detailsOf = (
  description: string | undefined,
  retired: StoreImageRetirement | undefined,
): StoreImageDetails => ({
  ...(description ? { description } : {}),
  ...(retired ? { retired } : {}),
});

/** The details with one image's replaced: none leaves it out. */
function withDetails(
  held: StoreDescriptions,
  store: StoreId,
  name: string,
  details: StoreImageDetails,
): StoreDescriptions {
  const { [name]: _replaced, ...others } = held[store] ?? {};
  const kept = Object.keys(details).length > 0;
  return { ...held, [store]: kept ? { ...others, [name]: details } : others };
}

/** A store of details over one document of them all, read and written whole. */
function describedIn(
  read: () => Promise<StoreDescriptions>,
  write: (held: StoreDescriptions) => Promise<void>,
): StoreDescriptionStore {
  // One change at a time, so two at once can't lose either.
  const inTurn = oneAtATime();
  const change = (
    store: StoreId,
    name: string,
    changed: (details: StoreImageDetails) => StoreImageDetails,
  ) =>
    inTurn(async () => {
      const held = await read();
      await write(withDetails(held, store, name, changed(held[store]?.[name] ?? {})));
    });
  return {
    list: async (store) => new Map(Object.entries((await read())[store] ?? {})),
    describe: (store, name, description) =>
      change(store, name, ({ retired }) => detailsOf(description, retired)),
    retire: (store, name, retired) =>
      change(store, name, ({ description }) => detailsOf(description, retired)),
    move: (store, from, to) =>
      inTurn(async () => {
        const held = await read();
        const details = held[store]?.[from] ?? {};
        await write(withDetails(withDetails(held, store, from, {}), store, to, details));
      }),
    remove: (store, name) => change(store, name, () => ({})),
  };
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
 *  description or retirement. Free text the show's volunteers write, so kept owner-only. */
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
