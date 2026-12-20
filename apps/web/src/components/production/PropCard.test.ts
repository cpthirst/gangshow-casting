import type { Prop } from "@app/shared";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { aProp as chest } from "@/utils/props.fixture.ts";
import PropCard from "./PropCard.vue";

enableAutoUnmount(afterEach);

const cardFor = (prop: Prop) =>
  mount(PropCard, { props: { prop, roles: [], cast: [], canChange: false, busy: false } });

describe("A prop's card", () => {
  it("shows the prop's note under its name, keeping its line breaks", () => {
    const card = cardFor(chest({ note: "Borrowed from 3rd Chester\nReturn after the show" }));

    const note = card.get("[data-test=prop-note]");
    expect(note.text()).toBe("Borrowed from 3rd Chester\nReturn after the show");
    expect(note.classes()).toContain("prop-note");
    expect(card.get("[data-test=prop-name]").element.compareDocumentPosition(note.element)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it.each([
    ["an empty note", chest({ note: "" })],
    ["no note, as when saved before props had notes", chest()],
  ])("shows nothing extra for a prop with %s", (_case, prop) => {
    expect(cardFor(prop).find("[data-test=prop-note]").exists()).toBe(false);
  });
});
