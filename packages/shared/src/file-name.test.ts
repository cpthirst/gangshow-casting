import { describe, expect, it } from "vitest";
import {
  fileTypeOf,
  ItemFileName,
  nameParts,
  renamedKeepingExtension,
  UploadedFileName,
} from "./file-name.ts";

describe("ItemFileName", () => {
  it.each(["set-plan.pdf", "Backdrop v2 (final).png", "<b>plan.pdf", "x".repeat(255)])(
    "accepts %s",
    (name) => {
      expect(ItemFileName.safeParse(name).success).toBe(true);
    },
  );

  it.each([
    ["an empty name", ""],
    ["a name over 255 characters", "x".repeat(256)],
    ["a slash", "plans/set-plan.pdf"],
    ["a closing tag's slash", "<b>plan</b>.pdf"],
    ["a backslash", "plans\\set-plan.pdf"],
    ["a control character", "set\nplan.pdf"],
    ["a delete character", "set\u007fplan.pdf"],
    ["the folder itself", "."],
    ["the folder above", ".."],
  ])("refuses %s, which could reach outside the item's folder", (_, name) => {
    expect(ItemFileName.safeParse(name).success).toBe(false);
  });
});

describe("fileTypeOf", () => {
  it.each([
    ["set-plan.pdf", "PDF"],
    ["build-list.xlsx", "XLSX"],
    ["Backdrop v2.final.png", "PNG"],
  ])("names %s's type %s, from its extension", (name, type) => {
    expect(fileTypeOf(name)).toBe(type);
  });

  it.each(["notes", ".hidden", "trailing."])("gives %s no type", (name) => {
    expect(fileTypeOf(name)).toBeUndefined();
  });
});

describe("UploadedFileName", () => {
  it("accepts a name a file may have", () => {
    expect(UploadedFileName.safeParse("wooden-sword.jpg").success).toBe(true);
  });

  // S3 swaps "${filename}" in an upload form's key for the name the browser sends.
  it.each(["../other/x.jpg", "", "${filename}", "plan-${filename}.pdf"])("refuses %j", (name) => {
    expect(UploadedFileName.safeParse(name).success).toBe(false);
  });
});

describe("nameParts", () => {
  it.each([
    ["IMG_4021.jpg", "IMG_4021", ".jpg"],
    ["Backdrop v2.final.png", "Backdrop v2.final", ".png"],
    ["notes", "notes", ""],
    [".hidden", ".hidden", ""],
    ["trailing.", "trailing.", ""],
  ])("splits %s into %j and %j", (name, stem, extension) => {
    expect(nameParts(name)).toEqual({ stem, extension });
  });
});

describe("renamedKeepingExtension", () => {
  it("keeps the file's extension, whatever the new name ends in", () => {
    expect(renamedKeepingExtension("IMG_4021.jpg", "wooden-sword")).toBe("wooden-sword.jpg");
    expect(renamedKeepingExtension("IMG_4021.jpg", "wooden-sword.png")).toBe(
      "wooden-sword.png.jpg",
    );
    expect(renamedKeepingExtension("notes", "build list")).toBe("build list");
  });
});
