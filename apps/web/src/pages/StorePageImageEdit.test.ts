import { enableAutoUnmount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openAppAt } from "@/app.fixture.ts";
import { reduceMotion } from "@/composables/useImageViewer.fixture.ts";
import { downloadFrom } from "@/services/file-link.ts";
import { openProduction } from "@/services/production.ts";
import { signInAs } from "@/services/sign-in.fixture.ts";
import { useLocalSignIn } from "@/services/sign-in.ts";
import { linkTo, serveStores, thumbnails, view } from "@/services/stores-api.fixture.ts";

// A store's pencil opens a dialog of the image's name and description: these check the page
// saves both together, and refuses what it must.

// The browser's own new tabs and downloads, which happy-dom can't follow.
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

// The pencil's dialog, shared by describing and renaming.
const pencilFor = (wrapper: VueWrapper, name: string) => {
  const found = wrapper.findAll("main [data-test=image]").find((each) => each.text() === name);
  if (!found) throw new Error(`No thumbnail for ${name}`);
  return found.get<HTMLButtonElement>("[data-test=edit]");
};
const openDialog = () => document.querySelector<HTMLDialogElement>("dialog[open]");
const dialogLabel = () =>
  document.getElementById(openDialog()?.getAttribute("aria-labelledby") ?? "")?.textContent;
const field = () => {
  const found = openDialog()?.querySelector("textarea");
  if (!found) throw new Error("No Description field");
  return found;
};
const nameField = () => {
  const found = openDialog()?.querySelector("input");
  if (!found) throw new Error("No Name field");
  return found;
};
const shownDescription = () => document.querySelector(".pswp__description")?.textContent;
const saves = (fetch: ReturnType<typeof serveStores>) =>
  fetch.mock.calls.filter(([, init]) => init?.method === "PUT");

async function edit(wrapper: VueWrapper, name: string) {
  await pencilFor(wrapper, name).trigger("click");
  await flushPromises();
}

async function type(text: string, into: HTMLInputElement | HTMLTextAreaElement = field()) {
  into.value = text;
  into.dispatchEvent(new Event("input"));
  await flushPromises();
}

async function save() {
  openDialog()?.querySelector<HTMLButtonElement>("button[type=submit]")?.click();
  await flushPromises();
}

