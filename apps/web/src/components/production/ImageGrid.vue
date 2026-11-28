<script setup lang="ts">
import {
  type DepartmentId,
  departments,
  FILE_LINK_SECONDS,
  type ItemFile,
  ItemImageLinks,
  type StoreImageRetirement,
} from "@app/shared";
import { FontAwesomeIcon } from "@fortawesome/vue-fontawesome";
import { computed, ref, useTemplateRef, watch } from "vue";
import EditButton from "@/components/common/EditButton.vue";
import { useImageViewer, type ViewerImage } from "@/composables/useImageViewer.ts";
import { loadData } from "@/services/load-data.ts";
import { fileLabel } from "@/utils/file-display.ts";
import { icons } from "@/utils/icons.ts";
import { inStoreFirst } from "@/utils/store-retirement.ts";
import RemoveFileButton from "./RemoveFileButton.vue";

// An item's or a store's images as square thumbnails, named beneath, each loading only as it
// nears the screen (production-image-gallery FR4, FR6, stores FR6). Every image's link comes
// from one request, asked again once they've lapsed. Choosing one opens the viewer, to swipe
// through the rest (FR8, FR9); one with no link to show it by is the page's to open, as a row
// is. Opening or downloading from the viewer (FR10), and removing or editing one (FR7, stores
// FR15), are the page's to handle too. A stores image's description shows beneath its name and
// in the viewer (stores FR17). A retired one is greyed, marked Retired, at the end of the grid,
// with its info in the viewer, and retiring and restoring one are the page's to handle (FR29,
// FR31, FR32). An item's images are never described or retired. A selectable grid, a store's,
// has a checkbox over each photo, to remove many at once (FR35); an item's never does.

type Image = Pick<ItemFile, "name"> & {
  description?: string | undefined;
  retired?: StoreImageRetirement | undefined;
};

const props = defineProps<{
  department: DepartmentId;
  /** Where to ask for a link to each image, from one request. */
  linksPath: string;
  images: readonly Image[];
  /** Links already in hand, from the request that listed the images, so the grid asks for
   *  fresh ones only once these lapse. */
  givenLinks?: ItemImageLinks["links"];
  /** Whoever may change the page gets a trash icon on each thumbnail. */
  mayRemove: boolean;
  /** Whoever may edit the images gets a pencil on each thumbnail and in the viewer: a store's
   *  images have details to edit, an item's don't. */
  mayEdit: boolean;
  /** Whoever may retire the images gets a Retire button on each in store, on its thumbnail and
   *  in the viewer, and Restore in a retired one's info: a store's, never an item's. */
  mayRetire: boolean;
  /** A delete is on its way, so the trash icons wait for it. */
  deleting: boolean;
  /** Why the last file chosen didn't open or download, which the viewer says while it's open. */
  problem: string | undefined;
  /** A checkbox over each photo, ticking the names in `selected`. */
  selectable?: boolean;
}>();
const selected = defineModel<readonly string[]>("selected", { default: () => [] });
const emit = defineEmits<{
  choose: [image: Image];
  download: [image: Image];
  remove: [image: Image, event: MouseEvent];
  /** from: the image's pencil, which has focus again once the edit is done. */
  edit: [image: Image, from: HTMLElement];
  /** from: the image's Retire button, which has focus again if it's cancelled. */
  retire: [image: Image, from: HTMLElement];
  /** from: what opens the image, which has focus again once it's answered. */
  restore: [image: Image, from: HTMLElement];
}>();

// An image asked for a moment before its link lapsed can reach storage after it has.
const LAPSED_MS = (FILE_LINK_SECONDS - 60) * 1000;

const named = computed(() => departments[props.department]);
const grid = useTemplateRef("grid");
// In the grid's order: those in store, then the retired.
const shown = computed(() => inStoreFirst(props.images));
const imageNamed = (name: string) => props.images.find((image) => image.name === name);

// The names ticked, in the grid's order.
function tick(name: string, ticked: boolean) {
  const after = new Set(selected.value);
  if (ticked) after.add(name);
  else after.delete(name);
  selected.value = shown.value.map((image) => image.name).filter((each) => after.has(each));
}
const tickedOf = (event: Event) => event.target instanceof HTMLInputElement && event.target.checked;

type HandedOver = "edit" | "retire" | "restore";

