import { enableAutoUnmount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openAppAt } from "@/app.fixture.ts";
import * as confirmDialog from "@/components/common/ConfirmDialog.fixture.ts";
import { thumbnailOf, thumbnails } from "@/components/production/ImageGrid.fixture.ts";
import { openProduction } from "@/services/production.ts";
import { signInAs } from "@/services/sign-in.fixture.ts";
import { useLocalSignIn } from "@/services/sign-in.ts";
import { asked, serveStores, shownName } from "@/services/stores-api.fixture.ts";

// A store's checkboxes tick images to remove at once, from a button beside the search. How the
// grid ticks, and how many are removed and focus moves, are their own tests'; these check the
// page wires them up.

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

const SNAPPED = { on: "2026-11-03", reason: "Leg snapped at the 2026 get-out" };

/** The Props store's four images, throne.jpg retired and crown.jpg described, for someone
 *  with Stage, who may change it, unless another permission is given. */
async function openProps(permission = "stage") {
  await signInAs([permission], "pat");
  const held = {
    scenery: [],
    props: ["barrel.jpg", "crown.jpg", "lantern.png", "throne.jpg"],
    wardrobe: [],
  };
  const described = { "props/crown.jpg": "Gold, child's size" };
  const fetch = serveStores({ held, described, retired: { "props/throne.jpg": SNAPPED } });
  const { wrapper } = await openAppAt("/stores/props");
  return { wrapper, fetch, held, described };
}

const checkbox = (wrapper: VueWrapper, name: string) =>
  thumbnailOf(wrapper, name).get<HTMLInputElement>("input[type=checkbox]");
async function tick(wrapper: VueWrapper, ...names: string[]) {
  for (const name of names) await checkbox(wrapper, name).setValue(true);
}
const ticked = (wrapper: VueWrapper) =>
  thumbnails(wrapper).filter((name) => checkbox(wrapper, name).element.checked);
const removeButton = (wrapper: VueWrapper) =>
  wrapper.find("main form[role=search] button[data-test=remove-selected]");
async function chooseRemove(wrapper: VueWrapper) {
  await removeButton(wrapper).trigger("click");
  await flushPromises();
}
async function searchFor(wrapper: VueWrapper, text: string) {
  await wrapper.get("main form[role=search] input[type=search]").setValue(text);
  await flushPromises();
}
const problem = (wrapper: VueWrapper) => wrapper.get("main [data-test=file-problem]").text();

describe("Ticking images in a store", () => {
  it("gives each tile a checkbox named for its image, with no Remove button until one's ticked", async () => {
    const { wrapper } = await openProps();

    expect(checkbox(wrapper, "crown.jpg").attributes("aria-label")).toBe("Select crown.jpg");
    expect(wrapper.findAll("main [data-test=image] input[type=checkbox]")).toHaveLength(4);
    expect(removeButton(wrapper).exists()).toBe(false);
  });

  it("gives no checkboxes, nor a Remove button, to someone who may not change the store", async () => {
    const { wrapper } = await openProps("director");

    expect(wrapper.find("main input[type=checkbox]").exists()).toBe(false);
    expect(removeButton(wrapper).exists()).toBe(false);
  });

  it("shows Remove beside the search, counting what's ticked", async () => {
    const { wrapper } = await openProps();

    await tick(wrapper, "crown.jpg");
    expect(removeButton(wrapper).text()).toBe("Remove 1 image");

    await tick(wrapper, "lantern.png");
    expect(removeButton(wrapper).text()).toBe("Remove 2 images");
  });

  it("hides Remove once the last is unticked", async () => {
    const { wrapper } = await openProps();
    await tick(wrapper, "crown.jpg");

    await checkbox(wrapper, "crown.jpg").setValue(false);

    expect(removeButton(wrapper).exists()).toBe(false);
  });

  it("doesn't open the viewer on a tick, while the photo still does", async () => {
    const { wrapper } = await openProps();

    await tick(wrapper, "crown.jpg");
    await flushPromises();
    expect(shownName()).toBeUndefined();

    await thumbnailOf(wrapper, "crown.jpg").get(".thumb-open").trigger("click");
    await vi.waitFor(() => expect(shownName()).toBe("crown.jpg"));
  });

  it("keeps ticked only what a search shows", async () => {
    const { wrapper } = await openProps();
    await tick(wrapper, "crown.jpg", "lantern.png");

    await searchFor(wrapper, "crown");
    expect(removeButton(wrapper).text()).toBe("Remove 1 image");

    await searchFor(wrapper, "");
    expect(ticked(wrapper)).toEqual(["crown.jpg"]);
  });

  it("clears the ticks on another store", async () => {
    const { wrapper } = await openProps();
    await tick(wrapper, "crown.jpg");

    await wrapper.vm.$router.push("/stores/scenery");
    await flushPromises();
    await wrapper.vm.$router.push("/stores/props");
    await flushPromises();

    expect(ticked(wrapper)).toEqual([]);
  });
});

