import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";
import * as usage from "@/services/usage.ts";
import { useExports } from "./useExports.ts";

enableAutoUnmount(afterEach);
beforeEach(() => {
  vi.spyOn(usage, "recordExport").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

/** Something that settles when the test says: whether the file was saved, or that it threw. */
function aFile() {
  let settle: (saved: boolean | Error) => void = () => {};
  const make = vi.fn(
    () =>
      new Promise<boolean>((resolve, reject) => {
        settle = (saved) => (saved instanceof Error ? reject(saved) : resolve(saved));
      }),
  );
  return { make, settle: (saved: boolean | Error) => settle(saved) };
}

/** A page with two exports' buttons, each disabled while either runs, each with its alert. */
function mountPage(files: Record<"sheets" | "grid", ReturnType<typeof aFile>>) {
  const Page = defineComponent(() => {
    const { running, failed, announcement, run, forget } = useExports<"sheets" | "grid">();
    const button = (key: "sheets" | "grid", use: "word-casting-sheets" | "excel-grid") =>
      h(
        "button",
        {
          id: key,
          disabled: running.value !== undefined,
          onClick: () =>
            run(key, { make: files[key].make, done: `${key} exported.`, use }, () =>
              document.getElementById(key),
            ),
        },
        key,
      );
    return () =>
      h("main", [
        h("p", { "data-test": "announcement" }, announcement.value),
        button("sheets", "word-casting-sheets"),
        button("grid", "excel-grid"),
        h("button", { id: "forget", onClick: () => forget("sheets") }, "forget"),
        ...(["sheets", "grid"] as const).flatMap((key) =>
          failed.value[key] ? [h("p", { role: "alert", "data-test": `${key}-error` })] : [],
        ),
      ]);
  });
  return mount(Page, { attachTo: document.body });
}

describe("useExports", () => {
  it("makes one file at a time, keeping every button waiting meanwhile", async () => {
    const files = { sheets: aFile(), grid: aFile() };
    const page = mountPage(files);

    await page.get("#sheets").trigger("click");
    await page.get("#grid").trigger("click");

    expect(page.get("#sheets").attributes("disabled")).toBeDefined();
    expect(page.get("#grid").attributes("disabled")).toBeDefined();
    files.sheets.settle(true);
    await flushPromises();
    expect(files.grid.make).not.toHaveBeenCalled();
    expect(page.get("#grid").attributes("disabled")).toBeUndefined();
  });

  it("announces a saved file, records it for the Usage page and gives focus back to its button", async () => {
    const files = { sheets: aFile(), grid: aFile() };
    const page = mountPage(files);

    await page.get("#sheets").trigger("click");
    files.sheets.settle(true);
    await flushPromises();

    expect(page.get("[data-test=announcement]").text()).toBe("sheets exported.");
    expect(usage.recordExport).toHaveBeenCalledWith("word-casting-sheets");
    expect(document.activeElement?.id).toBe("sheets");
  });

  it("keeps each export's failure until it's tried again or forgotten, recording none", async () => {
    const files = { sheets: aFile(), grid: aFile() };
    const page = mountPage(files);

    await page.get("#sheets").trigger("click");
    files.sheets.settle(false);
    await flushPromises();
    await page.get("#grid").trigger("click");
    files.grid.settle(new Error("couldn't load"));
    await flushPromises();

    expect(page.find("[data-test=sheets-error]").exists()).toBe(true);
    expect(page.find("[data-test=grid-error]").exists()).toBe(true);
    expect(page.get("[data-test=announcement]").text()).toBe("");
    expect(usage.recordExport).not.toHaveBeenCalled();

    await page.get("#forget").trigger("click");
    expect(page.find("[data-test=sheets-error]").exists()).toBe(false);
    await page.get("#grid").trigger("click");
    expect(page.find("[data-test=grid-error]").exists()).toBe(false);
  });
});
