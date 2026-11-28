import type { VueWrapper } from "@vue/test-utils";

// Finds the image grid's thumbnails (ImageGrid.vue) by their images' names, on an item's page,
// a store's or the grid alone. A thumbnail's text holds more than its name, such as its
// description, so each is matched by its name alone.

/** The images' names, in the grid's order. */
export const thumbnails = (wrapper: VueWrapper) =>
  wrapper.findAll("[data-test=image] [data-test=name]").map((name) => name.text());

/** An image's thumbnail, found by its name. */
export function thumbnailOf(wrapper: VueWrapper, name: string) {
  const found = wrapper
    .findAll("[data-test=image]")
    .find((each) => each.get("[data-test=name]").text() === name);
  if (!found) throw new Error(`No thumbnail for ${name}`);
  return found;
}