describe("Removing the ticked images", () => {
  it("asks once, and keeps them all ticked on Cancel", async () => {
    const { wrapper, fetch } = await openProps();
    await tick(wrapper, "crown.jpg", "lantern.png");

    await chooseRemove(wrapper);
    expect(confirmDialog.confirmation()?.question).toBe("Remove 2 images? This can't be undone.");
    await confirmDialog.cancelConfirmation();

    expect(asked(fetch, (url) => url.includes("/images?"))).toEqual([]);
    expect(ticked(wrapper)).toEqual(["crown.jpg", "lantern.png"]);
  });

  it("removes each ticked image with its description once confirmed, and hides Remove", async () => {
    const { wrapper, held, described } = await openProps();
    await tick(wrapper, "crown.jpg", "lantern.png");

    await chooseRemove(wrapper);
    await confirmDialog.goAhead();

    expect(held.props).toEqual(["barrel.jpg", "throne.jpg"]);
    expect(described).toEqual({});
    expect(thumbnails(wrapper)).toEqual(["barrel.jpg", "throne.jpg"]);
    expect(removeButton(wrapper).exists()).toBe(false);
  });

  it("removes a retired image ticked", async () => {
    const { wrapper, held } = await openProps();
    await tick(wrapper, "throne.jpg");

    await chooseRemove(wrapper);
    await confirmDialog.goAhead();

    expect(held.props).not.toContain("throne.jpg");
    expect(thumbnails(wrapper)).not.toContain("throne.jpg");
  });

  it("shows the empty store once every image has gone", async () => {
    const { wrapper } = await openProps();
    await tick(wrapper, "barrel.jpg", "crown.jpg", "lantern.png", "throne.jpg");

    await chooseRemove(wrapper);
    await confirmDialog.goAhead();

    expect(wrapper.get("main [data-test=no-images]").text()).toBe(
      "The Props store has no images yet.",
    );
  });

  it("says which had been removed elsewhere, removes the rest, and catches up with the store", async () => {
    const { wrapper, held } = await openProps();
    await tick(wrapper, "crown.jpg", "lantern.png");
    // In another browser, since the page loaded: that one's gone, and someone added another.
    held.props = ["barrel.jpg", "crown.jpg", "throne.jpg", "wig.jpg"];

    await chooseRemove(wrapper);
    await confirmDialog.goAhead();

    expect(problem(wrapper)).toBe("lantern.png isn't there any more.");
    expect(thumbnails(wrapper)).toEqual(["barrel.jpg", "wig.jpg", "throne.jpg"]);
  });

  it("keeps ticked those it couldn't remove, saying how many", async () => {
    const { wrapper, fetch, held } = await openProps();
    await tick(wrapper, "crown.jpg", "lantern.png");
    // The connection drops after crown.jpg has gone.
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes("name=lantern.png")) throw new TypeError("Failed to fetch");
        return fetch(url, init);
      }),
    );

    await chooseRemove(wrapper);
    await confirmDialog.goAhead();

    expect(held.props).toEqual(["barrel.jpg", "lantern.png", "throne.jpg"]);
    expect(ticked(wrapper)).toEqual(["lantern.png"]);
    expect(problem(wrapper)).toBe("Couldn't remove 1 image. Try again.");
  });
});
