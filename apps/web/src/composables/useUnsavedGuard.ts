import { onMounted, onUnmounted } from "vue";
import { onBeforeRouteLeave, onBeforeRouteUpdate } from "vue-router";
import { useConfirm } from "./useConfirm.ts";

/**
 * Unsaved changes aren't lost without asking: leaving the page, moving to another of the same
 * page (the next item), or closing the tab. `question` is what the app's dialog asks; the
 * browser words its own warning.
 */
export function useUnsavedGuard(unsaved: () => boolean, question: string) {
  const askToConfirm = useConfirm();
  const discardUnsaved = () => !unsaved() || askToConfirm(question, "Discard changes");
  onBeforeRouteUpdate(discardUnsaved);
  onBeforeRouteLeave(discardUnsaved);

  function warnBeforeUnload(event: BeforeUnloadEvent) {
    if (unsaved()) event.preventDefault();
  }
  onMounted(() => window.addEventListener("beforeunload", warnBeforeUnload));
  onUnmounted(() => window.removeEventListener("beforeunload", warnBeforeUnload));
}
