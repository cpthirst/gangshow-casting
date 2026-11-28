import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import FilterBar from "./FilterBar.vue";

enableAutoUnmount(afterEach);

function mountBar(
  props: { filtered: boolean; shown?: number },
  onClear = vi.fn(),
  actions?: string,
) {
  return mount(FilterBar, {
    attachTo: document.body,
    props: {
      label: "Search the things",
      clearLabel: "Clear",
      noun: "thing",
      shown: props.shown ?? 4,
      total: 4,
      filtered: props.filtered,
      onClear,
    },
    slots: {
      default: `<div class="field"><label for="f">Name</label><input id="f" type="search" /></div>`,
      ...(actions && { actions }),
    },
  });
}

describe("FilterBar", () => {
  it("is a search form, named for what it filters, holding the page's fields", () => {
    const bar = mountBar({ filtered: false });

    const form = bar.get("form.filter-bar");
    expect(form.attributes("role")).toBe("search");
    expect(form.attributes("aria-label")).toBe("Search the things");
    expect(form.find("label[for=f]").exists()).toBe(true);
  });

  it("counts the matches out of the total in a live region, so screen readers hear it change", async () => {
    const bar = mountBar({ filtered: false });
    await bar.setProps({ filtered: true, shown: 1 });

    const count = bar.get("[data-test=count]");
    expect(count.text()).toBe("1 of 4 things");
    expect(count.attributes("role")).toBe("status");
  });

  it("offers Clear only while something is filtered", async () => {
    const bar = mountBar({ filtered: false });
    const clear = bar.get("button[data-test=clear-filters]");
    expect(clear.attributes()).toHaveProperty("disabled");

    await bar.setProps({ filtered: true });

    expect(clear.attributes()).not.toHaveProperty("disabled");
  });

  it("clears on Clear, moving focus to the first field, as the button then disables itself", async () => {
    const onClear = vi.fn();
    const bar = mountBar({ filtered: true }, onClear);

    await bar.get("button[data-test=clear-filters]").trigger("click");

    expect(onClear).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(bar.get("input").element);
  });

  it("puts the page's own buttons after Clear, in the bar", () => {
    const bar = mountBar({ filtered: false }, vi.fn(), `<button type="button">Remove</button>`);

    const buttons = bar.get("form.filter-bar").findAll("button");
    expect(buttons.map((button) => button.text())).toEqual(["Clear", "Remove"]);
  });

  it("keeps Clear and the page's own buttons together, so one appearing opens no new row on a phone", () => {
    const bar = mountBar({ filtered: false }, vi.fn(), `<button type="button">Remove</button>`);

    const row = bar.get("form.filter-bar .filter-bar-buttons");
    expect(row.findAll("button").map((button) => button.text())).toEqual(["Clear", "Remove"]);
  });
});
