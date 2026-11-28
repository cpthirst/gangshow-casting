import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { h } from "vue";
import ModalDialog from "./ModalDialog.vue";

enableAutoUnmount(afterEach);
afterEach(() => {
  document.body.innerHTML = "";
});

async function openDialog(ignoresBackdrop = false) {
  const wrapper = mount(ModalDialog, {
    props: { labelledby: "made-up-title", ignoresBackdrop },
    slots: { default: () => h("h2", { id: "made-up-title" }, "Made-up title") },
    attachTo: document.body,
  });
  wrapper.vm.open();
  return wrapper;
}

describe("A modal dialog", () => {
  it("opens as a modal, named by what it's labelled by, holding what it's given", async () => {
    const wrapper = await openDialog();
    const dialog = wrapper.get<HTMLDialogElement>("dialog");

    expect(dialog.element.open).toBe(true);
    expect(dialog.attributes("aria-labelledby")).toBe("made-up-title");
    expect(dialog.get(".dialog-content h2").text()).toBe("Made-up title");
  });

  it("asks to close on Escape, or when the browser cancels it, leaving it to its owner", async () => {
    const wrapper = await openDialog();

    await wrapper.get("dialog").trigger("keydown", { key: "Escape" });
    await wrapper.get("dialog").trigger("cancel");

    expect(wrapper.emitted("close")).toHaveLength(2);
    expect(wrapper.get<HTMLDialogElement>("dialog").element.open).toBe(true);
  });

  it("asks to close on a click outside what it holds, but not on one inside", async () => {
    const wrapper = await openDialog();

    await wrapper.get("h2").trigger("click");
    expect(wrapper.emitted("close")).toBeUndefined();
    await wrapper.get("dialog").trigger("click");
    expect(wrapper.emitted("close")).toHaveLength(1);
  });

  it("ignores a click outside what it holds when it holds a form, still closing on Escape", async () => {
    const wrapper = await openDialog(true);

    await wrapper.get("dialog").trigger("click");
    expect(wrapper.emitted("close")).toBeUndefined();
    await wrapper.get("dialog").trigger("keydown", { key: "Escape" });
    expect(wrapper.emitted("close")).toHaveLength(1);
  });

  it("closes when its owner closes it", async () => {
    const wrapper = await openDialog();

    wrapper.vm.close();

    expect(wrapper.get<HTMLDialogElement>("dialog").element.open).toBe(false);
  });
});
