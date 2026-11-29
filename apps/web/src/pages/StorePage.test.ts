import { galleryImageExtensions, storeIds, stores } from "@app/shared";
import { enableAutoUnmount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openAppAt } from "@/app.fixture.ts";
import * as confirmDialog from "@/components/common/ConfirmDialog.fixture.ts";
import { thumbnailOf, thumbnails } from "@/components/production/ImageGrid.fixture.ts";
import { downloadFrom } from "@/services/file-link.ts";
import { aFile, chooseFiles } from "@/services/file-upload.fixture.ts";
import { openProduction, openProductionYear } from "@/services/production.ts";
import { signInAs } from "@/services/sign-in.fixture.ts";
import { useLocalSignIn } from "@/services/sign-in.ts";
import {
  asked,
  linkTo,
  STORAGE,
  serveStores,
  shownName,
  twoInScenery,
  viewThrone,
} from "@/services/stores-api.fixture.ts";
import { helpFor } from "@/utils/help.ts";

// The grid and viewer have tests of their own: these check a store's page is wired to them,
// and stands apart from every production.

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

describe("The stores", () => {
  it("open the store chosen under Stores, marked as the current page", async () => {
    serveStores();
    const { wrapper } = await openAppAt("/");

    const scenery = wrapper
      .findAll("#menu-stores-pages a")
      .find((link) => link.text() === "Scenery");
    await scenery?.trigger("click");
    await flushPromises();

    expect(wrapper.get("main h1").text()).toBe("Scenery stores");
    expect(scenery?.attributes("aria-current")).toBe("page");
    expect(wrapper.get("#menu-stores").classes()).toContain("holds-current");
  });
});

describe("A store's page", () => {
  it.each([
    [["tech"], true],
    [["stage"], false],
  ])("marks the Scenery store View only for %j: %s", async (groups, viewOnly) => {
    await signInAs(groups);
    serveStores();
    const { wrapper } = await openAppAt("/stores/scenery");

    expect(wrapper.find("main [data-test=view-only]").exists()).toBe(viewOnly);
  });

  it("has a help button that opens the store page's help", async () => {
    serveStores();
    const { wrapper } = await openAppAt("/stores/props");

    await wrapper.get("main button.help-button").trigger("click");

    const names = wrapper.findAll("dialog [data-test=help-name]").map((name) => name.text());
    expect(names).toEqual(helpFor("store").lines.map(({ name }) => name));
  });

  it("shows the store's images as thumbnails in name order, each named beneath, from one request", async () => {
    const fetch = serveStores();
    const { wrapper } = await openAppAt("/stores/scenery");

    expect(thumbnails(wrapper)).toEqual(["castle-backdrop.png", "throne.jpg"]);
    expect(
      wrapper.findAll("main [data-test=image] img").map((img) => img.attributes("src")),
    ).toEqual([linkTo("castle-backdrop.png"), linkTo("throne.jpg")]);
    expect(asked(fetch, (url) => url.startsWith("/api/stores/"))).toEqual([
      "/api/stores/scenery/image-links",
    ]);
  });

  it("opens a chosen thumbnail in the viewer, which moves through the store's images", async () => {
    serveStores();
    const { wrapper } = await openAppAt("/stores/scenery");

    await viewThrone(wrapper);
    document.querySelector<HTMLButtonElement>(".pswp__button[aria-label=Previous]")?.click();

    expect(shownName()).toBe("castle-backdrop.png");
  });

  it("downloads the image shown from the viewer, through a link asked for then", async () => {
    vi.mocked(downloadFrom).mockReset();
    const fetch = serveStores();
    const { wrapper } = await openAppAt("/stores/scenery");
    await viewThrone(wrapper);

    document
      .querySelector<HTMLButtonElement>('.pswp__button[aria-label="Download throne.jpg"]')
      ?.click();
    await flushPromises();

    expect(asked(fetch, (url) => url.includes("/image-link?"))).toEqual([
      "/api/stores/scenery/image-link?name=throne.jpg&download=true",
    ]);
    expect(downloadFrom).toHaveBeenCalledWith(`${linkTo("throne.jpg")}&download`);
  });

  it("says a store with no images has none yet, with no grid", async () => {
    serveStores();
    const { wrapper } = await openAppAt("/stores/props");

    expect(wrapper.find("main .thumb-grid").exists()).toBe(false);
    expect(wrapper.get("main [data-test=no-images]").text()).toBe(
      "The Props store has no images yet.",
    );
  });

  it("is the same whichever production is chosen", async () => {
    const fetch = serveStores();
    openProduction("2026");
    const { wrapper } = await openAppAt("/stores/scenery");

    await wrapper.get("[data-test=production-switch] select").setValue("2027");
    await wrapper.get("[data-test=production-switch]").trigger("submit");
    await flushPromises();

    expect(openProductionYear()).toBe("2027");
    expect(thumbnails(wrapper)).toEqual(["castle-backdrop.png", "throne.jpg"]);
    expect(new Set(asked(fetch, (url) => url.startsWith("/api/stores/")))).toEqual(
      new Set(["/api/stores/scenery/image-links"]),
    );
  });

  it("shows the newest store asked for, even if an earlier one answers after it", async () => {
    let answerScenery = () => {};
    const fetch = serveStores();
    const serve = fetch.getMockImplementation();
    fetch.mockImplementation(async (url, init) => {
      const answer = serve?.(url, init) ?? Promise.reject(new Error("no stand-in"));
      if (url !== "/api/stores/scenery/image-links") return answer;
      await new Promise<void>((done) => {
        answerScenery = done;
      });
      return answer;
    });
    const { wrapper, router } = await openAppAt("/stores/scenery");

    await router.push("/stores/props");
    await flushPromises();
    answerScenery();
    await flushPromises();

    expect(wrapper.get("main h1").text()).toBe("Props stores");
    expect(wrapper.find("main .thumb-grid").exists()).toBe(false);
  });

  it("says so when the store's images won't load", async () => {
    serveStores({ failing: "wardrobe" });
    const { wrapper } = await openAppAt("/stores/wardrobe");

    expect(wrapper.get("main [role=alert]").text()).toBe("Couldn't load the store's images.");
  });

  it("says an image deleted since the page loaded isn't there, and catches up with storage", async () => {
    const fetch = serveStores({ gone: "throne.jpg" });
    const { wrapper } = await openAppAt("/stores/scenery");
    await viewThrone(wrapper);

    document
      .querySelector<HTMLButtonElement>('.pswp__button[aria-label="Download throne.jpg"]')
      ?.click();
    await flushPromises();

    expect(wrapper.get("main [data-test=file-problem]").text()).toBe(
      "throne.jpg isn't there any more.",
    );
    expect(asked(fetch, (url) => url.endsWith("/image-links"))).toHaveLength(2);
  });

  it("records a visit to the store's page", async () => {
    const fetch = serveStores();
    await openAppAt("/stores/wardrobe");

    const visits = fetch.mock.calls.flatMap(([url, init]) =>
      url === "/api/usage" ? [JSON.parse(String(init?.body))] : [],
    );
    expect(visits).toContainEqual({ event: "page", page: "wardrobe-stores" });
  });

  it("is the app's not-found page for a department with no store", async () => {
    serveStores();
    const { wrapper } = await openAppAt("/stores/sfx");

    expect(wrapper.get("main h1").text()).toBe("Page not found");
  });
});

