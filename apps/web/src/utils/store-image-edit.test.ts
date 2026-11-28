import { describe, expect, it } from "vitest";
import { storeImageEditFrom } from "./store-image-edit.ts";

describe("a stores image's edit", () => {
  it("names the image by what was typed, trimmed, keeping its extension", () => {
    expect(storeImageEditFrom("IMG_4021.jpg", " wooden-sword.png ", " Gold ")).toEqual({
      ok: true,
      request: { name: "wooden-sword.png.jpg", description: "Gold" },
    });
  });

  it.each([
    ["an empty name", "  ", "Enter a name"],
    ["a name that reaches another folder", "../other/x", "Enter a name without /, \\ or ${"],
    ["a name file storage would rewrite", "${filename}", "Enter a name without /, \\ or ${"],
  ])("refuses %s, saying why", (_, typed, nameError) => {
    expect(storeImageEditFrom("IMG_4021.jpg", typed, "")).toEqual({ ok: false, nameError });
  });
});
