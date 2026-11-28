import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import CountedTextarea from "./CountedTextarea.vue";

enableAutoUnmount(afterEach);

const aField = (text: string, errorId?: string) =>
  mount(CountedTextarea, {
    props: { modelValue: text, max: 300, ...(errorId && { errorId }) },
    attrs: { name: "description", rows: 4 },
  });
const count = (wrapper: ReturnType<typeof aField>) => wrapper.find("[data-test=count]");

describe("A counted text field", () => {
  it("takes no more than its limit, with the attributes it's given", () => {
    const field = aField("").get("textarea");

    expect(field.attributes()).toMatchObject({ maxlength: "300", name: "description", rows: "4" });
  });

  it.each([
    [250, false],
    [251, true],
  ])("after %s characters, says how many are left: %s", (length, shows) => {
    const wrapper = aField("x".repeat(length));

    expect(count(wrapper).exists()).toBe(shows);
    const describedBy = wrapper.get("textarea").attributes("aria-describedby");
    expect(describedBy).toBe(shows ? count(wrapper).attributes("id") : undefined);
  });

  it("is described by its count and its error, while each shows", () => {
    const wrapper = aField("x".repeat(300), "made-up-error");

    expect(count(wrapper).text()).toBe("0 characters left");
    expect(wrapper.get("textarea").attributes("aria-describedby")).toBe(
      `${count(wrapper).attributes("id")} made-up-error`,
    );
  });

  it("gives back what's typed", async () => {
    const wrapper = aField("");

    await wrapper.get("textarea").setValue("Red velvet");

    expect(wrapper.emitted("update:modelValue")).toEqual([["Red velvet"]]);
  });
});
