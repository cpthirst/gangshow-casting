import { enableAutoUnmount, flushPromises, type VueWrapper } from "@vue/test-utils";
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
import { reduceMotion } from "@/composables/useImageViewer.fixture.ts";
import { downloadFrom } from "@/services/file-link.ts";
import { openProduction } from "@/services/production.ts";
import { signInAs } from "@/services/sign-in.fixture.ts";
import { useLocalSignIn } from "@/services/sign-in.ts";
import { linkTo, serveStores, view } from "@/services/stores-api.fixture.ts";

// A store's Retire button opens a dialog of the day and the reason: these check the page keeps
// the image, greyed at the end of the grid, says why in the viewer, and restores it. How the
// grid and viewer show a retired image is their own tests'.

// The browser's own new tabs and downloads, which happy-dom can't follow.
vi.mock("@/services/file-link.ts", () => ({ openFileTab: vi.fn(), downloadFrom: vi.fn() }));

enableAutoUnmount(afterEach);
beforeEach(() => {
  useLocalSignIn();
  openProduction(undefined);
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-28T20:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

const SNAPPED = { on: "2026-11-03", reason: "Leg snapped at the 2026 get-out" };

/** The Props store's three images, throne.jpg described, any named in `retired` retired. */
async function openProps(permission = "stage", retired: string[] = []) {
  await signInAs([permission], "pat");
  const held = { scenery: [], props: ["barrel.jpg", "crown.jpg", "throne.jpg"], wardrobe: [] };
  const described = { "props/throne.jpg": "Painted wood, heavy" };
  const kept = Object.fromEntries(retired.map((name) => [`props/${name}`, SNAPPED]));
  const fetch = serveStores({ held, described, retired: kept });
  const { wrapper } = await openAppAt("/stores/props");
  return { wrapper, fetch, held };
}

const retireButton = (wrapper: VueWrapper, name: string) =>
  thumbnailOf(wrapper, name).get<HTMLButtonElement>("[data-test=retire]");
const reason = () => fieldLabelled("Reason");
const viewerButton = (label: string) =>
  document.querySelector<HTMLButtonElement>(`.pswp__button[aria-label='${label}']`);
/** Opens the viewer's info on the image shown. */
function openInfo(name: string) {
  const info = viewerButton(`Info on ${name}`);
  if (!info) throw new Error(`No info button for ${name}`);
  info.click();
}
const infoPanel = () => document.querySelector<HTMLElement>(".pswp__info");
const infoLines = () =>
  [...document.querySelectorAll(".pswp__info p")].map((line) => line.textContent);
const retirements = (fetch: ReturnType<typeof serveStores>) =>
  fetch.mock.calls.filter(([url]) => String(url).includes("/retirements"));

async function startRetiring(wrapper: VueWrapper, name: string) {
  await retireButton(wrapper, name).trigger("click");
  await flushPromises();
}

const type = (text: string) => typeInto(reason(), text);
const save = saveDialog;

async function retireThrone(wrapper: VueWrapper) {
  await startRetiring(wrapper, "throne.jpg");
  await type("Leg snapped at the 2026 get-out");
  await save();
}

describe("Retiring an image in a store", () => {
  it("gives someone with Stage a Retire button on each thumbnail, and one in the viewer", async () => {
    const { wrapper } = await openProps();

    expect(wrapper.findAll("main [data-test=retire]")).toHaveLength(3);
    expect(retireButton(wrapper, "throne.jpg").attributes("aria-label")).toBe("Retire throne.jpg");
    await view(wrapper, "throne.jpg");
    expect(viewerButton("Retire throne.jpg")?.hidden).toBe(false);
  });

  it("gives someone with only Director no Retire button on a thumbnail or in the viewer", async () => {
    const { wrapper } = await openProps("director");

    expect(wrapper.find("main [data-test=retire]").exists()).toBe(false);
    await view(wrapper, "throne.jpg");
    expect(document.querySelector(".pswp__button--retire")).toBeNull();
  });

  it("asks when and why in a dialog named for the image, the date today", async () => {
    const { wrapper } = await openProps();

    await startRetiring(wrapper, "throne.jpg");

    expect(dialogLabel()).toBe("Retire throne.jpg");
    expect(fieldLabelled("Date retired").value).toBe("2026-11-28");
    expect(fieldLabelled("Date retired").type).toBe("date");
    expect(reason().value).toBe("");
  });

  it("opens the dialog from the viewer's Retire, for the image it shows", async () => {
    reduceMotion();
    const { wrapper } = await openProps();
    await view(wrapper, "throne.jpg");

    viewerButton("Retire throne.jpg")?.click();

    await vi.waitFor(() => expect(dialogLabel()).toBe("Retire throne.jpg"));
  });

  it("keeps the image, greyed at the end of the grid, to open, view and download", async () => {
    const { wrapper, fetch } = await openProps();

    await retireThrone(wrapper);

    expect(retirements(fetch).map(([url, init]) => [url, init?.method, init?.body])).toEqual([
      [
        "/api/stores/props/retirements?name=throne.jpg",
        "PUT",
        JSON.stringify({ ...SNAPPED, on: "2026-11-28" }),
      ],
    ]);
    expect(openDialog()).toBeNull();
    expect(thumbnailOf(wrapper, "throne.jpg").classes()).toContain("thumb-retired");
    expect(document.activeElement).toBe(
      thumbnailOf(wrapper, "throne.jpg").get(".thumb-open").element,
    );
    await view(wrapper, "throne.jpg");
    viewerButton("Download throne.jpg")?.click();
    await vi.waitFor(() =>
      expect(downloadFrom).toHaveBeenCalledWith(`${linkTo("throne.jpg")}&download`),
    );
  });

  it("needs a reason, keeping the dialog open and saying so", async () => {
    const { wrapper, fetch } = await openProps();
    await startRetiring(wrapper, "throne.jpg");

    await type("   ");
    await save();

    expect(dialogLabel()).toBe("Retire throne.jpg");
    expect(retirements(fetch)).toEqual([]);
    // Its wording is the util's test's.
    const error = document.getElementById(reason().getAttribute("aria-describedby") ?? "");
    expect(error?.classList).toContain("field-error");
    expect(error?.textContent).not.toBe("");
    expect(reason().getAttribute("aria-invalid")).toBe("true");
  });

  it("takes a reason of up to 300 characters, counting those left only near the limit", async () => {
    const { wrapper } = await openProps();
    await startRetiring(wrapper, "throne.jpg");

    await type("a".repeat(250));
    const farFromLimit = openDialog()?.querySelector(".characters-left");
    await type("a".repeat(300));

    expect(reason().getAttribute("maxlength")).toBe("300");
    expect(farFromLimit).toBeNull();
    expect(openDialog()?.querySelector(".characters-left")?.textContent?.trim()).toBe(
      "0 characters left",
    );
  });

  it("changes nothing on Cancel, with focus back on the Retire button", async () => {
    const { wrapper, fetch } = await openProps();
    await startRetiring(wrapper, "throne.jpg");
    await type("Leg snapped");

    openDialog()?.querySelector<HTMLButtonElement>("[data-test=cancel]")?.click();
    await flushPromises();

    expect(openDialog()).toBeNull();
    expect(retirements(fetch)).toEqual([]);
    expect(thumbnailOf(wrapper, "throne.jpg").classes()).not.toContain("thumb-retired");
    expect(document.activeElement).toBe(retireButton(wrapper, "throne.jpg").element);
  });

  it("shows retired images after the rest, in name order", async () => {
    const { wrapper } = await openProps("stage", ["barrel.jpg", "throne.jpg"]);

    expect(thumbnails(wrapper)).toEqual(["crown.jpg", "barrel.jpg", "throne.jpg"]);
    const retired = wrapper.findAll("main .thumb-retired [data-test=name]");
    expect(retired.map((name) => name.text())).toEqual(["barrel.jpg", "throne.jpg"]);
  });

  it("says when and why in the viewer's info, for anyone signed in", async () => {
    const { wrapper } = await openProps("director", ["throne.jpg"]);
    await view(wrapper, "throne.jpg");

    openInfo("throne.jpg");

    expect(infoPanel()?.hidden).toBe(false);
    expect(infoLines()).toEqual(["Retired 3 November 2026", "Leg snapped at the 2026 get-out"]);
    expect(document.querySelector(".pswp__info button")).toBeNull();
  });

  it("has no info button for an image in store", async () => {
    const { wrapper } = await openProps("director", ["throne.jpg"]);

    await view(wrapper, "crown.jpg");

    expect(viewerButton("Info on crown.jpg")?.hidden).toBe(true);
  });

  it("says an image deleted elsewhere since the page loaded isn't there any more, and catches up", async () => {
    const { wrapper, held } = await openProps();
    // Deleted in another browser.
    held.props = ["barrel.jpg", "crown.jpg"];

    await retireThrone(wrapper);

    expect(openDialog()).toBeNull();
    expect(wrapper.get("main [data-test=file-problem]").text()).toBe(
      "throne.jpg isn't there any more.",
    );
    expect(thumbnails(wrapper)).toEqual(["barrel.jpg", "crown.jpg"]);
  });
});

describe("Restoring a retired image", () => {
  async function restoreFromViewer(wrapper: VueWrapper) {
    reduceMotion();
    await view(wrapper, "throne.jpg");
    openInfo("throne.jpg");
    document.querySelector<HTMLButtonElement>(".pswp__info button")?.click();
    await vi.waitFor(() => expect(confirmDialog.confirmation()).toBeDefined());
  }

  it("asks first, then puts it back among the others in name order, with no date or reason", async () => {
    const { wrapper, fetch } = await openProps("stage", ["throne.jpg"]);

    await restoreFromViewer(wrapper);
    expect(confirmDialog.confirmation()).toEqual({
      question: "Restore throne.jpg to the store?",
      buttons: ["Restore image", "Cancel"],
    });
    await confirmDialog.goAhead();

    expect(retirements(fetch).map(([url, init]) => [url, init?.method])).toEqual([
      ["/api/stores/props/retirements?name=throne.jpg", "DELETE"],
    ]);
    expect(thumbnails(wrapper)).toEqual(["barrel.jpg", "crown.jpg", "throne.jpg"]);
    expect(wrapper.find("main .thumb-retired").exists()).toBe(false);
    expect(document.activeElement).toBe(
      thumbnailOf(wrapper, "throne.jpg").get(".thumb-open").element,
    );
  });

  it("keeps it retired when cancelled", async () => {
    const { wrapper, fetch } = await openProps("stage", ["throne.jpg"]);

    await restoreFromViewer(wrapper);
    await confirmDialog.cancelConfirmation();

    expect(retirements(fetch)).toEqual([]);
    expect(thumbnailOf(wrapper, "throne.jpg").classes()).toContain("thumb-retired");
  });

  it("gives someone with only Director no Restore in the info", async () => {
    const { wrapper } = await openProps("director", ["throne.jpg"]);
    await view(wrapper, "throne.jpg");

    openInfo("throne.jpg");

    expect(infoPanel()?.hidden).toBe(false);
    expect(document.querySelector(".pswp__info button")).toBeNull();
  });
});

describe("Deleting a retired image", () => {
  it("takes it from the store, with its date and reason", async () => {
    const { wrapper } = await openProps("stage", ["throne.jpg"]);

    await thumbnailOf(wrapper, "throne.jpg").get("[data-test=delete]").trigger("click");
    await confirmDialog.goAhead();

    expect(thumbnails(wrapper)).toEqual(["barrel.jpg", "crown.jpg"]);
  });
});
