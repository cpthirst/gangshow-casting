import { describe, expect, it, vi } from "vitest";
import { CAST_FLOW_PLACES, UNTIMED_ITEM_MINUTES } from "./cast-flow.ts";
import { departmentPages } from "./departments.ts";
import { accessLabel, helpFor, pageHelp, permissionHelp, whoCanChange } from "./help.ts";
import { icons } from "./icons.ts";

// A shared list in which Tech, not Stage, shares the props with the Director, and changes the
// Props store.
vi.mock("@app/shared", async (importOriginal) => {
  const shared = await importOriginal<typeof import("@app/shared")>();
  const props = { ...shared.departments.props, permissions: ["tech", "director"] };
  const propsStore = { ...shared.stores.props, changedBy: ["tech"] };
  return {
    ...shared,
    departments: { ...shared.departments, props },
    stores: { ...shared.stores, props: propsStore },
  };
});

describe("Help's Permissions lines", () => {
  const storesIn = (name: string) => {
    const does = permissionHelp.find((line) => line.name === name)?.does ?? "";
    // The stores named in the line's stores clause, which follows the pages it changes.
    const clause = /, (?:and the (.+?) stores?|but none of the stores)\./.exec(does);
    return clause?.[1]?.split(/, | and /) ?? (clause ? [] : undefined);
  };

  it("name the stores each permission changes, as the shared list of stores says", () => {
    expect(["Stage", "Tech", "Wardrobe", "Director"].map(storesIn)).toEqual([
      ["Scenery"],
      ["Props"],
      ["Wardrobe"],
      [],
    ]);
  });
});

describe("Help's access labels", () => {
  it("name whoever the shared list says may change a department", () => {
    const propsPage = pageHelp.find(({ page }) => page === "props-item");
    const changing = propsPage?.lines.flatMap(({ access, changeAccess = access }) =>
      changeAccess === "everyone" ? [] : [accessLabel(changeAccess)],
    );

    expect(changing).toEqual(Array(4).fill("Accounts with Tech or Director, and admins"));
  });
});

describe("Who can change a page, in its Help", () => {
  it("names whoever the shared list says may change the page's department", () => {
    expect(whoCanChange(helpFor("props-item"))).toBe(
      "Only Tech, Director and admins can change the props.",
    );
  });

  it.each([
    ["casting-item", "Only Casting and admins can change the casting."],
    ["scenery-item", "Only Stage, Tech, Director and admins can change the scenery."],
    ["sfx-item", "Only Tech, Director and admins can change the SFX."],
    ["mic-plot-item", "Only Tech, Director and admins can change the mic plot."],
    ["wardrobe-item", "Only Wardrobe, Director and admins can change the wardrobe."],
  ])("names who can change the %s page", (page, line) => {
    expect(whoCanChange(helpFor(page))).toBe(line);
  });

  it("says only admins can change the running order, labelling each change Admins only", () => {
    const help = helpFor("running-order");
    const changing = help.lines.filter(({ access }) => access !== "everyone");

    expect(whoCanChange(help)).toBe("Only admins can change the running order.");
    expect(changing.length).toBeGreaterThan(0);
    for (const { access } of changing) expect(accessLabel(access)).toBe("Admins only");
  });

  it("says in the running order's summary that an admin saves the changes", () => {
    expect(helpFor("running-order").summary).toBe(
      "The show's items in the order they're performed. Changes stay on your screen until an admin saves them.",
    );
  });

  it("says nothing for a page no department owns", () => {
    expect(whoCanChange(helpFor("production-overview"))).toBeUndefined();
  });
});

describe("The department switch, in Help", () => {
  const switchLine = (page: string) =>
    helpFor(page).lines.find(({ name }) => name === "Departments");

  it.each(departmentPages.map(({ route }) => route))(
    "is on the %s page's Help, with every department's icon",
    (page) => {
      expect(switchLine(page)?.icons).toEqual(departmentPages.map(({ icon }) => icon));
    },
  );

  it("isn't on the Casting item page's Help", () => {
    expect(switchLine("casting-item")).toBeUndefined();
  });
});

describe("The Cast page's Help", () => {
  it("says moving someone to another gang takes them out of roles in items not for it", () => {
    const edit = helpFor("cast").lines.find(({ name }) => name === "Edit");

    expect(edit?.does).toMatch(/gang[^.]*roles/);
  });
});

describe("The Running order page's Help", () => {
  it("says saving an item for another gang takes anyone not in it out of its roles", () => {
    const edit = helpFor("running-order").lines.find(({ name }) => name === "Edit");

    expect(edit?.does).toMatch(/gang[^.]*roles/);
  });
});

describe("The Casting item page's Help", () => {
  it("says the cast search offers only the item's gang", () => {
    const search = helpFor("casting-item").lines.find(({ name }) => name === "Cast member");

    expect(search?.does).toMatch(/gang/);
  });
});

describe("The Cast page's Help", () => {
  it("describes the Junior and the Senior gang", () => {
    const gang = helpFor("cast").lines.find(({ name }) => name === "Gang")?.does ?? "";

    for (const words of ["Junior", "Beavers", "Cubs", "Senior", "Scouts", "Explorers", "Network"])
      expect(gang).toContain(words);
    expect(gang).toMatch(/no section/);
  });
});

