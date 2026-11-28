import { vi } from "vitest";

/** Whether the device is set to reduce motion, which the viewer's PhotoSwipe reads. Set, the
 *  viewer opens and closes at once: every test starts so (test-setup.ts). */
export function reduceMotion(reduce = true) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduce && query.includes("prefers-reduced-motion"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}
