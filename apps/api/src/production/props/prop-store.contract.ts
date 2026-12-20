import type { Prop, PropList, Role } from "@app/shared";
import { expect, it } from "vitest";
import type { PropStore } from "./prop-store.ts";

const aRole = (id: number, castMemberIds: number[]): Role => ({
  id,
  itemId: "village-square",
  name: `Role ${id}`,
  size: "ensemble",
  castMemberIds,
  revision: 1,
});

const aProp = (id: number, name: string, roleIds: number[], carrierIds: number[]): Prop => ({
  id,
  itemId: "village-square",
  name,
  quantity: carrierIds.length,
  roleIds,
  carrierIds,
});

/** The rules every prop store keeps, run against each implementation. `make` gives a store
 *  already holding the props given. */
export function behavesAsAPropStore(make: (saved: PropList[]) => Promise<PropStore>) {
  it("has no props for a production nobody has added any to", async () => {
    expect(await (await make([])).list("2027")).toEqual({ productionId: "2027", props: [] });
  });

  it("lists every item's props", async () => {
    const props = [
      {
        id: 1,
        itemId: "pirate-sketch",
        name: "Treasure chest",
        quantity: 1,
        roleIds: [],
        carrierIds: [],
      },
      { id: 2, itemId: "finale", name: "Confetti", quantity: 1, roleIds: [], carrierIds: [] },
    ];
    const store = await make([{ productionId: "2027", props }]);

    // In no particular order (DynamoDB returns them in key order): pages count them by item.
    const listed = (await store.list("2027")).props;
    expect([...listed].sort((a, b) => a.id - b.id)).toEqual(props);
  });

  it("keeps each production's props apart", async () => {
    const store = await make([
      {
        productionId: "2027",
        props: [
          { id: 1, itemId: "finale", name: "Confetti", quantity: 1, roleIds: [], carrierIds: [] },
        ],
      },
    ]);

    expect((await store.list("2028")).props).toEqual([]);
  });

  it("adds a prop to an item, giving it an id, and lists it after", async () => {
    const store = await make([]);

    const added = await store.add("2027", "pirate-sketch", {
      name: "Treasure chest",
      quantity: 1,
      roleIds: [],
      carrierIds: [],
    });

    expect(added).toEqual({
      id: 1,
      itemId: "pirate-sketch",
      name: "Treasure chest",
      quantity: 1,
      roleIds: [],
      carrierIds: [],
    });
    expect((await store.list("2027")).props).toEqual([added]);
  });

  it("keeps the roles a prop is linked to", async () => {
    const store = await make([]);

    const added = await store.add("2027", "pirate-sketch", {
      name: "Telescope",
      quantity: 1,
      roleIds: [3, 1],
      carrierIds: [],
    });

    expect(added.roleIds).toEqual([3, 1]);
    expect((await store.list("2027")).props[0]?.roleIds).toEqual([3, 1]);
  });

  it("keeps a prop's quantity", async () => {
    const store = await make([]);

    const added = await store.add("2027", "village-square", {
      name: "Umbrella",
      quantity: 10,
      roleIds: [],
      carrierIds: [],
    });

    expect(added.quantity).toBe(10);
    expect((await store.list("2027")).props[0]?.quantity).toBe(10);
  });

  it("keeps a prop's note", async () => {
    const store = await make([]);
    const note = "Borrowed from 3rd Chester";

    const added = await store.add("2027", "pirate-sketch", {
      name: "Treasure chest",
      quantity: 1,
      roleIds: [],
      carrierIds: [],
      note,
    });

    expect(added.note).toBe(note);
    expect((await store.list("2027")).props[0]?.note).toBe(note);
  });

  it("gives each new prop an id no other prop in the production has", async () => {
    const store = await make([
      {
        productionId: "2027",
        props: [
          { id: 4, itemId: "finale", name: "Confetti", quantity: 1, roleIds: [], carrierIds: [] },
        ],
      },
    ]);

    const first = await store.add("2027", "pirate-sketch", {
      name: "Treasure chest",
      quantity: 1,
      roleIds: [],
      carrierIds: [],
    });
    const second = await store.add("2027", "pirate-sketch", {
      name: "Parrot",
      quantity: 1,
      roleIds: [],
      carrierIds: [],
    });

    expect(new Set([4, first.id, second.id]).size).toBe(3);
    expect((await store.list("2027")).props).toHaveLength(3);
  });

  it("adds a prop to its own production only", async () => {
    const store = await make([]);

    await store.add("2027", "finale", {
      name: "Confetti",
      quantity: 1,
      roleIds: [],
      carrierIds: [],
    });

    expect((await store.list("2028")).props).toEqual([]);
  });

  it("replaces a prop's name and roles, keeping its id and item", async () => {
    const store = await make([
      {
        productionId: "2027",
        props: [
          {
            id: 1,
            itemId: "pirate-sketch",
            name: "Telescope",
            quantity: 1,
            roleIds: [1],
            carrierIds: [],
          },
          {
            id: 2,
            itemId: "pirate-sketch",
            name: "Parrot",
            quantity: 1,
            roleIds: [],
            carrierIds: [],
          },
        ],
      },
    ]);

    const updated = await store.update("2027", 1, {
      name: "Spyglass",
      quantity: 1,
      roleIds: [2],
      carrierIds: [],
    });

    const expected = {
      id: 1,
      itemId: "pirate-sketch",
      name: "Spyglass",
      quantity: 1,
      roleIds: [2],
      carrierIds: [],
    };
    expect(updated).toEqual(expected);
    const listed = (await store.list("2027")).props;
    expect([...listed].sort((a, b) => a.id - b.id)).toEqual([
      expected,
      { id: 2, itemId: "pirate-sketch", name: "Parrot", quantity: 1, roleIds: [], carrierIds: [] },
    ]);
  });

  it("changes a prop's quantity", async () => {
    const store = await make([
      {
        productionId: "2027",
        props: [
          {
            id: 1,
            itemId: "village-square",
            name: "Umbrella",
            quantity: 10,
            roleIds: [],
            carrierIds: [],
          },
        ],
      },
    ]);

    const updated = await store.update("2027", 1, {
      name: "Umbrella",
      quantity: 6,
      roleIds: [],
      carrierIds: [],
    });

    expect(updated).toMatchObject({ quantity: 6 });
    expect((await store.list("2027")).props[0]?.quantity).toBe(6);
  });

  it("changes and clears a prop's note", async () => {
    const store = await make([]);
    const chest = { name: "Treasure chest", quantity: 1, roleIds: [], carrierIds: [] };
    const added = await store.add("2027", "pirate-sketch", { ...chest, note: "Borrowed" });

    expect(await store.update("2027", added.id, { ...chest, note: "Stage left" })).toMatchObject({
      note: "Stage left",
    });
    await store.update("2027", added.id, { ...chest, note: "" });

    expect((await store.list("2027")).props[0]?.note).toBe("");
  });

  it("keeps a prop's note when an edit leaves it out", async () => {
    const store = await make([]);
    const chest = { name: "Treasure chest", quantity: 1, roleIds: [], carrierIds: [] };
    const added = await store.add("2027", "pirate-sketch", { ...chest, note: "Borrowed" });

    await store.update("2027", added.id, { ...chest, name: "Chest" });

    expect((await store.list("2027")).props[0]).toMatchObject({ name: "Chest", note: "Borrowed" });
  });

  it("keeps and changes who carries a prop", async () => {
    const store = await make([]);
    const basket = { name: "Bread basket", quantity: 1, roleIds: [4], carrierIds: [3] };
    const added = await store.add("2027", "village-square", basket);
    expect(added.carrierIds).toEqual([3]);

    const updated = await store.update("2027", added.id, { ...basket, carrierIds: [5] });

    expect(updated).toMatchObject({ carrierIds: [5] });
    expect((await store.list("2027")).props[0]?.carrierIds).toEqual([5]);
  });

  it("takes off every carrier who no longer plays one of the prop's roles", async () => {
    // Made-up ids: Jo (3) and Kim (4) are villagers; Sam (1) was the baker, now removed.
    const villagers: Role = { ...aRole(10, [3, 4]), name: "Villagers" };
    const lantern = aProp(1, "Lantern", [10, 11], [3, 1, 5]);
    const telescope = aProp(2, "Telescope", [10], [4]);
    const store = await make([{ productionId: "2027", props: [lantern, telescope] }]);

    await store.dropStrayCarriers("2027", [villagers]);

    const props = (await store.list("2027")).props;
    expect(props.find(({ id }) => id === 1)).toEqual({ ...lantern, carrierIds: [3] });
    expect(props.find(({ id }) => id === 2)).toEqual(telescope);
  });

  it("takes off a carrier who moves into one of the prop's named parts", async () => {
    // Kim (4) leaves Villagers to be the baker, who always carries it (production-props FR26).
    const villagers = aRole(10, [3]);
    const baker: Role = { ...aRole(11, [4]), size: "lead" };
    const lantern = aProp(1, "Lantern", [10, 11], [4]);
    const store = await make([{ productionId: "2027", props: [lantern] }]);

    await store.dropStrayCarriers("2027", [villagers, baker]);

    expect((await store.list("2027")).props[0]?.carrierIds).toEqual([]);
  });

  it("drops stray carriers in that production only", async () => {
    const basket = aProp(1, "Bread basket", [10], [4]);
    const store = await make([
      { productionId: "2027", props: [basket] },
      { productionId: "2028", props: [basket] },
    ]);

    await store.dropStrayCarriers("2027", []);

    expect((await store.list("2027")).props[0]?.carrierIds).toEqual([]);
    expect((await store.list("2028")).props[0]?.carrierIds).toEqual([4]);
  });

  it("deletes the props of every item not kept, in that production only", async () => {
    // Made-up id: Alex (1) carries the cutlass.
    const cutlass = { ...aProp(1, "Cutlass", [], [1]), itemId: "pirate-sketch" };
    const confetti = { ...aProp(2, "Confetti", [], [2]), itemId: "finale" };
    const store = await make([
      { productionId: "2027", props: [cutlass, confetti] },
      { productionId: "2028", props: [cutlass] },
    ]);

    await store.keepOnlyItems("2027", ["finale"]);

    expect((await store.list("2027")).props).toEqual([confetti]);
    expect((await store.list("2028")).props).toEqual([cutlass]);
  });

  it("never reuses the id of a prop deleted with its item", async () => {
    const store = await make([
      { productionId: "2027", props: [{ ...aProp(1, "Cutlass", [], [1]), itemId: "cut" }] },
    ]);

    await store.keepOnlyItems("2027", []);
    const added = await store.add("2027", "finale", {
      name: "Confetti",
      quantity: 1,
      roleIds: [],
      carrierIds: [],
    });

    expect(added.id).not.toBe(1);
  });

  it("refuses to update a prop that isn't there, adding nothing", async () => {
    const store = await make([]);

    expect(
      await store.update("2027", 1, { name: "Spyglass", quantity: 1, roleIds: [], carrierIds: [] }),
    ).toBe("not-found");
    expect((await store.list("2027")).props).toEqual([]);
  });

  it("removes a prop, leaving the others", async () => {
    const parrot = {
      id: 2,
      itemId: "pirate-sketch",
      name: "Parrot",
      quantity: 1,
      roleIds: [],
      carrierIds: [],
    };
    const store = await make([
      {
        productionId: "2027",
        props: [
          {
            id: 1,
            itemId: "pirate-sketch",
            name: "Telescope",
            quantity: 1,
            roleIds: [],
            carrierIds: [],
          },
          parrot,
        ],
      },
    ]);

    expect(await store.remove("2027", 1)).toBe("removed");
    expect((await store.list("2027")).props).toEqual([parrot]);
  });

  it("refuses to remove a prop that isn't there", async () => {
    const store = await make([]);

    expect(await store.remove("2027", 1)).toBe("not-found");
  });

  it("never reuses a removed prop's id", async () => {
    const store = await make([]);
    const first = await store.add("2027", "finale", {
      name: "Confetti",
      quantity: 1,
      roleIds: [],
      carrierIds: [],
    });

    await store.remove("2027", first.id);
    const second = await store.add("2027", "finale", {
      name: "Streamers",
      quantity: 1,
      roleIds: [],
      carrierIds: [],
    });

    expect(second.id).not.toBe(first.id);
  });
}
