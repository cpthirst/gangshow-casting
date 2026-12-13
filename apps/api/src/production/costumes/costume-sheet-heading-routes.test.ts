import { CostumeSheetHeading } from "@app/shared";
import { describe, expect, it } from "vitest";
import { inMemoryCostumeSheetHeadingStore } from "./costume-sheet-heading-store.ts";
import { createGetCostumeSheetHeading } from "./get-costume-sheet-heading.ts";
import { createSaveCostumeSheetHeading } from "./save-costume-sheet-heading.ts";

function setUp() {
  const headings = inMemoryCostumeSheetHeadingStore();
  return {
    headings,
    get: createGetCostumeSheetHeading(headings),
    save: createSaveCostumeSheetHeading(headings),
  };
}

const asking = (productionId = "2027") => ({ pathParameters: { productionId } });
const put = (body: unknown, productionId = "2027") => ({
  ...asking(productionId),
  body: typeof body === "string" ? body : JSON.stringify(body),
});
const headingIn = (res: { body?: string | undefined }) =>
  CostumeSheetHeading.parse(JSON.parse(res.body ?? ""));

describe("GET the costume sheets' heading", () => {
  it("answers with an empty heading at revision 0 when none is saved", async () => {
    const res = await setUp().get(asking());

    expect(res.statusCode).toBe(200);
    expect(headingIn(res)).toEqual({
      productionId: "2027",
      instructions: "",
      contactEmail: "",
      revision: 0,
    });
  });

  it("answers 404 for an id no production could have", async () => {
    expect((await setUp().get(asking("../etc"))).statusCode).toBe(404);
  });
});

describe("PUT the costume sheets' heading", () => {
  it("saves the instructions, line breaks kept, and the email, trimmed", async () => {
    const { get, save } = setUp();

    const res = await save(
      put({
        instructions: "All Gang to have:-\nBlack pumps and black ankle socks",
        contactEmail: " wardrobe@example.org ",
        revision: 0,
      }),
    );

    expect(res.statusCode).toBe(200);
    const saved = {
      productionId: "2027",
      instructions: "All Gang to have:-\nBlack pumps and black ankle socks",
      contactEmail: "wardrobe@example.org",
      revision: 1,
    };
    expect(headingIn(res)).toEqual(saved);
    expect(headingIn(await get(asking()))).toEqual(saved);
  });

  it("saves an emptied email, keeping the instructions", async () => {
    const { save } = setUp();
    await save(put({ instructions: "Black pumps", contactEmail: "a@example.org", revision: 0 }));

    const res = await save(put({ instructions: "Black pumps", contactEmail: "", revision: 1 }));

    expect(headingIn(res)).toMatchObject({ instructions: "Black pumps", contactEmail: "" });
  });

  it("answers 409 when someone else saved since, keeping theirs", async () => {
    const { headings, save } = setUp();
    await save(put({ instructions: "Theirs", contactEmail: "", revision: 0 }));

    const res = await save(put({ instructions: "Mine", contactEmail: "", revision: 0 }));

    expect(res.statusCode).toBe(409);
    expect((await headings.get("2027")).instructions).toBe("Theirs");
  });

  it.each([
    ["an email that isn't one", { instructions: "", contactEmail: "lesley at example" }],
    ["instructions over 2,000 characters", { instructions: "x".repeat(2001), contactEmail: "" }],
    ["anything else", { instructions: "", contactEmail: "", phone: "01234" }],
    ["not JSON", "{"],
  ])("answers 400 for %s, saving nothing", async (_case, body) => {
    const { headings, save } = setUp();

    const sent = typeof body === "string" ? body : { ...body, revision: 0 };
    expect((await save(put(sent))).statusCode).toBe(400);
    expect((await headings.get("2027")).revision).toBe(0);
  });
});
