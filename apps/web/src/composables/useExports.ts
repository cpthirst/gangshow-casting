import type { UsageExport } from "@app/shared";
import { nextTick, ref } from "vue";
import { recordExport } from "@/services/usage.ts";

/** One of a page's exports: what makes and saves its file, true once saved; what's announced
 *  then; and its use, recorded for the Usage page (usage-tracking FR2). */
export interface Export {
  make: () => Promise<boolean>;
  done: string;
  use: UsageExport;
}

/**
 * A page's exports, one at a time. Each failure stays, by export, until that one is tried again
 * or forgotten; a file that can't be made, or something it needs that can't be loaded, is a
 * failure. A finished file is announced to screen readers and recorded. Its button is disabled
 * meanwhile, which drops keyboard focus, so focus goes back to it once the export is over.
 */
export function useExports<Key extends string>() {
  /** The export being made, if any. */
  const running = ref<Key>();
  const failed = ref<Partial<Record<Key, boolean>>>({});
  /** Screen-reader announcement of a finished export. */
  const announcement = ref("");

  const forget = (key: Key) => {
    failed.value = { ...failed.value, [key]: false };
  };

  async function run(
    key: Key,
    { make, done, use }: Export,
    button: () => HTMLElement | null | undefined,
  ) {
    if (running.value !== undefined) return;
    running.value = key;
    announcement.value = "";
    forget(key);
    let saved = false;
    try {
      saved = await make();
    } catch {
      // Said as a file that couldn't be made is.
    }
    failed.value = { ...failed.value, [key]: !saved };
    if (saved) {
      announcement.value = done;
      recordExport(use);
    }
    running.value = undefined;
    await nextTick();
    button()?.focus();
  }

  return { running, failed, announcement, run, forget };
}