describe("Describing an image in a store", () => {
  // The Wardrobe store's cloak.jpg has no description, and crown.jpg has one.
  const wardrobe = () => ({ scenery: [], props: [], wardrobe: ["cloak.jpg", "crown.jpg"] });
  const crownDescribed = () => ({ "wardrobe/crown.jpg": "Gold, fits a child's head" });
  async function openWardrobe(
    permission = "wardrobe",
    described: Record<string, string> = crownDescribed(),
  ) {
    await signInAs([permission], "pat");
    const held = wardrobe();
    const fetch = serveStores({ held, described });
    const { wrapper } = await openAppAt("/stores/wardrobe");
    return { wrapper, fetch, held, described };
  }

  it("gives someone with Wardrobe a pencil on each thumbnail, and one in the viewer for the image it shows", async () => {
    const { wrapper } = await openWardrobe();

    expect(wrapper.findAll("main [data-test=image] [data-test=edit]")).toHaveLength(2);
    expect(pencilFor(wrapper, "cloak.jpg").attributes("aria-label")).toBe("Edit cloak.jpg");
    await view(wrapper, "crown.jpg");
    expect(document.querySelector(".pswp__button[aria-label='Edit crown.jpg']")).not.toBeNull();
  });

  it.each([["stage"], ["director"]])(
    "gives someone with only %s no pencil on a thumbnail or in the viewer",
    async (permission) => {
      const { wrapper } = await openWardrobe(permission);

      expect(wrapper.find("main [data-test=image] [data-test=edit]").exists()).toBe(false);
      await view(wrapper, "crown.jpg");
      expect(document.querySelector(".pswp__button--edit")).toBeNull();
    },
  );

  it("opens the image's details in a dialog named for it, with focus in its Name field", async () => {
    const { wrapper } = await openWardrobe();

    await edit(wrapper, "crown.jpg");

    expect(dialogLabel()).toBe("Edit crown.jpg");
    expect(field().value).toBe("Gold, fits a child's head");
    expect(document.activeElement).toBe(nameField());
  });

  it("opens the dialog from the viewer's pencil, for the image it shows", async () => {
    reduceMotion();
    const { wrapper } = await openWardrobe();
    await view(wrapper, "crown.jpg");

    document
      .querySelector<HTMLButtonElement>(".pswp__button[aria-label='Edit crown.jpg']")
      ?.click();

    await vi.waitFor(() => expect(dialogLabel()).toBe("Edit crown.jpg"));
    expect(document.activeElement).toBe(nameField());
  });

  it("keeps a saved description for everyone, closing the dialog with focus back on the pencil", async () => {
    const { wrapper, fetch, described } = await openWardrobe();
    await edit(wrapper, "cloak.jpg");

    await type("Red velvet, long, a few moth holes");
    await save();

    expect(saves(fetch).map(([url]) => url)).toEqual([
      "/api/stores/wardrobe/images?name=cloak.jpg",
    ]);
    expect(described["wardrobe/cloak.jpg"]).toBe("Red velvet, long, a few moth holes");
    expect(openDialog()).toBeNull();
    expect(document.activeElement).toBe(pencilFor(wrapper, "cloak.jpg").element);
    await view(wrapper, "cloak.jpg");
    expect(shownDescription()).toBe("Red velvet, long, a few moth holes");
  });

  it("keeps the other images' descriptions when one is saved", async () => {
    const { wrapper } = await openWardrobe();
    await edit(wrapper, "cloak.jpg");

    await type("Red velvet");
    await save();

    await view(wrapper, "crown.jpg");
    expect(shownDescription()).toBe("Gold, fits a child's head");
  });

  it("keeps the dialog open with what was typed when a save fails, saying so", async () => {
    const { wrapper, fetch } = await openWardrobe();
    const serve = fetch.getMockImplementation();
    fetch.mockImplementation(async (url, init) =>
      init?.method === "PUT"
        ? new Response(null, { status: 500 })
        : (serve?.(url, init) ?? new Response(null, { status: 500 })),
    );
    await edit(wrapper, "cloak.jpg");

    await type("Red velvet");
    await save();

    expect(dialogLabel()).toBe("Edit cloak.jpg");
    expect(field().value).toBe("Red velvet");
    expect(openDialog()?.querySelector("[role=alert]")?.textContent).toBe(
      "Couldn't save the changes. Try again.",
    );
  });

  it("waits on Escape while a save is on its way", async () => {
    const { wrapper, fetch } = await openWardrobe();
    const serve = fetch.getMockImplementation();
    fetch.mockImplementation((url, init) =>
      init?.method === "PUT"
        ? new Promise<Response>(() => {})
        : (serve?.(url, init) ?? Promise.resolve(new Response(null, { status: 500 }))),
    );
    await edit(wrapper, "cloak.jpg");
    await type("Red velvet");
    await save();

    openDialog()?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await flushPromises();

    expect(dialogLabel()).toBe("Edit cloak.jpg");
  });

  it.each([
    ["Cancel", () => openDialog()?.querySelector<HTMLButtonElement>("[data-test=cancel]")?.click()],
    ["Escape", () => openDialog()?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))],
  ])("changes nothing on %s, with focus back on the pencil", async (_way, cancel) => {
    const { wrapper, fetch } = await openWardrobe();
    await edit(wrapper, "crown.jpg");
    await type("Silver");

    cancel();
    await flushPromises();

    expect(openDialog()).toBeNull();
    expect(saves(fetch)).toEqual([]);
    expect(document.activeElement).toBe(pencilFor(wrapper, "crown.jpg").element);
    await edit(wrapper, "crown.jpg");
    expect(field().value).toBe("Gold, fits a child's head");
  });

  // That it's shown as text, never markup, is the viewer's own test.
  it("shows an image's description in the viewer under its name", async () => {
    const { wrapper } = await openWardrobe("director");

    await view(wrapper, "crown.jpg");

    expect(shownDescription()).toBe("Gold, fits a child's head");
  });

  it("removes a cleared description, so the viewer shows only the image's name", async () => {
    const { wrapper, described } = await openWardrobe();
    await edit(wrapper, "crown.jpg");

    await type("");
    await save();

    expect(described["wardrobe/crown.jpg"]).toBeUndefined();
    await view(wrapper, "crown.jpg");
    expect(shownDescription()).toBe("");
  });

  it("takes up to 300 characters, counting those left only near the limit", async () => {
    const { wrapper } = await openWardrobe();
    await edit(wrapper, "cloak.jpg");

    await type("a".repeat(250));
    const farFromLimit = openDialog()?.querySelector(".characters-left");
    await type("a".repeat(300));

    expect(field().getAttribute("maxlength")).toBe("300");
    expect(farFromLimit).toBeNull();
    expect(openDialog()?.querySelector(".characters-left")?.textContent?.trim()).toBe(
      "0 characters left",
    );
  });

  it("says an image removed elsewhere since the page loaded isn't there any more, and catches up", async () => {
    const { wrapper, held } = await openWardrobe();
    // Removed in another browser.
    held.wardrobe = ["crown.jpg"];
    await edit(wrapper, "cloak.jpg");

    await type("Red velvet");
    await save();

    expect(openDialog()).toBeNull();
    expect(wrapper.get("main [data-test=file-problem]").text()).toBe(
      "cloak.jpg isn't there any more.",
    );
    expect(thumbnails(wrapper)).toEqual(["crown.jpg"]);
    // On the pencil now in its place, as the next edit is one tap away.
    expect(document.activeElement).toBe(pencilFor(wrapper, "crown.jpg").element);
  });
});

