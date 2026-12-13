import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { defineComponent, h, type Ref, ref } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import * as confirmDialog from "@/components/common/ConfirmDialog.fixture.ts";
import { useUnsavedGuard } from "./useUnsavedGuard.ts";

enableAutoUnmount(afterEach);

/** A page with something unsaved or not, guarded, at /edit/:id, with somewhere else to go. */
async function openGuarded(unsaved: Ref<boolean>) {
  const page = defineComponent(() => {
    useUnsavedGuard(() => unsaved.value, "Discard your unsaved work?");
    return () => h("p", "Editing");
  });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/edit/:id", component: page },
      { path: "/elsewhere", component: { render: () => null } },
    ],
  });
  await router.push("/edit/1");
  mount(confirmDialog.withConfirmDialog(RouterView), {
    global: { plugins: [router] },
    attachTo: document.body,
  });
  await flushPromises();
  return router;
}

/** Starts going to `path`, answering the question if one is asked; what was asked, if anything. */
async function goTo(router: Awaited<ReturnType<typeof openGuarded>>, path: string, yes: boolean) {
  const going = router.push(path);
  const asked = await confirmDialog.answerIfAsked(yes);
  await going;
  return asked;
}

describe("useUnsavedGuard", () => {
  it("asks before leaving the page with something unsaved, staying on no", async () => {
    const router = await openGuarded(ref(true));

    const asked = await goTo(router, "/elsewhere", false);

    expect(asked?.question).toBe("Discard your unsaved work?");
    expect(router.currentRoute.value.path).toBe("/edit/1");
  });

  it("leaves on yes", async () => {
    const router = await openGuarded(ref(true));

    await goTo(router, "/elsewhere", true);

    expect(router.currentRoute.value.path).toBe("/elsewhere");
  });

  it("asks before moving to another of the same page, such as the next item", async () => {
    const router = await openGuarded(ref(true));

    expect(await goTo(router, "/edit/2", false)).toBeDefined();
    expect(router.currentRoute.value.path).toBe("/edit/1");
  });

  it("asks nothing when nothing is unsaved", async () => {
    const router = await openGuarded(ref(false));

    expect(await goTo(router, "/elsewhere", false)).toBeUndefined();
    expect(router.currentRoute.value.path).toBe("/elsewhere");
  });

  it("has the browser warn before the tab closes only while something is unsaved", async () => {
    const unsaved = ref(true);
    await openGuarded(unsaved);
    const closing = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };

    expect(closing()).toBe(true);
    unsaved.value = false;
    expect(closing()).toBe(false);
  });
});
