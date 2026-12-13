import { expect, it } from "vitest";
import type { CostumeSheetHeadingStore } from "./costume-sheet-heading-store.ts";

const fields = { instructions: "All Gang to have:-\nBlack pumps", contactEmail: "a@example.org" };

/** The rules every costume sheet heading store keeps, run against each implementation. */
export function behavesAsACostumeSheetHeadingStore(make: () => CostumeSheetHeadingStore) {
  it("has an empty heading at revision 0 for a production nobody has saved one for", async () => {
    expect(await make().get("2027")).toEqual({
      productionId: "2027",
      instructions: "",
      contactEmail: "",
      revision: 0,
    });
  });

  it("saves the first heading from revision 0, line breaks kept", async () => {
    const store = make();

    const saved = await store.save("2027", 0, fields);

    expect(saved).toEqual({ productionId: "2027", ...fields, revision: 1 });
    expect(await store.get("2027")).toEqual(saved);
  });

  it("replaces the heading at the revision it was read at", async () => {
    const store = make();
    await store.save("2027", 0, fields);

    const saved = await store.save("2027", 1, { ...fields, contactEmail: "" });

    expect(saved).toEqual({ productionId: "2027", ...fields, contactEmail: "", revision: 2 });
  });

  it("refuses a save based on an older revision, keeping what's there", async () => {
    const store = make();
    await store.save("2027", 0, fields);

    expect(await store.save("2027", 0, { instructions: "Mine", contactEmail: "" })).toBe("stale");
    expect((await store.get("2027")).instructions).toBe(fields.instructions);
  });

  it("keeps each production's apart", async () => {
    const store = make();
    await store.save("2027", 0, fields);

    expect((await store.get("2028")).revision).toBe(0);
  });
}
