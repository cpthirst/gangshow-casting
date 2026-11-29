import type { StoreImageRetirement } from "@app/shared";
import {
  type DOMWrapper,
  enableAutoUnmount,
  flushPromises,
  type VueWrapper,
} from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openAppAt } from "@/app.fixture.ts";
import * as confirmDialog from "@/components/common/ConfirmDialog.fixture.ts";
import {
  dialogLabel,
  fieldLabelled,
  openDialog,
  saveDialog,
  typeInto,
} from "@/components/production/FormDialog.fixture.ts";
import { thumbnailOf, thumbnails } from "@/components/production/ImageGrid.fixture.ts";
import { openProduction } from "@/services/production.ts";
import { signInAs } from "@/services/sign-in.fixture.ts";
import { useLocalSignIn } from "@/services/sign-in.ts";
import { problem, searchFor, serveStores, tick, ticked } from "@/services/stores-api.fixture.ts";

// A store's Select all and Clear selection beside the search, and retiring the ticked images
// at once (stores FR36). Ticking itself and removing many have tests of their own, in
// StorePageRemoveMany.test.ts; the retire dialog's fields and limits in StorePageRetire.test.ts.

vi.mock("@/services/file-link.ts", () => ({ openFileTab: vi.fn(), downloadFrom: vi.fn() }));

