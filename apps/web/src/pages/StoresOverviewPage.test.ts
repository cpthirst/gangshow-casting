import { enableAutoUnmount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { json, openAppAt } from "@/app.fixture.ts";
import { openProduction, openProductionYear } from "@/services/production.ts";
import { useLocalSignIn } from "@/services/sign-in.ts";
import { helpFor } from "@/utils/help.ts";

enableAutoUnmount(afterEach);
beforeEach(() => {
  useLocalSignIn();
  openProduction(undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

// Made-up counts: the Scenery store has 12 images, the Props store 1, the Wardrobe store none.
const counts = { scenery: 12, props: 1, wardrobe: 0 };

/** A stand-in API with the stores' counts, which won't load if failing, and the productions
 *  "2026" and "2027". */
function serveCounts({ failing = false } = {}) {
  const fetch = vi.fn(async (url: string, _init?: RequestInit) => {
    if (url === "/api/stores/image-counts") {
      return failing ? new Response(null, { status: 500 }) : json({ counts });
    }
    if (url === "/api/stores/props/image-links") return json({ links: [] });
    if (url === "/api/productions") return json({ productions: ["2026", "2027"] });
    if (url === "/api/usage") return new Response(null, { status: 204 });
    return new Response(null, { status: 404 });
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const rows = (wrapper: VueWrapper) =>
  wrapper.findAll("main tbody tr").map((row) => row.findAll("th, td").map((cell) => cell.text()));
const storesAsked = (fetch: ReturnType<typeof serveCounts>) =>
  fetch.mock.calls.map(([url]) => url).filter((url) => url.startsWith("/api/stores/"));

describe("The Stores overview", () => {
  it("lists every store in the shared list's order with how many images it holds, from one request", async () => {
    const fetch = serveCounts();
    const { wrapper } = await openAppAt("/stores/overview");

    expect(wrapper.get("main h1").text()).toBe("Overview");
    expect(rows(wrapper)).toEqual([
      ["Scenery", "12 images"],
      ["Props", "1 image"],
      ["Wardrobe", "No images"],
    ]);
    expect(storesAsked(fetch)).toEqual(["/api/stores/image-counts"]);
  });

  it("has a help button that opens the overview's help", async () => {
    serveCounts();
    const { wrapper } = await openAppAt("/stores/overview");

    await wrapper.get("main button.help-button").trigger("click");

    const names = wrapper.findAll("dialog [data-test=help-name]").map((name) => name.text());
    expect(names).toEqual(helpFor("stores-overview").lines.map(({ name }) => name));
  });

  it("opens a store's page when it's chosen", async () => {
    serveCounts();
    const { wrapper, router } = await openAppAt("/stores/overview");

    const props = wrapper.findAll("main tbody a").find((link) => link.text() === "Props");
    await props?.trigger("click");
    await flushPromises();

    expect(router.currentRoute.value.path).toBe("/stores/props");
    expect(wrapper.get("main h1").text()).toBe("Props stores");
  });

  it("stays open with the same counts when another production is chosen", async () => {
    serveCounts();
    openProduction("2026");
    const { wrapper, router } = await openAppAt("/stores/overview");

    await wrapper.get("[data-test=production-switch] select").setValue("2027");
    await wrapper.get("[data-test=production-switch]").trigger("submit");
    await flushPromises();

    expect(openProductionYear()).toBe("2027");
    expect(router.currentRoute.value.path).toBe("/stores/overview");
    expect(rows(wrapper)).toEqual([
      ["Scenery", "12 images"],
      ["Props", "1 image"],
      ["Wardrobe", "No images"],
    ]);
  });

  it("records a visit to the overview", async () => {
    const fetch = serveCounts();
    await openAppAt("/stores/overview");

    const visits = fetch.mock.calls.flatMap(([url, init]) =>
      url === "/api/usage" ? [JSON.parse(String(init?.body))] : [],
    );
    expect(visits).toContainEqual({ event: "page", page: "stores-overview" });
  });

  it("says so when the stores won't load", async () => {
    serveCounts({ failing: true });
    const { wrapper } = await openAppAt("/stores/overview");

    expect(wrapper.get("main [role=alert]").text()).toBe("Couldn't load the stores.");
    expect(wrapper.find("main table").exists()).toBe(false);
  });
});
