import type { Prop } from "@app/shared";

/** A made-up prop in Pirate Sketch: a Treasure chest, one of it, with no roles, carriers or
 *  note unless given. */
export const aProp = (more: Partial<Prop> = {}): Prop => ({
  id: 1,
  itemId: "pirate-sketch",
  name: "Treasure chest",
  quantity: 1,
  roleIds: [],
  carrierIds: [],
  ...more,
});
