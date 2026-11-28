import { enableAutoUnmount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openAppAt } from "@/app.fixture.ts";
import { fieldLabelled, saveDialog, typeInto } from "@/components/production/FormDialog.fixture.ts";
import { thumbnailOf, thumbnails } from "@/components/production/ImageGrid.fixture.ts";
import { reduceMotion } from "@/composables/useImageViewer.fixture.ts";
import { aFile, chooseFiles } from "@/services/file-upload.fixture.ts";
import { openProduction } from "@/services/production.ts";
import { signInAs } from "@/services/sign-in.fixture.ts";
import { useLocalSignIn } from "@/services/sign-in.ts";
import { serveStores, shownName, view } from "@/services/stores-api.fixture.ts";

// A store's search narrows its grid in the browser, as the Cast page's filters do its list.
// How the filter bar counts and clears is its own test's.

vi.mock("@/services/file-link.ts", () => ({ openFileTab: vi.fn(), downloadFrom: vi.fn() }));

enableAutoUnmount(afterEach);
beforeEach(() => {
  useLocalSignIn();
  openProduction(undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

/** The Wardrobe store's four images, two described and gold-sash.jpg retired, for someone
 *  with only Director, who may look but not change it, unless another permission is given. */
async function openWardrobe(permission = "director") {
  await signInAs([permission], "pat");
  serveStores({
    held: {
      scenery: [],
      props: [],
      wardrobe: ["cloak.jpg", "crown.jpg", "tunic.jpg", "gold-sash.jpg"],
    },
    described: {
      "wardrobe/cloak.jpg": "Red velvet, adult size",
      "wardrobe/crown.jpg": "Gold, child's size",
    },
    retired: { "wardrobe/gold-sash.jpg": { on: "2026-11-03", reason: "Frayed beyond repair" } },
  });
  const { wrapper } = await openAppAt("/stores/wardrobe");
  return wrapper;
}

const search = (wrapper: VueWrapper) => wrapper.get("main form[role=search] input[type=search]");
const count = (wrapper: VueWrapper) => wrapper.get("main [data-test=count]");
async function searchFor(wrapper: VueWrapper, text: string) {
  await search(wrapper).setValue(text);
  await flushPromises();
}
const viewerButton = (label: string) =>
  document.querySelector<HTMLButtonElement>(`.pswp__button[aria-label='${label}']`);

describe("Searching a store", () => {
  it("has a labelled search field above the grid, with a count of the store's images", async () => {
    const wrapper = await openWardrobe();

    const field = search(wrapper);
    expect(wrapper.find(`main label[for="${field.attributes("id")}"]`).exists()).toBe(true);
    expect(count(wrapper).text()).toBe("4 images");
    const main = wrapper.get("main").element;
    const grid = main.querySelector(".thumb-grid");
    expect(grid && field.element.compareDocumentPosition(grid)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it("matches the images' names, the count changing with the search", async () => {
    const wrapper = await openWardrobe();

    await searchFor(wrapper, "crown");

    expect(thumbnails(wrapper)).toEqual(["crown.jpg"]);
    expect(count(wrapper).text()).toBe("1 of 4 images");
  });

  it("matches the images' descriptions", async () => {
    const wrapper = await openWardrobe();

    await searchFor(wrapper, "velvet");

    expect(thumbnails(wrapper)).toEqual(["cloak.jpg"]);
  });

  it("matches any part, ignoring case, the retired greyed at the end", async () => {
    const wrapper = await openWardrobe();

    await searchFor(wrapper, "GOLD");

    expect(thumbnails(wrapper)).toEqual(["crown.jpg", "gold-sash.jpg"]);
    expect(thumbnailOf(wrapper, "gold-sash.jpg").classes()).toContain("thumb-retired");
  });

  it("opens a retired image it finds in the viewer, with its info button", async () => {
    const wrapper = await openWardrobe();
    await searchFor(wrapper, "GOLD");

    await view(wrapper, "gold-sash.jpg");

    expect(viewerButton("Info on gold-sash.jpg")?.hidden).toBe(false);
  });

  it("swipes the viewer through the matches only", async () => {
    reduceMotion();
    const wrapper = await openWardrobe();
    await searchFor(wrapper, "GOLD");
    await view(wrapper, "crown.jpg");

    viewerButton("Next")?.click();

    await vi.waitFor(() => expect(shownName()).toBe("gold-sash.jpg"));
    expect(document.querySelector(".pswp__counter")?.textContent).toBe("2 / 2");
  });

  it("doesn't search a retired image's reason", async () => {
    const wrapper = await openWardrobe();

    await searchFor(wrapper, "Frayed");

    expect(wrapper.get("main [data-test=no-matches]").text()).toBe("No images match this search.");
  });

  it("says when nothing matches, in place of the grid", async () => {
    const wrapper = await openWardrobe();

    await searchFor(wrapper, "wig");

    expect(wrapper.find("main .thumb-grid").exists()).toBe(false);
    expect(wrapper.get("main [data-test=no-matches]").text()).toBe("No images match this search.");
  });

  it("shows every image again on Clear, the field emptied", async () => {
    const wrapper = await openWardrobe();
    await searchFor(wrapper, "crown");

    await wrapper.get("main button[data-test=clear-filters]").trigger("click");

    expect(search(wrapper).element).toHaveProperty("value", "");
    expect(thumbnails(wrapper)).toEqual(["cloak.jpg", "crown.jpg", "tunic.jpg", "gold-sash.jpg"]);
  });

  it("has no search in an empty store, only the message", async () => {
    await signInAs(["director"], "pat");
    serveStores();
    const { wrapper } = await openAppAt("/stores/props");

    expect(wrapper.find("main form[role=search]").exists()).toBe(false);
    expect(wrapper.find("main [data-test=count]").exists()).toBe(false);
    expect(wrapper.get("main [data-test=no-images]").text()).toBe(
      "The Props store has no images yet.",
    );
  });

  it("starts afresh on another store", async () => {
    const wrapper = await openWardrobe();
    await searchFor(wrapper, "crown");

    await wrapper.vm.$router.push("/stores/scenery");
    await flushPromises();

    expect(wrapper.find("main [data-test=no-images]").exists()).toBe(true);
    await wrapper.vm.$router.push("/stores/wardrobe");
    await flushPromises();
    expect(search(wrapper).element).toHaveProperty("value", "");
  });

  it("shows an image just added, emptying the search", async () => {
    const wrapper = await openWardrobe("wardrobe");
    await searchFor(wrapper, "crown");

    await chooseFiles(wrapper, aFile("wig.jpg"));

    expect(search(wrapper).element).toHaveProperty("value", "");
    expect(thumbnails(wrapper)).toContain("wig.jpg");
  });
});

describe("Editing an image out of a store's search", () => {
  /** Searches for `searched`, then types `text` into crown.jpg's field and saves. */
  async function editCrown(wrapper: VueWrapper, searched: string, field: string, text: string) {
    await searchFor(wrapper, searched);
    await thumbnailOf(wrapper, "crown.jpg").get("[data-test=edit]").trigger("click");
    await flushPromises();
    await typeInto(fieldLabelled(field), text);
    await saveDialog();
  }

  it("gives focus to the search, kept as typed, when a new name no longer matches", async () => {
    const wrapper = await openWardrobe("wardrobe");

    await editCrown(wrapper, "crown", "Name", "tiara.jpg");

    expect(search(wrapper).element).toHaveProperty("value", "crown");
    expect(document.activeElement).toBe(search(wrapper).element);
  });

  it("gives focus to the search, kept as typed, when a new description no longer matches", async () => {
    const wrapper = await openWardrobe("wardrobe");

    await editCrown(wrapper, "gold", "Description", "Silver, child's size");

    expect(search(wrapper).element).toHaveProperty("value", "gold");
    expect(thumbnails(wrapper)).toEqual(["gold-sash.jpg"]);
    expect(document.activeElement).toBe(search(wrapper).element);
  });
});