describe("Adding an image to a store", () => {
  const throneOnly = () => ({ scenery: ["throne.jpg"], props: [], wardrobe: [] });
  const uploadArea = (wrapper: VueWrapper) => wrapper.find("main [data-test=upload-area]");
  const uploadsAsked = (fetch: ReturnType<typeof serveStores>) =>
    fetch.mock.calls.filter(([url]) => url.endsWith("/uploads"));

  it("uploads an image someone with Stage adds to the Scenery store, which joins the grid in name order", async () => {
    await signInAs(["stage"], "pat");
    const held = throneOnly();
    const fetch = serveStores({ held });
    const { wrapper } = await openAppAt("/stores/scenery");

    await chooseFiles(wrapper, aFile("castle-backdrop.png", 2_400_000));

    const [[url, init] = []] = uploadsAsked(fetch);
    expect(url).toBe("/api/stores/scenery/uploads");
    // Its file's name, and nothing to describe it (stores FR12).
    expect(JSON.parse(String(init?.body))).toEqual({
      name: "castle-backdrop.png",
      size: 2_400_000,
    });
    expect(held.scenery).toContain("castle-backdrop.png");
    expect(thumbnails(wrapper)).toEqual(["castle-backdrop.png", "throne.jpg"]);
  });

  it("uploads every image someone with Wardrobe chooses at once, which join the grid in name order", async () => {
    await signInAs(["wardrobe"], "pat");
    const held = { scenery: [], props: [], wardrobe: [] };
    serveStores({ held });
    const { wrapper } = await openAppAt("/stores/wardrobe");

    await chooseFiles(wrapper, aFile("tunic.jpg"), aFile("cloak.jpg"), aFile("crown.jpg"));

    expect(held.wardrobe.toSorted()).toEqual(["cloak.jpg", "crown.jpg", "tunic.jpg"]);
    expect(thumbnails(wrapper)).toEqual(["cloak.jpg", "crown.jpg", "tunic.jpg"]);
  });

  it("shows each image of a batch in the grid as it finishes, before the rest", async () => {
    await signInAs(["wardrobe"], "pat");
    const fetch = serveStores({ held: { scenery: [], props: [], wardrobe: [] } });
    // File storage holds crown.jpg back until the test lets it go.
    let releaseCrown = () => {};
    const serve = fetch.getMockImplementation();
    fetch.mockImplementation(async (url, init) => {
      const body = init?.body;
      if (url === STORAGE && body instanceof FormData && body.get("key") === "wardrobe/crown.jpg") {
        await new Promise<void>((resolve) => {
          releaseCrown = resolve;
        });
      }
      return serve?.(url, init) ?? new Response(null, { status: 500 });
    });
    const { wrapper } = await openAppAt("/stores/wardrobe");

    await chooseFiles(wrapper, aFile("cloak.jpg"), aFile("crown.jpg"));

    expect(thumbnails(wrapper)).toEqual(["cloak.jpg"]);
    releaseCrown();
    await flushPromises();
    expect(thumbnails(wrapper)).toEqual(["cloak.jpg", "crown.jpg"]);
  });

  it("shows an image just added in the viewer under its name", async () => {
    await signInAs(["stage"], "pat");
    serveStores({ held: throneOnly() });
    const { wrapper } = await openAppAt("/stores/scenery");
    await chooseFiles(wrapper, aFile("castle-backdrop.png"));

    await thumbnailOf(wrapper, "castle-backdrop.png").get(".thumb-open").trigger("click");

    await vi.waitFor(() => expect(shownName()).toBe("castle-backdrop.png"));
  });

  it.each([
    ["stage", "props", "wardrobe"],
    ["wardrobe", "wardrobe", "props"],
  ])(
    "shows someone with %s the upload area on the %s store, and not on the %s store",
    async (permission, own, other) => {
      await signInAs([permission], "pat");
      serveStores();
      const { wrapper, router } = await openAppAt(`/stores/${own}`);
      const onOwn = uploadArea(wrapper).exists();

      await router.push(`/stores/${other}`);
      await flushPromises();

      expect([onOwn, uploadArea(wrapper).exists()]).toEqual([true, false]);
    },
  );

  it("shows an admin the upload area on every store, each with its rule against photos of cast members", async () => {
    serveStores();
    const { wrapper, router } = await openAppAt("/stores/scenery");

    const rules = [];
    for (const store of storeIds) {
      await router.push(`/stores/${store}`);
      await flushPromises();
      rules.push(uploadArea(wrapper).find(".upload-rule").text());
    }

    // The wording itself is pinned once, in the shared list's tests.
    expect(rules).toEqual(storeIds.map((store) => stores[store].uploadRule));
  });

  it.each([["director"], ["tech"]])(
    "shows someone with only %s no upload area on the Scenery store",
    async (permission) => {
      await signInAs([permission], "dee");
      serveStores();
      const { wrapper } = await openAppAt("/stores/scenery");

      expect(thumbnails(wrapper)).toEqual(["castle-backdrop.png", "throne.jpg"]);
      expect(uploadArea(wrapper).exists()).toBe(false);
    },
  );

  it("suggests only images in the file picker", async () => {
    serveStores();
    const { wrapper } = await openAppAt("/stores/scenery");

    expect(wrapper.get("main [data-test=upload-input]").attributes("accept")).toBe(
      galleryImageExtensions.join(","),
    );
  });

  it("doesn't upload a file that isn't an image the store keeps, saying so", async () => {
    await signInAs(["stage"], "pat");
    const fetch = serveStores({ held: throneOnly() });
    const { wrapper } = await openAppAt("/stores/scenery");

    await chooseFiles(wrapper, aFile("build-list.pdf"));

    expect(uploadsAsked(fetch)).toEqual([]);
    expect(wrapper.get("main [data-test=file-problem]").text()).toBe(
      "build-list.pdf isn't an image the store keeps, so it wasn't uploaded.",
    );
  });

  it("doesn't upload an image over 100 MB, saying so", async () => {
    await signInAs(["stage"], "pat");
    const fetch = serveStores({ held: throneOnly() });
    const { wrapper } = await openAppAt("/stores/scenery");

    await chooseFiles(wrapper, aFile("castle.jpg", 120_000_000));

    expect(uploadsAsked(fetch)).toEqual([]);
    expect(wrapper.get("main [data-test=file-problem]").text()).toBe(
      "castle.jpg is over 100 MB, so it wasn't uploaded.",
    );
  });

  it("asks before replacing an image of a name the store already has", async () => {
    await signInAs(["stage"], "pat");
    const fetch = serveStores({ held: throneOnly() });
    const { wrapper } = await openAppAt("/stores/scenery");

    await chooseFiles(wrapper, aFile("throne.jpg"));
    const question = confirmDialog.confirmation()?.question;
    await confirmDialog.goAhead();

    expect(question).toBe("Replace throne.jpg? The old copy can't be brought back.");
    const [[, init] = []] = uploadsAsked(fetch);
    expect(JSON.parse(String(init?.body))).toMatchObject({ name: "throne.jpg", replace: true });
  });
});

