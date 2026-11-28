import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { h } from "vue";
import FormDialog from "./FormDialog.vue";

enableAutoUnmount(afterEach);
afterEach(() => {
  document.body.innerHTML = "";
});

function openForm({ saving = false, error = "" } = {}) {
  return mount(FormDialog, {
    props: { title: "Retire throne.jpg", saving, error },
    slots: {
      default: () => [h("label", { for: "made-up" }, "Reason"), h("textarea", { id: "made-up" })],
    },
    attachTo: document.body,
  });
}

describe("A form's dialog", () => {
  it("opens as a modal named by its title, with focus in its first field", () => {
    const wrapper = openForm();
    const dialog = wrapper.get<HTMLDialogElement>("dialog");

    expect(dialog.element.open).toBe(true);
    expect(document.getElementById(dialog.attributes("aria-labelledby") ?? "")?.textContent).toBe(
      "Retire throne.jpg",
    );
    expect(document.activeElement).toBe(wrapper.get("textarea").element);
  });

  it("asks to save when submitted, and to cancel from Cancel or Escape, never a tap beside it", async () => {
    const wrapper = openForm();

    await wrapper.get("form").trigger("submit");
    await wrapper.get("[data-test=cancel]").trigger("click");
    await wrapper.get("dialog").trigger("keydown", { key: "Escape" });
    await wrapper.get("dialog").trigger("click");

    expect(wrapper.emitted("save")).toHaveLength(1);
    expect(wrapper.emitted("cancel")).toHaveLength(2);
  });

  it("waits on Escape while a save is on its way, saying why the last one failed", async () => {
    const wrapper = openForm({ saving: true, error: "Couldn't save the changes. Try again." });

    await wrapper.get("dialog").trigger("keydown", { key: "Escape" });

    expect(wrapper.emitted("cancel")).toBeUndefined();
    expect(wrapper.get("form").attributes("aria-busy")).toBe("true");
    expect(wrapper.get("[role=alert]").text()).toBe("Couldn't save the changes. Try again.");
  });
});
