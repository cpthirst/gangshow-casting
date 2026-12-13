import { type CostumeSheetHeading, SaveCostumeSheetHeadingRequest } from "@app/shared";
import { enableAutoUnmount, flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { h } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { json } from "@/app.fixture.ts";
import * as confirmDialog from "@/components/common/ConfirmDialog.fixture.ts";
import { noCostumeSheetHeading } from "@/utils/costumes.fixture.ts";
import CostumeSheetHeadingForm from "./CostumeSheetHeadingForm.vue";

enableAutoUnmount(afterEach);
afterEach(() => vi.unstubAllGlobals());

const PATH = "/api/productions/2027/costume-sheet-heading";

const aHeading = (fields: Partial<CostumeSheetHeading> = {}): CostumeSheetHeading => ({
  ...noCostumeSheetHeading(),
  ...fields,
});

/** A stand-in API holding 2027's heading, saving as the API does unless `answerSave` says. */
function apiHolds(held = aHeading(), answerSave?: () => Response) {
  let current = held;
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (url !== PATH) return json({}, 404);
    if (init?.method !== "PUT") return json(current);
    if (answerSave) return answerSave();
    const { revision, ...fields } = SaveCostumeSheetHeadingRequest.parse(
      JSON.parse(String(init.body)),
    );
    current = { ...current, ...fields, revision: revision + 1 };
    return json(current);
  });
  vi.stubGlobal("fetch", fetch);
  return Object.assign(fetch, { replace: (heading: CostumeSheetHeading) => (current = heading) });
}

/** The form on a page, with the app's one dialog, and somewhere else to go. */
async function openForm() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/productions",
        component: { render: () => h(CostumeSheetHeadingForm, { production: "2027" }) },
      },
      { path: "/elsewhere", component: { render: () => null } },
    ],
  });
  await router.push("/productions");
  const wrapper = mount(confirmDialog.withConfirmDialog(RouterView), {
    global: { plugins: [router] },
    attachTo: document.body,
  });
  await flushPromises();
  return Object.assign(wrapper, { router });
}

const instructions = (wrapper: VueWrapper) =>
  wrapper.get<HTMLTextAreaElement>("textarea[name=instructions]");
const email = (wrapper: VueWrapper) => wrapper.get<HTMLInputElement>("input[name=contact-email]");
const saves = (fetch: ReturnType<typeof apiHolds>) =>
  fetch.mock.calls.filter(([, init]) => init?.method === "PUT");

async function saveAs(wrapper: VueWrapper, text: string, address: string) {
  await instructions(wrapper).setValue(text);
  await email(wrapper).setValue(address);
  await wrapper.get("form").trigger("submit");
  await flushPromises();
}