enableAutoUnmount(afterEach);
beforeEach(() => {
  useLocalSignIn();
  openProduction(undefined);
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-29T10:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

const SNAPPED = { on: "2026-11-03", reason: "Leg snapped at the 2026 get-out" };

/** The Props store's four images, throne.jpg retired, for someone with Stage, who may change
 *  it, unless another permission is given. */
async function openProps(permission = "stage") {
  await signInAs([permission], "pat");
  const held = {
    scenery: [],
    props: ["barrel.jpg", "crown.jpg", "lantern.png", "throne.jpg"],
    wardrobe: [],
  };
  const retired: Record<string, StoreImageRetirement> = { "props/throne.jpg": SNAPPED };
  const fetch = serveStores({ held, retired });
  const { wrapper } = await openAppAt("/stores/props");
  return { wrapper, fetch, held, retired };
}

const BAR_BUTTONS = "main form[role=search] button";
/** What a button says, or its name if it's an icon. */
const named = (button: DOMWrapper<Element>) => button.attributes("aria-label") ?? button.text();
/** The page's buttons in the search bar and the selection bar, apart from the search's Clear,
 *  by what they say. */
const actions = (wrapper: VueWrapper) =>
  wrapper
    .findAll(`${BAR_BUTTONS}:not([data-test=clear-filters]), main .selection-bar button`)
    .map(named);
async function choose(wrapper: VueWrapper, label: string) {
  const button = wrapper
    .findAll(`${BAR_BUTTONS}, main .selection-bar button`)
    .find((each) => named(each) === label);
  if (!button) throw new Error(`No ${label} button`);
  await button.trigger("click");
  await flushPromises();
}
const retireMany = (wrapper: VueWrapper) =>
  wrapper.find("main .selection-bar button[data-test=retire-selected]");
const greyed = (wrapper: VueWrapper) =>
  thumbnails(wrapper).filter((name) => thumbnailOf(wrapper, name).classes("thumb-retired"));

describe("Select all and Clear selection", () => {
  it("offers Select all beside the search, and nothing else, until something's ticked", async () => {
    const { wrapper } = await openProps();

    expect(actions(wrapper)).toEqual(["Select all"]);
  });

  it("offers neither to someone who may not change the store", async () => {
    const { wrapper } = await openProps("director");

    expect(actions(wrapper)).toEqual([]);
  });

  it("ticks every image shown, retired ones too, with Select all", async () => {
    const { wrapper } = await openProps();

    await choose(wrapper, "Select all");

    expect(ticked(wrapper)).toEqual(["barrel.jpg", "crown.jpg", "lantern.png", "throne.jpg"]);
    expect(actions(wrapper)).toEqual(["Clear selection", "Retire 3 props", "Remove 4 props"]);
  });

  it("ticks only what a search shows", async () => {
    const { wrapper } = await openProps();
    await searchFor(wrapper, "crown");

    await choose(wrapper, "Select all");
    await searchFor(wrapper, "");

    expect(ticked(wrapper)).toEqual(["crown.jpg"]);
  });

  it("offers Select all while anything shown is unticked", async () => {
    const { wrapper } = await openProps();

    await tick(wrapper, "crown.jpg");

    expect(actions(wrapper).slice(0, 2)).toEqual(["Select all", "Clear selection"]);
  });

  it("gathers Clear selection, Retire and Remove into a bar for what's ticked, only while any are", async () => {
    const { wrapper } = await openProps();
    expect(wrapper.find("main .selection-bar").exists()).toBe(false);

    await tick(wrapper, "crown.jpg", "lantern.png");

    const bar = wrapper.get("main .selection-bar");
    expect(bar.attributes("aria-label")).toBe("2 props selected");
    expect(bar.findAll("button").map(named)).toEqual([
      "Clear selection",
      "Retire 2 props",
      "Remove 2 props",
    ]);
  });

  it("unticks everything with Clear selection", async () => {
    const { wrapper } = await openProps();
    await choose(wrapper, "Select all");

    await choose(wrapper, "Clear selection");

    expect(ticked(wrapper)).toEqual([]);
    expect(actions(wrapper)).toEqual(["Select all"]);
  });

  it("keeps focus on the bar, each button handing it to the one that takes its place", async () => {
    const { wrapper } = await openProps();

    await choose(wrapper, "Select all");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Clear selection");

    await choose(wrapper, "Clear selection");
    expect(document.activeElement?.textContent?.trim()).toBe("Select all");
  });

  it("removes every image from Select all", async () => {
    const { wrapper } = await openProps();
    await choose(wrapper, "Select all");

    await choose(wrapper, "Remove 4 props");
    await confirmDialog.goAhead();

    expect(wrapper.get("main [data-test=no-images]").text()).toBe(
      "The Props store has no images yet.",
    );
  });
});

describe("Retiring the ticked images", () => {
  it("counts only the ticked images still in store", async () => {
    const { wrapper } = await openProps();

    await tick(wrapper, "throne.jpg");
    expect(retireMany(wrapper).exists()).toBe(false);
    expect(actions(wrapper)).toContain("Remove 1 prop");

    await tick(wrapper, "crown.jpg");
    expect(retireMany(wrapper).text()).toBe("Retire 1 prop");
  });

  it.each([
    ["scenery", "castle-backdrop.png", "Retire 1 set", "Remove 1 set"],
    ["wardrobe", "gold-sash.jpg", "Retire 1 costume", "Remove 1 costume"],
  ])("counts the %s store's images in its own word", async (store, image, retire, remove) => {
    await signInAs(["stage", "wardrobe"], "pat");
    serveStores({ held: { scenery: [], props: [], wardrobe: [], [store]: [image] } });
    const { wrapper } = await openAppAt(`/stores/${store}`);

    await tick(wrapper, image);

    expect(actions(wrapper).slice(-2)).toEqual([retire, remove]);
  });

  it("asks once, when and why, headed with the count", async () => {
    const { wrapper } = await openProps();
    await tick(wrapper, "crown.jpg", "lantern.png");

    await choose(wrapper, "Retire 2 props");

    expect(dialogLabel()).toBe("Retire 2 props");
    expect(fieldLabelled("Date retired").value).toBe("2026-11-29");
    expect(fieldLabelled("Reason").value).toBe("");
  });

  it("retires every ticked image in store with the date and reason, and unticks them", async () => {
    const { wrapper, retired } = await openProps();
    await tick(wrapper, "crown.jpg", "lantern.png");
    await choose(wrapper, "Retire 2 props");

    await typeInto(fieldLabelled("Reason"), "Replaced for the 2027 show");
    await saveDialog();

    const replaced = { on: "2026-11-29", reason: "Replaced for the 2027 show" };
    expect(retired).toEqual({
      "props/crown.jpg": replaced,
      "props/lantern.png": replaced,
      "props/throne.jpg": SNAPPED,
    });
    expect(openDialog()).toBeNull();
    expect(thumbnails(wrapper)).toEqual(["barrel.jpg", "crown.jpg", "lantern.png", "throne.jpg"]);
    expect(greyed(wrapper)).toEqual(["crown.jpg", "lantern.png", "throne.jpg"]);
    expect(ticked(wrapper)).toEqual([]);
    expect(document.activeElement?.textContent?.trim()).toBe("Select all");
  });

  it("retires nothing on Cancel, keeping the ticks and giving focus back to Retire", async () => {
    const { wrapper, retired } = await openProps();
    await tick(wrapper, "crown.jpg", "lantern.png");
    await choose(wrapper, "Retire 2 props");

    openDialog()?.querySelector<HTMLButtonElement>("[data-test=cancel]")?.click();
    await flushPromises();

    expect(openDialog()).toBeNull();

    expect(Object.keys(retired)).toEqual(["props/throne.jpg"]);
    expect(ticked(wrapper)).toEqual(["crown.jpg", "lantern.png"]);
    expect(document.activeElement).toBe(retireMany(wrapper).element);
  });

  it("needs a reason, retiring nothing without one", async () => {
    const { wrapper, fetch } = await openProps();
    await tick(wrapper, "crown.jpg", "lantern.png");
    await choose(wrapper, "Retire 2 props");

    await saveDialog();

    expect(openDialog()?.textContent).toContain("Enter a reason");
    expect(fetch.mock.calls.filter(([, init]) => init?.method === "PUT")).toEqual([]);
  });

  it("keeps ticked those it couldn't retire, saying how many", async () => {
    const { wrapper, fetch, retired } = await openProps();
    await tick(wrapper, "crown.jpg", "lantern.png");
    // The connection drops after crown.jpg is done.
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes("retirements?name=lantern.png")) throw new TypeError("Failed to fetch");
        return fetch(url, init);
      }),
    );
    await choose(wrapper, "Retire 2 props");

    await typeInto(fieldLabelled("Reason"), "Replaced for the 2027 show");
    await saveDialog();

    expect(Object.keys(retired)).toEqual(["props/throne.jpg", "props/crown.jpg"]);
    expect(ticked(wrapper)).toEqual(["lantern.png"]);
    expect(problem(wrapper)).toBe("Couldn't retire 1 prop. Try again.");
  });

  it("says which had been removed elsewhere, retires the rest, and catches up with the store", async () => {
    const { wrapper, held, retired } = await openProps();
    await tick(wrapper, "crown.jpg", "lantern.png");
    // In another browser, since the page loaded.
    held.props = ["barrel.jpg", "crown.jpg", "throne.jpg"];
    await choose(wrapper, "Retire 2 props");

    await typeInto(fieldLabelled("Reason"), "Replaced for the 2027 show");
    await saveDialog();

    expect(Object.keys(retired)).toEqual(["props/throne.jpg", "props/crown.jpg"]);
    expect(problem(wrapper)).toBe("lantern.png isn't there any more.");
    expect(thumbnails(wrapper)).toEqual(["barrel.jpg", "crown.jpg", "throne.jpg"]);
  });
});