describe("Renaming an image in a store", () => {
  // The Props store has IMG_4021.jpg, described "Wooden, painted gold", and treasure-chest.jpg.
  async function openProps() {
    await signInAs(["stage"], "pat");
    const held = { scenery: [], props: ["IMG_4021.jpg", "treasure-chest.jpg"], wardrobe: [] };
    const described = { "props/IMG_4021.jpg": "Wooden, painted gold" };
    const fetch = serveStores({ held, described });
    const { wrapper } = await openAppAt("/stores/props");
    await edit(wrapper, "IMG_4021.jpg");
    return { wrapper, fetch, held, described };
  }
  const nameError = () => openDialog()?.querySelector(".field-error")?.textContent;

  it("has the image's name, without its extension, beside it, above the Description", async () => {
    await openProps();

    const labels = [...(openDialog()?.querySelectorAll("label") ?? [])].map((l) => l.textContent);
    expect(labels).toEqual(["Name", "Description"]);
    expect(nameField().value).toBe("IMG_4021");
    expect(openDialog()?.querySelector("[data-test=extension]")?.textContent).toBe(".jpg");
  });

  it("renames the image for everyone, moving its thumbnail to its place in name order", async () => {
    const { wrapper, held } = await openProps();

    await type("wooden-sword", nameField());
    await save();

    expect(held.props).toEqual(["wooden-sword.jpg", "treasure-chest.jpg"]);
    expect(openDialog()).toBeNull();
    expect(thumbnails(wrapper)).toEqual(["treasure-chest.jpg", "wooden-sword.jpg"]);
    expect(document.activeElement).toBe(pencilFor(wrapper, "wooden-sword.jpg").element);
    vi.mocked(downloadFrom).mockReset();
    await view(wrapper, "wooden-sword.jpg");
    document
      .querySelector<HTMLButtonElement>('.pswp__button[aria-label="Download wooden-sword.jpg"]')
      ?.click();
    await flushPromises();
    expect(downloadFrom).toHaveBeenCalledWith(`${linkTo("wooden-sword.jpg")}&download`);
  });

  it("keeps the description with the image under its new name", async () => {
    const { wrapper, described } = await openProps();

    await type("wooden-sword", nameField());
    await save();

    expect(described).toEqual({ "props/wooden-sword.jpg": "Wooden, painted gold" });
    await view(wrapper, "wooden-sword.jpg");
    expect(shownDescription()).toBe("Wooden, painted gold");
  });

  it("keeps the image's extension, whatever the new name ends in", async () => {
    const { held } = await openProps();

    await type("wooden-sword.png", nameField());
    await save();

    expect(held.props).toContain("wooden-sword.png.jpg");
  });

  it("refuses a name already in the store, saying so on the Name field, with nothing changed", async () => {
    const { held, described } = await openProps();

    await type("treasure-chest", nameField());
    await save();

    expect(nameError()).toBe("treasure-chest.jpg is already in the store.");
    expect(nameField().getAttribute("aria-invalid")).toBe("true");
    expect(dialogLabel()).toBe("Edit IMG_4021.jpg");
    expect(held.props).toEqual(["IMG_4021.jpg", "treasure-chest.jpg"]);
    expect(described).toEqual({ "props/IMG_4021.jpg": "Wooden, painted gold" });
  });

  it("refuses an empty name, saying it's needed, without saving", async () => {
    const { fetch } = await openProps();

    await type("  ", nameField());
    await save();

    // Its wording is the util's test.
    expect(nameError()).toBeTruthy();
    expect(nameField().getAttribute("aria-invalid")).toBe("true");
    expect(dialogLabel()).toBe("Edit IMG_4021.jpg");
    expect(saves(fetch)).toEqual([]);
  });

  it("keeps the name when only the description changes", async () => {
    const { held, described } = await openProps();

    await type("Wooden, painted gold, chipped");
    await save();

    expect(held.props).toEqual(["IMG_4021.jpg", "treasure-chest.jpg"]);
    expect(described).toEqual({ "props/IMG_4021.jpg": "Wooden, painted gold, chipped" });
  });

  it("says an image renamed elsewhere since the page loaded isn't there any more, and catches up", async () => {
    const { wrapper, held } = await openProps();
    // Renamed in another browser.
    held.props = ["shield.jpg", "treasure-chest.jpg"];

    await type("wooden-sword", nameField());
    await save();

    expect(openDialog()).toBeNull();
    expect(wrapper.get("main [data-test=file-problem]").text()).toBe(
      "IMG_4021.jpg isn't there any more.",
    );
    expect(thumbnails(wrapper)).toEqual(["shield.jpg", "treasure-chest.jpg"]);
  });
});