describe("Cast flow's Help", () => {
  const { lines } = helpFor("cast-flow");

  it("describes each place as its graph's heading does, from the same list", () => {
    for (const { name, description } of CAST_FLOW_PLACES) {
      expect(lines).toContainEqual(expect.objectContaining({ name, does: description }));
    }
  });

  it("gives the length taken for an untimed item, and says the counts are estimates", () => {
    const isPlace = (name: string) => CAST_FLOW_PLACES.some((place) => place.name === name);
    const rest = lines.filter(({ name }) => !isPlace(name)).map(({ does }) => does);

    expect(rest.some((line) => line.includes(`${UNTIMED_ITEM_MINUTES} minutes`))).toBe(true);
    expect(rest.some((line) => /estimate/i.test(line))).toBe(true);
  });

  it("says where to read the counts at a moment and at each item's start", () => {
    expect(
      lines.map(({ does }) => does).some((line) => /hover/i.test(line) && /table/i.test(line)),
    ).toBe(true);
  });
});

describe("The file departments' Help", () => {
  const linesOf = (page: string) => helpFor(page).lines;

  it.each(["scenery-item", "sfx-item", "wardrobe-item"])(
    "describes the %s page's images, with its viewer's Open and Download, for everyone",
    (page) => {
      // Where it sits is in the Help page's list of each department's entries.
      const images = linesOf(page).find(({ name }) => name === "Images");
      expect(images?.access).toBe("everyone");
      expect(images?.icons).toEqual([icons.openInTab, icons.download]);
    },
  );

  it("says Remove takes a thumbnail's image as well as a row's file, for good", () => {
    const remove = linesOf("scenery-item").find(({ name }) => name === "Remove")?.does;

    expect(remove).toMatch(/thumbnail/);
    expect(remove).toMatch(/can't be brought back/);
  });

  it.each(["scenery-item", "sfx-item", "wardrobe-item"])(
    "says the %s page takes many files at once",
    (page) => {
      const add = linesOf(page).find(({ name }) => name === "Add a file")?.does;

      expect(add).toMatch(/many at once/);
    },
  );
});

describe("The store page's Help", () => {
  const help = helpFor("store");

  it("is one entry for every store's page", () => {
    expect(pageHelp.filter(({ page }) => page === "store")).toHaveLength(1);
  });

  it("says the store holds photos, which stay whichever year is open", () => {
    expect(help.summary).toMatch(/in store/);
    expect(help.summary).toMatch(/year/);
  });

  it("says who can change each store, as the shared list of stores says", () => {
    expect(whoCanChange(help)).toBe(
      "Only Stage and admins can change the Scenery store. Only Tech and admins can change the Props store. Only Wardrobe and admins can change the Wardrobe store.",
    );
  });

  it("labels each change with whoever can change the store", () => {
    const changing = help.lines.filter(({ access }) => access !== "everyone");

    expect(changing.length).toBeGreaterThan(0);
    for (const { access } of changing) expect(access).toBe("store");
  });

  it("says not to photograph cast members, or name them in descriptions or reasons", () => {
    expect(help.summary).toContain(
      "Never photograph cast members, or name them in a description or a reason for retiring.",
    );
  });

  it("describes adding many at once, the pencil, retiring, searching, selecting many and the catalogue", () => {
    const does = (icon: (typeof icons)[keyof typeof icons]) =>
      help.lines.find((line) => line.icons?.includes(icon))?.does ?? "";

    expect(help.lines.map(({ does }) => does).join(" ")).toMatch(/many at once/);
    expect(does(icons.edit)).toMatch(/description/);
    expect(does(icons.retire)).toMatch(/Restore/);
    expect(does(icons.clearSelection)).toMatch(/Select all/);
    expect(does(icons.clearSelection)).toMatch(/Retire/);
    expect(does(icons.clearSelection)).toMatch(/Remove/);
    expect(does(icons.exportWord)).toMatch(/four/);
    expect(does(icons.exportWord)).toMatch(/retired/i);
    expect(help.lines.some(({ name }) => /search/i.test(name))).toBe(true);
  });
});

describe("The Stores overview's Help", () => {
  it("says Stores belongs to the show, not to any production year", () => {
    const help = helpFor("stores-overview");

    expect(help.summary).toMatch(/year/);
  });
});

describe("The Productions page's Help", () => {
  const line = (name: string) => helpFor("productions").lines.find((l) => l.name === name);

  it("describes the costume sheets form, for admins: its fields, where it prints and that it carries over", () => {
    const costumeSheets = line("Costume sheets");

    expect(costumeSheets?.access).toBe("admins");
    expect(costumeSheets?.does).toMatch(/Instructions/);
    expect(costumeSheets?.does).toMatch(/Wardrobe contact email/);
    expect(costumeSheets?.does).toMatch(/every costume sheet/);
    expect(costumeSheets?.does).toMatch(/new production/);
  });

  it("says a new production starts with the newest one's costume sheets", () => {
    expect(line("Add production")?.does).toMatch(/costume sheets/i);
  });
});