// Hands the page an edit, retirement or restore of the image, with the control on its
// thumbnail to give focus back to.
function handOver(kind: HandedOver, image: Image, control: EventTarget | null | undefined) {
  if (!(control instanceof HTMLElement)) return;
  if (kind === "edit") emit("edit", image, control);
  else if (kind === "retire") emit("retire", image, control);
  else emit("restore", image, control);
}

// The same, from the viewer, for the image of that name: `selector` names its control.
function thumbnailControl(kind: HandedOver, name: string, selector: string) {
  const at = shown.value.findIndex((image) => image.name === name);
  const image = shown.value[at];
  const control = grid.value?.querySelectorAll("li")[at]?.querySelector(selector);
  if (image) handOver(kind, image, control);
}

// The viewer's Open and Download are a row's, for the image shown; its Edit and Retire are the
// image's thumbnail's, and its Restore is the page's.
const viewer = useImageViewer(() => `${named.value.name} images`, {
  open(name) {
    const image = imageNamed(name);
    if (image) emit("choose", image);
  },
  download(name) {
    const image = imageNamed(name);
    if (image) emit("download", image);
  },
  // A getter, read as each viewer opens, so whether it has an Edit follows mayEdit, which can
  // change after the grid is set up, as when someone signs in.
  get edit() {
    if (!props.mayEdit) return undefined;
    return (name: string) => thumbnailControl("edit", name, ".thumb-edit");
  },
  get retire() {
    if (!props.mayRetire) return undefined;
    return (name: string) => thumbnailControl("retire", name, ".thumb-retire");
  },
  get restore() {
    if (!props.mayRetire) return undefined;
    return (name: string) => thumbnailControl("restore", name, ".thumb-open");
  },
});
watch(
  () => props.problem,
  (problem) => viewer.say(problem),
);
const links = ref(new Map<string, string>());
// Whether the links have been answered, so a square with none shows the icon, not a gap.
const answered = ref(false);
// Images that won't load with a fresh link: damaged, or gone since the list.
const broken = ref(new Set<string>());
// Images shown already, which keep their link when the others get fresh ones, so the browser
// needn't fetch them again.
const loaded = new Set<string>();
let askedAt = 0;
let asks = 0;
let asking: Promise<void> | undefined;

// Starts an ask for links, which are fresh from now.
function beginAsk() {
  askedAt = Date.now();
  return ++asks;
}

// Takes the links an ask got, unless a later ask has begun since: an earlier ask answering
// late mustn't undo a later one. Images already shown keep their links.
function answerWith(ask: number, given: ItemImageLinks["links"] = []) {
  answered.value = true;
  if (ask !== asks) return;
  const linkOf = (name: string, url: string) =>
    loaded.has(name) ? (links.value.get(name) ?? url) : url;
  links.value = new Map(given.map(({ name, url }) => [name, linkOf(name, url)]));
}

async function askForLinks() {
  const ask = beginAsk();
  try {
    answerWith(ask, (await loadData(props.linksPath, ItemImageLinks))?.links);
  } catch {
    // The links already given stay. With none, every square shows the icon, and each image
    // still opens as a row's would.
    answered.value = true;
  }
}

function askAfresh() {
  const ask = askForLinks().finally(() => {
    if (asking === ask) asking = undefined;
  });
  asking = ask;
}

// Links that haven't lapsed: fresh ones if they have, shared with whatever else asks meanwhile.
async function freshLinks() {
  if (!asking && Date.now() - askedAt < LAPSED_MS) return;
  if (!asking) askAfresh();
  while (asking) await asking;
}

// An image that won't load with a lapsed link gets a fresh one; one that won't load with a
// fresh link shows the icon.
async function failed(name: string, event: Event) {
  const tried =
    event.currentTarget instanceof HTMLImageElement
      ? event.currentTarget.getAttribute("src")
      : null;
  // A fresher link is already on the image, which the browser is trying instead.
  if (tried !== links.value.get(name)) return;
  await freshLinks();
  if (links.value.get(name) === tried) broken.value.add(name);
}

const urlOf = (name: string) => (broken.value.has(name) ? undefined : links.value.get(name));

// What opens the image, named for it, and said to be retired if it is, as its pill shows.
function openLabel({ name, retired }: Image) {
  const opens = urlOf(name) ? `View ${name}` : fileLabel(name, props.department);
  return retired ? `${opens}, retired` : opens;
}