describe("Removing an image from a store", () => {
  const trashFor = (wrapper: VueWrapper, name: string) =>
    thumbnailOf(wrapper, name).get("[data-test=delete]");
  const removals = (fetch: ReturnType<typeof serveStores>) =>
    fetch.mock.calls.filter(([, init]) => init?.method === "DELETE").map(([url]) => url);

  async function chooseTrash(wrapper: VueWrapper, name: string) {
    await trashFor(wrapper, name).trigger("click");
    await flushPromises();
  }

  it("gives someone with Stage a trash icon on each thumbnail of the Scenery store", async () => {
    await signInAs(["stage"], "pat");
    serveStores();
    const { wrapper } = await openAppAt("/stores/scenery");

    expect(wrapper.findAll("main [data-test=image] [data-test=delete]")).toHaveLength(2);
    expect(trashFor(wrapper, "throne.jpg").attributes("aria-label")).toBe("Remove throne.jpg");
  });

  it.each([["wardrobe"], ["director"]])(
    "gives someone with only %s no trash icon on the Scenery store",
    async (permission) => {
      await signInAs([permission], "dee");
      serveStores();
      const { wrapper } = await openAppAt("/stores/scenery");

      expect(thumbnails(wrapper)).toEqual(["castle-backdrop.png", "throne.jpg"]);
      expect(wrapper.find("main [data-test=image] [data-test=delete]").exists()).toBe(false);
    },
  );

  it("asks first, and keeps the image when cancelled", async () => {
    await signInAs(["stage"], "pat");
    const fetch = serveStores();
    const { wrapper } = await openAppAt("/stores/scenery");

    await chooseTrash(wrapper, "throne.jpg");
    expect(confirmDialog.confirmation()).toEqual({
      question: "Remove throne.jpg? This can't be undone.",
      buttons: ["Remove file", "Cancel"],
    });
    await confirmDialog.cancelConfirmation();

    expect(thumbnails(wrapper)).toEqual(["castle-backdrop.png", "throne.jpg"]);
    expect(removals(fetch)).toEqual([]);
  });

  it("deletes the image once confirmed, keeping the others", async () => {
    await signInAs(["stage"], "pat");
    const held = twoInScenery();
    const fetch = serveStores({ held });
    const { wrapper } = await openAppAt("/stores/scenery");

    await chooseTrash(wrapper, "throne.jpg");
    await confirmDialog.goAhead();

    expect(removals(fetch)).toEqual(["/api/stores/scenery/images?name=throne.jpg"]);
    expect(held.scenery).toEqual(["castle-backdrop.png"]);
    expect(thumbnails(wrapper)).toEqual(["castle-backdrop.png"]);
  });

  it("says the store has no images yet once its last one goes", async () => {
    await signInAs(["stage"], "pat");
    serveStores({ held: { scenery: ["throne.jpg"], props: [], wardrobe: [] } });
    const { wrapper } = await openAppAt("/stores/scenery");

    await chooseTrash(wrapper, "throne.jpg");
    await confirmDialog.goAhead();

    expect(wrapper.find("main .thumb-grid").exists()).toBe(false);
    expect(wrapper.get("main [data-test=no-images]").text()).toBe(
      "The Scenery store has no images yet.",
    );
  });

  it("says an image removed elsewhere since the page loaded isn't there any more, and catches up", async () => {
    await signInAs(["stage"], "pat");
    const held = twoInScenery();
    serveStores({ held });
    const { wrapper } = await openAppAt("/stores/scenery");
    // Removed in another browser.
    held.scenery = ["castle-backdrop.png"];

    await chooseTrash(wrapper, "throne.jpg");
    await confirmDialog.goAhead();

    expect(wrapper.get("main [data-test=file-problem]").text()).toBe(
      "throne.jpg isn't there any more.",
    );
    expect(thumbnails(wrapper)).toEqual(["castle-backdrop.png"]);
  });
});
