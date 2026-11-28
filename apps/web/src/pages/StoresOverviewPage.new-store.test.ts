import { enableAutoUnmount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { json, openAppAt } from "@/app.fixture.ts";
import { openProduction } from "@/services/production.ts";
import { useLocalSignIn } from "@/services/sign-in.ts";

// A shared list of stores with a fourth, SFX's.
vi.mock("@app/shared", async (importOriginal) => {
  const shared = await importOriginal<typeof import("@app/shared")>();
  return {
    ...shared,
    storeIds: [...shared.storeIds, "sfx"],
    // Help's Permissions lines, which the shell loads, read each listed store's entry.
    stores: {
      ...shared.stores,
      sfx: { changedBy: ["tech"], uploadRule: "SFX images only: no photos of cast members." },
    },
    // The real counts schema is built from the real list when the module loads, so this stands in for one built from the list above: any store's count.
    StoreImageCounts: shared.StoreImageCounts.extend({
      counts: shared.ItemFileCounts.shape.counts,
    }),
  };
});

enableAutoUnmount(afterEach);
beforeEach(() => {
  useLocalSignIn();
  openProduction(undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("The Stores overview", () => {
  it("lists a store added to the shared list, linking to its page", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/stores/image-counts") {
          return json({ counts: { scenery: 12, props: 1, wardrobe: 0, sfx: 3 } });
        }
        if (url === "/api/productions") return json({ productions: ["2027"] });
        return new Response(null, { status: 204 });
      }),
    );
    const { wrapper } = await openAppAt("/stores/overview");

    const sfx = wrapper.findAll("main tbody tr").at(3);
    expect(sfx?.findAll("th, td").map((cell) => cell.text())).toEqual(["SFX", "3 images"]);
    expect(sfx?.get("a").attributes("href")).toBe("/stores/sfx");
  });
});