async function view(image: Image) {
  if (urlOf(image.name)) await freshLinks();
  const viewed = viewable();
  const index = viewed.findIndex(({ name }) => name === image.name);
  if (index < 0) {
    emit("choose", image);
    return;
  }
  try {
    await viewer.open(viewed, index);
  } catch {
    // Its code wouldn't load, as when a release replaces it while the page is open.
    emit("choose", image);
  }
}

// The images with a link to show them by, each sized from its thumbnail if that has loaded.
function viewable(): ViewerImage[] {
  const thumbnails = grid.value?.querySelectorAll<HTMLElement>(".thumb-open") ?? [];
  return shown.value.flatMap(({ name, description, retired }, at) => {
    const src = urlOf(name);
    const thumbnail = thumbnails[at];
    if (!src || !thumbnail) return [];
    const img = thumbnail.querySelector("img");
    const size = { width: img?.naturalWidth ?? 0, height: img?.naturalHeight ?? 0 };
    return [{ name, src, ...size, thumbnail, description, retired }];
  });
}

// A new image, after an upload, needs a link of its own: one given with it, or a fresh ask,
// as a request already on its way for a lapse won't have it. The viewer closes, as what it
// shows may have gone.
watch(
  () => props.images.map((image) => image.name).join("/"),
  () => {
    viewer.close();
    broken.value.clear();
    // Links given with the images are as good as an answer just now.
    if (props.givenLinks) answerWith(beginAsk(), props.givenLinks);
    else askAfresh();
  },
  { immediate: true },
);
</script>

<template>
  <!-- An explicit list role: Safari drops list semantics once bullets are styled away. -->
  <ul ref="grid" class="thumb-grid" role="list" :aria-label="`${named.name} images`">
    <li
      v-for="image in shown"
      :key="image.name"
      :class="{ 'thumb-retired': image.retired, 'thumb-selected': selected.includes(image.name) }"
      data-test="image"
    >
      <!-- First, in a row of their own above the square, as a row's come first: beside what
           opens the image rather than in it, so choosing one never does the other. The pencil,
           Retire, then the trash icon. -->
      <div v-if="mayEdit || mayRetire || mayRemove" class="thumb-icons">
        <EditButton
          v-if="mayEdit"
          class="thumb-edit"
          :label="`Edit ${image.name}`"
          tooltip="Edit image"
          :disabled="deleting"
          @click="handOver('edit', image, $event.currentTarget)"
        />
        <button
          v-if="mayRetire && !image.retired"
          type="button"
          class="icon-button thumb-retire"
          data-test="retire"
          :aria-label="`Retire ${image.name}`"
          data-tooltip="Retire image"
          :disabled="deleting"
          @click="handOver('retire', image, $event.currentTarget)"
        >
          <FontAwesomeIcon :icon="icons.retire" />
        </button>
        <RemoveFileButton
          v-if="mayRemove"
          :name="image.name"
          :disabled="deleting"
          @remove="emit('remove', image, $event)"
        />
      </div>
      <!-- The checkbox sits over the photo's corner, outside what opens it, and before it. -->
      <div class="thumb-photo">
        <label v-if="selectable" class="thumb-select">
          <input
            type="checkbox"
            :aria-label="`Select ${image.name}`"
            :checked="selected.includes(image.name)"
            @change="tick(image.name, tickedOf($event))"
          />
        </label>
        <button
          type="button"
          class="thumb-open"
          :aria-label="openLabel(image)"
          @click="view(image)"
        >
          <span class="thumb-square">
            <img
              v-if="urlOf(image.name)"
              :src="urlOf(image.name)"
              alt=""
              loading="lazy"
              decoding="async"
              @load="loaded.add(image.name)"
              @error="failed(image.name, $event)"
            />
            <FontAwesomeIcon v-else-if="answered" :icon="icons.imageFile" class="file-icon" />
          </span>
          <span class="thumb-name" data-test="name">{{ image.name }}</span>
          <!-- On a line of its own, so the name keeps the tile's whole width. -->
          <span v-if="image.retired" class="thumb-retired-mark">
            <span class="pill" data-test="retired">Retired</span>
          </span>
          <span v-if="image.description" class="thumb-description" data-test="description">{{
            image.description
          }}</span>
        </button>
      </div>
    </li>
  </ul>
</template>
