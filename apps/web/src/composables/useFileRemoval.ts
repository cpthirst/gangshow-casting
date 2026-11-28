import { nextTick, readonly, ref } from "vue";
import { type FileOutcome, goneSinceLoaded } from "@/services/file-open.ts";
import { apiFetch } from "@/services/sign-in.ts";
import { counted } from "@/utils/filter.ts";
import { controlOf, useConfirm } from "./useConfirm.ts";

// Where focus goes once the last icon of its kind has gone: the upload button, or else the
// page's empty message.
const AFTER_THE_LAST =
  "[data-test=upload]:not(:disabled), [data-test=no-files], [data-test=no-images]";

/**
 * Removes a file for everyone, for good, from its trash icon: an item's file or a store's
 * image alike (production-scenery FR11, stores FR19). There's no history to bring it back, so
 * it asks first. `deleting` is true while one is on its way, so the trash icons wait for it.
 */
export function useFileRemoval() {
  const askToConfirm = useConfirm();
  const deleting = ref(false);

  /** Once removed, `drop` takes it off the page, and focus moves to the next trash icon, or
   *  the one before if it was the last, so the next removal is one tap away. Undefined if
   *  they cancelled, or another removal is on its way. */
  async function remove(
    name: string,
    path: string,
    event: MouseEvent,
    drop: () => void,
  ): Promise<FileOutcome | undefined> {
    if (deleting.value) return undefined;
    // Read before any await: the event forgets it once it has been handled.
    const control = controlOf(event);
    const question = `Remove ${name}? This can't be undone.`;
    if (!(await askToConfirm(question, "Remove file", control))) return undefined;
    deleting.value = true;
    const code = await sendDelete(path);
    deleting.value = false;
    // Gone either way, if deleted in another browser meanwhile.
    if (code === 204 || code === 404) await dropThenRefocus(control, TRASH_ICONS, drop);
    if (code === 204) return {};
    if (code === 404) return goneSinceLoaded(name);
    return { problem: `Couldn't remove ${name}. Try again.` };
  }

  /** Removes several at once, from one question, each with the request a single removal
   *  sends (stores FR35). `noun` is what they are, in the singular: "image". Those removed, or
   *  found gone, go with one `drop`, focus moving as a single removal's would from the first's
   *  trash icon, its `icon`; the rest stay. Undefined if they cancelled, or another removal
   *  is on its way. */
  async function removeMany(
    files: readonly { name: string; path: string; icon: HTMLElement | undefined }[],
    noun: string,
    event: MouseEvent,
    drop: (names: string[]) => void,
  ): Promise<FileOutcome | undefined> {
    if (deleting.value) return undefined;
    const control = controlOf(event);
    const question = `Remove ${counted(files.length, noun)}? This can't be undone.`;
    const goAhead = `Remove ${files.length === 1 ? noun : `${noun}s`}`;
    if (!(await askToConfirm(question, goAhead, control))) return undefined;
    deleting.value = true;
    const codes = await Promise.all(files.map((file) => sendDelete(file.path)));
    deleting.value = false;
    const gone = files.filter((_, at) => codes[at] === 404);
    const failed = files.filter((_, at) => codes[at] !== 204 && codes[at] !== 404);
    const dropped = files.filter((file) => !failed.includes(file));
    if (dropped.length > 0) {
      const names = dropped.map((file) => file.name);
      await dropThenRefocus(dropped[0]?.icon, TRASH_ICONS, () => drop(names));
    }
    const problems = [
      ...gone.map((file) => goneSinceLoaded(file.name).problem),
      ...(failed.length > 0 ? [`Couldn't remove ${counted(failed.length, noun)}. Try again.`] : []),
    ];
    if (problems.length === 0) return {};
    return { problem: problems.join(" "), ...(gone.length > 0 && { gone: true }) };
  }

  return { deleting: readonly(deleting), remove, removeMany };
}

const TRASH_ICONS = "[data-test=delete]";

/**
 * Takes a file off the page with `drop`, as once removed or found gone, keeping focus on the
 * page: `control`, one of the page's `icons` (a selector), passes it to the icon of that kind
 * now in its place, or the one before if it was the last, or else the upload button or the
 * page's empty message.
 */
export async function dropThenRefocus(
  control: HTMLElement | undefined,
  icons: string,
  drop: () => void,
) {
  const page = control?.closest("main") ?? document;
  const iconsLeft = () => [...page.querySelectorAll<HTMLElement>(icons)];
  const at = iconsLeft().findIndex((icon) => icon === control);
  drop();
  await nextTick();
  const left = iconsLeft();
  (left[at] ?? left[at - 1] ?? page.querySelector<HTMLElement>(AFTER_THE_LAST))?.focus();
}

// The status code, or undefined if the request didn't get an answer.
async function sendDelete(path: string) {
  try {
    return (await apiFetch(path, { method: "DELETE" })).status;
  } catch {
    return undefined;
  }
}
