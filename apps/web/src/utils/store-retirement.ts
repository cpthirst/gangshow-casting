import { StoreImageRetirement } from "@app/shared";
import { dayOf } from "./dates.ts";

/** What a retirement's dialog saves, or why it can't (stores FR30): a day, and a reason, which
 *  takes no more than its field holds. */
export function retirementFrom(
  on: string,
  typedReason: string,
):
  | { ok: true; request: StoreImageRetirement }
  | { ok: false; errors: Partial<Record<"on" | "reason", string>> } {
  const parsed = StoreImageRetirement.safeParse({ on, reason: typedReason });
  if (parsed.success) return { ok: true, request: parsed.data };
  const wrong = new Set(parsed.error.issues.map(({ path }) => path[0]));
  return {
    ok: false,
    errors: {
      ...(wrong.has("on") && { on: "Enter the date retired" }),
      ...(wrong.has("reason") && { reason: "Enter a reason" }),
    },
  };
}

/** What the viewer's info says of a retired image (FR31): when, and why. */
export const retirementLines = ({ on, reason }: StoreImageRetirement) => [
  `Retired ${dayOf(on)}`,
  reason,
];

/** The images in store, then the retired ones, each keeping the order given (FR29). */
export const inStoreFirst = <Image extends { retired?: unknown }>(images: readonly Image[]) => [
  ...images.filter(({ retired }) => retired === undefined),
  ...images.filter(({ retired }) => retired !== undefined),
];
