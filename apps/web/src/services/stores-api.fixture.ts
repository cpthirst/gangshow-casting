import { EditStoreImageRequest, StoreImageRetirement } from "@app/shared";
import { flushPromises, type VueWrapper } from "@vue/test-utils";
import { expect, vi } from "vitest";
import { json } from "@/app.fixture.ts";
import { thumbnailOf, thumbnails } from "@/components/production/ImageGrid.fixture.ts";
import { StandInXhr } from "@/services/file-upload.fixture.ts";
import { pngOf } from "@/utils/image.fixture.ts";

// Made-up images: the Scenery store has two, the Props and Wardrobe stores none.
export const twoInScenery = () => ({
  scenery: ["throne.jpg", "castle-backdrop.png"],
  props: [],
  wardrobe: [],
});
export const linkTo = (name: string) => `https://files.example/stores/${name}?signed`;
/** Every image the stand-in storage holds, read through its link: a small made-up PNG. */
export const STORED_PICTURE = pngOf(40, 30);

/** Where the stand-in file storage takes uploads, apart from the API, as the bucket is. */
export const STORAGE = "https://files.example/";

/** A stand-in API holding the stores' images, changed by uploads, removals and renames, their
 *  descriptions and retirements by "<store>/<name>", changed by saves, retirements and
 *  restores, and the productions "2026" and "2027": a failing store's images won't load, and a
 *  gone image has been deleted since the list, its link with it. */
export function serveStores({
  failing,
  gone,
  held = twoInScenery(),
  described = {},
  retired = {},
  pictures = {},
}: {
  failing?: string;
  gone?: string;
  held?: Record<string, string[]>;
  described?: Record<string, string>;
  retired?: Record<string, StoreImageRetirement>;
  /** Images' files by name, where they aren't STORED_PICTURE. */
  pictures?: Record<string, Uint8Array<ArrayBuffer>>;
} = {}) {
  vi.stubGlobal("XMLHttpRequest", StandInXhr);
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === STORAGE) return stored(held, init?.body);
    if (url.startsWith(`${STORAGE}stores/`)) {
      const name = decodeURIComponent(url.slice(`${STORAGE}stores/`.length).split("?")[0] ?? "");
      if (name === gone) return new Response(null, { status: 403 });
      return new Response(pictures[name] ?? STORED_PICTURE);
    }
    const [, store = "", ask] =
      /^\/api\/stores\/([\w-]+)\/(image-links|image-link\?.*|images\?.*|retirements\?.*|uploads)$/.exec(
        url,
      ) ?? [];
    const names = held[store];
    if (store === failing) return new Response(null, { status: 500 });
    if (ask === "uploads" && names) {
      const { name, replace } = JSON.parse(String(init?.body));
      if (names.includes(name) && !replace) return new Response(null, { status: 409 });
      return json({ url: STORAGE, fields: { key: `${store}/${name}` } });
    }
    if (ask?.startsWith("retirements?") && names) {
      const name = new URLSearchParams(ask.slice("retirements?".length)).get("name") ?? "";
      if (!names.includes(name)) return new Response(null, { status: 404 });
      if (init?.method === "DELETE") delete retired[`${store}/${name}`];
      else {
        retired[`${store}/${name}`] = StoreImageRetirement.parse(JSON.parse(String(init?.body)));
      }
      return new Response(null, { status: 204 });
    }
    if (ask?.startsWith("images?") && names) {
      const name = new URLSearchParams(ask.slice("images?".length)).get("name") ?? "";
      if (!names.includes(name)) return new Response(null, { status: 404 });
      if (init?.method !== "PUT") {
        delete described[`${store}/${name}`];
        delete retired[`${store}/${name}`];
        held[store] = names.filter((each) => each !== name);
        return new Response(null, { status: 204 });
      }
      const edited = EditStoreImageRequest.parse(JSON.parse(String(init.body)));
      if (edited.name !== name && names.includes(edited.name)) {
        return json({ message: `${edited.name} is already in the store.` }, 409);
      }
      const retirement = retired[`${store}/${name}`];
      delete described[`${store}/${name}`];
      delete retired[`${store}/${name}`];
      held[store] = names.map((each) => (each === name ? edited.name : each));
      if (edited.description) described[`${store}/${edited.name}`] = edited.description;
      if (retirement) retired[`${store}/${edited.name}`] = retirement;
      return new Response(null, { status: 204 });
    }
    if (ask === "image-links" && names) {
      const linkOf = (name: string) => {
        const description = described[`${store}/${name}`];
        const retirement = retired[`${store}/${name}`];
        return {
          name,
          url: linkTo(name),
          ...(description && { description }),
          ...(retirement && { retired: retirement }),
        };
      };
      return json({ links: names.map(linkOf) });
    }
    if (ask?.startsWith("image-link?") && names) {
      const name = new URLSearchParams(ask.slice("image-link?".length)).get("name") ?? "";
      if (name === gone) return new Response(null, { status: 404 });
      return json({ url: `${linkTo(name)}&download` });
    }
    if (url === "/api/productions") return json({ productions: ["2026", "2027"] });
    if (url === "/api/usage") return new Response(null, { status: 204 });
    return new Response(null, { status: 404 });
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

// Keeps the image a form sends at its key, as the bucket would.
function stored(held: Record<string, string[]>, form: unknown) {
  if (!(form instanceof FormData)) return new Response(null, { status: 400 });
  const [store = "", name = ""] = String(form.get("key")).split("/");
  held[store] = [...(held[store] ?? []).filter((each) => each !== name), name];
  return new Response(null, { status: 204 });
}

export const asked = (fetch: ReturnType<typeof serveStores>, match: (url: string) => boolean) =>
  fetch.mock.calls.map(([url]) => url).filter(match);
export const shownName = () => document.querySelector(".pswp__name")?.textContent;

export async function view(wrapper: VueWrapper, name: string) {
  await thumbnailOf(wrapper, name).get(".thumb-open").trigger("click");
  // Its code arrives on the first open.
  await vi.waitFor(() => expect(shownName()).toBe(name));
}
export const viewThrone = (wrapper: VueWrapper) => view(wrapper, "throne.jpg");

/** An image's checkbox on its tile, which ticks it. */
export const checkbox = (wrapper: VueWrapper, name: string) =>
  thumbnailOf(wrapper, name).get<HTMLInputElement>("input[type=checkbox]");
export async function tick(wrapper: VueWrapper, ...names: string[]) {
  for (const name of names) await checkbox(wrapper, name).setValue(true);
}
/** The images ticked, in the grid's order. */
export const ticked = (wrapper: VueWrapper) =>
  thumbnails(wrapper).filter((name) => checkbox(wrapper, name).element.checked);
export async function searchFor(wrapper: VueWrapper, text: string) {
  await wrapper.get("main form[role=search] input[type=search]").setValue(text);
  await flushPromises();
}
/** What the page says went wrong. */
export const problem = (wrapper: VueWrapper) => wrapper.get("main [data-test=file-problem]").text();