describe("the costume sheets' heading form", () => {
  it("shows the production's saved instructions and email in labelled fields", async () => {
    apiHolds(aHeading({ instructions: "Black pumps", contactEmail: "a@example.org", revision: 3 }));

    const wrapper = await openForm();

    expect(wrapper.get("h2").text()).toBe("Costume sheets");
    expect(instructions(wrapper).element.value).toBe("Black pumps");
    expect(email(wrapper).element.value).toBe("a@example.org");
    for (const field of [instructions(wrapper), email(wrapper)]) {
      expect(wrapper.find(`label[for="${field.attributes("id")}"]`).exists()).toBe(true);
    }
  });

  it("saves both, keeping the instructions' lines apart, and says so", async () => {
    const fetch = apiHolds();
    const wrapper = await openForm();

    await saveAs(wrapper, "All Gang to have:-\nBlack pumps", "wardrobe@example.org");

    expect(saves(fetch).map(([, init]) => JSON.parse(String(init?.body)))).toEqual([
      {
        instructions: "All Gang to have:-\nBlack pumps",
        contactEmail: "wardrobe@example.org",
        revision: 0,
      },
    ]);
    expect(wrapper.get("[role=status]").text()).toBe("Costume sheets saved.");
    expect(instructions(wrapper).element.value).toBe("All Gang to have:-\nBlack pumps");
  });

  it("saves an emptied email, keeping the instructions", async () => {
    const fetch = apiHolds(
      aHeading({ instructions: "Black pumps", contactEmail: "a@example.org", revision: 1 }),
    );
    const wrapper = await openForm();

    await saveAs(wrapper, "Black pumps", "");

    expect(JSON.parse(String(saves(fetch)[0]?.[1]?.body))).toEqual({
      instructions: "Black pumps",
      contactEmail: "",
      revision: 1,
    });
    expect(email(wrapper).element.value).toBe("");
  });

  it("clears an error once the text is changed", async () => {
    apiHolds();
    const wrapper = await openForm();
    await saveAs(wrapper, "", "lesley at example");

    await email(wrapper).setValue("lesley@example.org");

    expect(wrapper.find("[role=alert]").exists()).toBe(false);
  });

  it("says the email must be an email address, saving nothing", async () => {
    const fetch = apiHolds();
    const wrapper = await openForm();

    await saveAs(wrapper, "", "lesley at example");

    expect(saves(fetch)).toHaveLength(0);
    const error = wrapper.get(`#${email(wrapper).attributes("aria-describedby")}`);
    expect(error.text()).toContain("email address");
    expect(email(wrapper).attributes("aria-invalid")).toBe("true");
  });

  it("refuses instructions over 2,000 characters, saving nothing", async () => {
    const fetch = apiHolds();
    const wrapper = await openForm();

    await saveAs(wrapper, "x".repeat(2001), "");

    expect(saves(fetch)).toHaveLength(0);
    const describedBy = instructions(wrapper).attributes("aria-describedby")?.split(" ") ?? [];
    const described = describedBy.map((id) => wrapper.get(`#${id}`).text()).join(" ");
    expect(described).toContain("2,000 characters");
    expect(instructions(wrapper).attributes("aria-invalid")).toBe("true");
  });

  it("gives the instructions the form's whole row", async () => {
    apiHolds();
    const wrapper = await openForm();

    expect(instructions(wrapper).element.closest(".field")?.classList).toContain("wide");
  });

  it("asks before leaving with unsaved changes", async () => {
    apiHolds();
    const wrapper = await openForm();
    await instructions(wrapper).setValue("Black pumps");

    const leaving = wrapper.router.push("/elsewhere");
    const asked = await confirmDialog.answerIfAsked(false);
    await leaving;

    expect(asked?.question).toMatch(/unsaved/);
    expect(wrapper.router.currentRoute.value.path).toBe("/productions");
  });

  it("leaves without asking once saved", async () => {
    apiHolds();
    const wrapper = await openForm();
    await saveAs(wrapper, "Black pumps", "");

    const leaving = wrapper.router.push("/elsewhere");
    const asked = await confirmDialog.answerIfAsked(false);
    await leaving;

    expect(asked).toBeUndefined();
  });

  it("shows what someone else saved first when its save is refused as stale", async () => {
    const fetch = apiHolds(aHeading(), () => json({}, 409));
    const wrapper = await openForm();
    fetch.replace(aHeading({ instructions: "Theirs", contactEmail: "b@example.org", revision: 1 }));

    await saveAs(wrapper, "Mine", "");

    expect(instructions(wrapper).element.value).toBe("Theirs");
    expect(email(wrapper).element.value).toBe("b@example.org");
    expect(wrapper.get("[role=alert]").text()).toMatch(/Someone else changed/);
  });

  it("keeps what was typed when a save fails, saying so", async () => {
    apiHolds(aHeading(), () => json({}, 500));
    const wrapper = await openForm();

    await saveAs(wrapper, "Mine", "");

    expect(instructions(wrapper).element.value).toBe("Mine");
    expect(wrapper.find("[role=alert]").exists()).toBe(true);
  });

  it("says when it couldn't be loaded", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({}, 500)),
    );

    const wrapper = await openForm();

    expect(wrapper.find("[role=alert]").exists()).toBe(true);
    expect(wrapper.find("form").exists()).toBe(false);
  });
});
