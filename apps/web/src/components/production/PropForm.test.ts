import type { Prop } from "@app/shared";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { aProp as chest } from "@/utils/props.fixture.ts";
import PropForm from "./PropForm.vue";

enableAutoUnmount(afterEach);
afterEach(() => {
  document.body.innerHTML = "";
});

const formFor = (prop?: Prop) =>
  mount(PropForm, {
    props: { saving: false, error: "", roles: [], cast: [], prop },
    attachTo: document.body,
  });

const noteIn = (form: ReturnType<typeof formFor>) =>
  form.get<HTMLTextAreaElement>("textarea[name=note]");

async function saveNote(form: ReturnType<typeof formFor>, note: string) {
  await noteIn(form).setValue(note);
  await form.get("form").trigger("submit");
  return form.emitted("save")?.at(-1)?.[0];
}

describe("A prop's note in its form", () => {
  it("is a labelled field taking up to 500 characters, counting only near the limit", async () => {
    const form = formFor();
    const note = noteIn(form);

    expect(form.get(`label[for='${note.attributes("id")}']`).text()).toBe("Note");
    expect(note.attributes("maxlength")).toBe("500");
    expect(form.find("[data-test=count]").exists()).toBe(false);
    await note.setValue("x".repeat(500));
    expect(form.get("[data-test=count]").text()).toBe("0 characters left");
  });

  it("saves a new prop's note, trimmed", async () => {
    const form = formFor();
    await form.get("input[name=name]").setValue("Treasure chest");

    expect(await saveNote(form, " Borrowed from 3rd Chester \n")).toMatchObject({
      name: "Treasure chest",
      note: "Borrowed from 3rd Chester",
    });
  });

  it("starts an edit with the prop's note, and saves the changed one", async () => {
    const form = formFor(chest({ note: "Borrowed from 3rd Chester" }));

    expect(noteIn(form).element.value).toBe("Borrowed from 3rd Chester");
    expect(await saveNote(form, "Goes stage left after the scene")).toMatchObject({
      note: "Goes stage left after the scene",
    });
  });

  it("saves an emptied note as no note", async () => {
    const form = formFor(chest({ note: "Borrowed from 3rd Chester" }));

    expect(await saveNote(form, "")).toMatchObject({ note: "" });
  });

  it.each([
    ["an emptied note", chest({ note: "" })],
    ["no note, as when saved before props had notes", chest()],
  ])("starts empty for a prop with %s", (_case, prop) => {
    expect(noteIn(formFor(prop)).element.value).toBe("");
  });
});
