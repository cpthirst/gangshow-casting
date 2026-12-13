import { describe, expect, it } from "vitest";
import {
  CostumeSheetHeading,
  MAX_COSTUME_SHEET_INSTRUCTIONS_LENGTH,
  SaveCostumeSheetHeadingRequest,
} from "./costume-sheet-heading.ts";

const saving = (fields: Partial<SaveCostumeSheetHeadingRequest>) =>
  SaveCostumeSheetHeadingRequest.safeParse({
    instructions: "",
    contactEmail: "",
    revision: 0,
    ...fields,
  });

describe("a save of the costume sheets' heading", () => {
  it("takes instructions over several lines and an email, trimmed", () => {
    const parsed = saving({
      instructions: " All Gang to have:-\nBlack pumps \n",
      contactEmail: " wardrobe@example.org ",
    });

    expect(parsed.data).toEqual({
      instructions: "All Gang to have:-\nBlack pumps",
      contactEmail: "wardrobe@example.org",
      revision: 0,
    });
  });

  it("takes both left empty", () => {
    expect(saving({}).success).toBe(true);
  });

  it("refuses an email that isn't one", () => {
    expect(saving({ contactEmail: "lesley at example" }).success).toBe(false);
  });

  it("takes instructions up to the limit and refuses one more character", () => {
    expect(
      saving({ instructions: "a".repeat(MAX_COSTUME_SHEET_INSTRUCTIONS_LENGTH) }).success,
    ).toBe(true);
    expect(
      saving({ instructions: "a".repeat(MAX_COSTUME_SHEET_INSTRUCTIONS_LENGTH + 1) }).success,
    ).toBe(false);
  });

  it("holds nothing else", () => {
    const withPhone = { instructions: "", contactEmail: "", revision: 0, phone: "01234" };

    expect(SaveCostumeSheetHeadingRequest.safeParse(withPhone).success).toBe(false);
  });
});

describe("the costume sheets' heading", () => {
  it("is 2,000 characters of instructions at most", () => {
    expect(MAX_COSTUME_SHEET_INSTRUCTIONS_LENGTH).toBe(2000);
  });

  it("holds a production's instructions, email and revision", () => {
    const heading = {
      productionId: "2027",
      instructions: "All Gang to have:-",
      contactEmail: "wardrobe@example.org",
      revision: 1,
    };

    expect(CostumeSheetHeading.parse(heading)).toEqual(heading);
  });
});
