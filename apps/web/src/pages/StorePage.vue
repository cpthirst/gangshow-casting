<script setup lang="ts">
import { departments, ItemImageLinks, type StoreId, stores, storeTitle } from "@app/shared";
import { FontAwesomeIcon } from "@fortawesome/vue-fontawesome";
import { computed, nextTick, ref, shallowRef, useId, useTemplateRef, watch } from "vue";
import FilterBar from "@/components/common/FilterBar.vue";
import PageTitle from "@/components/common/PageTitle.vue";
import FileUpload from "@/components/production/FileUpload.vue";
import ImageGrid from "@/components/production/ImageGrid.vue";
import StoreImageDialog from "@/components/production/StoreImageDialog.vue";
import StoreRetireDialog from "@/components/production/StoreRetireDialog.vue";
import { useConfirm } from "@/composables/useConfirm.ts";
import { useExports } from "@/composables/useExports.ts";
import { dropThenRefocus, useFileRemoval } from "@/composables/useFileRemoval.ts";
import { showPageTitle } from "@/router/index.ts";
import { goneSinceLoaded, manyProblem, openOrDownload } from "@/services/file-open.ts";
import { loadData, refusalMessage } from "@/services/load-data.ts";
import {
  storeImageLinkPath,
  storeImageLinksPath,
  storeImagePath,
  storeRetirementPath,
  storeUploadsPath,
} from "@/services/production.ts";
import { apiFetch, canChangeStore, sendJson } from "@/services/sign-in.ts";
import { downloadStoreCatalogue } from "@/services/word-export.ts";
import { opensInBrowser, sortFiles } from "@/utils/file-display.ts";
import { counted, textMatches } from "@/utils/filter.ts";
import { icons } from "@/utils/icons.ts";
import { sendEach } from "@/utils/send-each.ts";
import { storeImageEditFrom } from "@/utils/store-image-edit.ts";
import { inStoreFirst, retirementFrom } from "@/utils/store-retirement.ts";

// One of the show's stores, from the shared list (stores FR3): its images in the gallery's
// grid and viewer, from one request for their links (FR6), whichever production is open, as
// stores belong to none (FR2, ADR 0043). Those who may change the store add images through the
// shared upload area, which takes only images here, remove them with the trash icon an item's
// thumbnails have, rename and describe them from a pencil on each thumbnail and in the viewer,
// and retire them from a Retire button beside it, restoring them from the viewer's info
// (FR4, FR12, FR15, FR16, FR19, FR29 to FR32). A search above the grid narrows it, and the
// viewer, to the images whose name or description holds what's typed, retired ones included,
// in the browser (FR33). Their checkboxes tick images to remove at once, from a Remove button
// beside the search, keeping ticked only what the search shows (FR35), and to retire at once;
// Select all ticks everything the search shows, and Clear selection unticks it (FR36).
// Everyone can export a store with images as a Word catalogue, built in the browser (FR20 to
// FR22, FR24; ADR 0022).

const props = defineProps<{ store: StoreId }>();

type Links = ItemImageLinks["links"];
type Described = Pick<Links[number], "name" | "description">;
type Field = "name" | "on" | "reason";
type State = { status: "loading" } | { status: "error" } | { status: "loaded"; links: Links };

const state = ref<State>({ status: "loading" });
const title = computed(() => storeTitle(props.store));
// What each image shows, as what's ticked is counted: "Retire 2 props".
const item = computed(() => stores[props.store].item);
// Why the last image chosen in the viewer didn't open, download or delete, or the last upload
// failed.
const problem = ref<string>();
const { deleting, remove: removeFile, removeMany } = useFileRemoval();
// The images ticked, in the grid's order, for this visit to this store only.
const ticked = ref<string[]>([]);
// The dialog open, editing or retiring an image or retiring the ticked ones, and the button it
// was opened from, which has focus again once it closes.
const editing = shallowRef<
  | { dialog: "edit" | "retire"; image: Described; from: HTMLElement }
  | { dialog: "retire-ticked"; from: HTMLElement }
>();
// The image the open dialog edits or retires, if it's for one.
const editedName = () => {
  const open = editing.value;
  return open && "image" in open ? open.image.name : undefined;
};
const saving = ref(false);
// Why what's typed can't be saved, by field, and why the last save failed.
const fieldErrors = ref<Partial<Record<Field, string>>>({});
const editError = ref("");
const askToConfirm = useConfirm();
const uid = useId();

const searched = ref("");
const searchField = useTemplateRef("searchField");
const searching = computed(() => searched.value.trim() !== "");
const found = computed(() =>
  state.value.status === "loaded"
    ? state.value.links.filter((link) => textMatches(searched.value, link.name, link.description))
    : [],
);
// The ticked images still in store, which Retire counts.
const tickedInStore = computed(() => {
  const names = new Set(ticked.value);
  return found.value
    .filter((link) => names.has(link.name) && !link.retired)
    .map(({ name }) => name);
});
const allTicked = computed(() => {
  const names = new Set(ticked.value);
  return found.value.every((link) => names.has(link.name));
});
// Each hides the button pressed: focus goes to the one shown in its place.
async function selectAll() {
  // In the grid's order, as ticking one at a time keeps them.
  ticked.value = inStoreFirst(found.value).map(({ name }) => name);
  await focusAction("clear-selection");
}
async function clearSelection() {
  ticked.value = [];
  await focusAction("select-all");
}
// One of the buttons beside the search, once shown, or the search if it isn't.
async function focusAction(action: string) {
  await nextTick();
  (document.querySelector<HTMLElement>(`main [data-test=${action}]`) ?? searchField.value)?.focus();
}

// A search, or an image gone, unticks what's no longer shown.
watch(found, (shown) => {
  const names = new Set(shown.map((link) => link.name));
  if (ticked.value.some((name) => !names.has(name))) {
    ticked.value = ticked.value.filter((name) => names.has(name));
  }
});

const { running, failed, announcement, run, clearFailure } = useExports<"catalogue">();
const exportButton = useTemplateRef("exportButton");
// How many images the last catalogue couldn't hold (FR23).
const missed = ref(0);

// The whole store, whatever the search shows, as it is in storage now. A store switched to
// meanwhile hears nothing of it.
function exportCatalogue() {
  const store = props.store;
  const current = () => props.store === store;
  missed.value = 0;
  const make = async () => {
    const made = await downloadStoreCatalogue(store);
    if (current()) missed.value = made?.missed ?? 0;
    return made !== undefined;
  };
  const done = "Catalogue exported.";
  const use = "word-store-catalogue";
  return run("catalogue", { make, done, use, current }, () => exportButton.value);
}

let loads = 0;

async function load() {
  const asked = ++loads;
  const store = props.store;
  try {
    const answer = await loadData(storeImageLinksPath(store), ItemImageLinks);
    // Another store, or a later look at this one, asked meanwhile: its answer wins.
    if (asked === loads) state.value = { status: "loaded", links: sortFiles(answer?.links ?? []) };
  } catch {
    if (asked === loads) state.value = { status: "error" };
  }
}

watch(
  () => props.store,
  () => {
    showPageTitle(title.value);
    state.value = { status: "loading" };
    problem.value = undefined;
    editing.value = undefined;
    searched.value = "";
    ticked.value = [];
    clearFailure("catalogue");
    missed.value = 0;
    void load();
  },
  { immediate: true },
);

// From the viewer's Open and Download, as an item's file page does. An image deleted since
// the page loaded says so, and the grid catches up with storage.
async function choose({ name }: { name: string }, download = false) {
  problem.value = undefined;
  const opens = !download && opensInBrowser(name, props.store);
  const path = storeImageLinkPath(props.store, name, { download });
  const chosen = await openOrDownload(name, path, opens);
  problem.value = chosen.problem;
  if (chosen.gone) await load();
}

// For everyone, for good (FR19), once confirmed. An image deleted since the page loaded says
// so, and the grid catches up with storage. A store switched to meanwhile isn't this one.
async function remove({ name }: { name: string }, event: MouseEvent) {
  const store = props.store;
  const removal = await removeFile(name, storeImagePath(store, name), event, drop(store, [name]));
  if (!removal || props.store !== store) return;
  problem.value = removal.problem;
  if (removal.gone) await load();
}

// For everyone, for good (FR35): the ticked images, from one confirmation. Those that couldn't
// be removed stay ticked; any deleted since the page loaded say so, and the grid catches up.
async function removeTicked(event: MouseEvent) {
  const store = props.store;
  const files = ticked.value.map((name) => ({
    name,
    path: storeImagePath(store, name),
    icon: controlOf(name, "[data-test=delete]") ?? undefined,
  }));
  const removal = await removeMany(files, item.value, event, (names) => drop(store, names)());
  if (!removal || props.store !== store) return;
  problem.value = removal.problem;
  if (removal.gone) await load();
}

// Takes images off the grid, unless another store has been switched to since.
const drop = (store: StoreId, names: readonly string[]) => () => {
  if (props.store !== store || state.value.status !== "loaded") return;
  state.value.links = state.value.links.filter((link) => !names.includes(link.name));
};

function startEditing(dialog: "edit" | "retire", image: Described, from: HTMLElement) {
  fieldErrors.value = {};
  editError.value = "";
  editing.value = { dialog, image, from };
}

function startRetiringTicked(event: MouseEvent) {
  if (!(event.currentTarget instanceof HTMLElement)) return;
  fieldErrors.value = {};
  editing.value = { dialog: "retire-ticked", from: event.currentTarget };
}

// Closes the dialog first: until it has gone, the page behind it can't take focus. Gives back
// the button it was opened from.
async function stopEditing() {
  const from = editing.value?.from;
  editing.value = undefined;
  await nextTick();
  return from;
}

// An edit can take the image out of the search, its button with it: focus goes to the search,
// kept as typed.
async function finishEditing() {
  const from = await stopEditing();
  (from?.isConnected ? from : searchField.value)?.focus();
}

// A new image shows even if the search wouldn't find it.
async function uploaded() {
  searched.value = "";
  await load();
}

// The link with its description replaced; "" leaves it none.
function describedAs(link: Links[number], description: string) {
  const { description: _old, ...undescribed } = link;
  return description ? { ...undescribed, description } : undescribed;
}

// Sends the open dialog's change, its Save waiting meanwhile, and hands `saved` the answer,
// which throws for one that failed: the dialog stays open, saying so. An image deleted since
// the page loaded closes it instead. A store switched to meanwhile isn't this one.
async function saveFromDialog(
  name: string,
  send: () => Promise<Response>,
  saved: (res: Response) => Promise<void>,
) {
  const store = props.store;
  saving.value = true;
  try {
    const res = await send();
    if (props.store !== store) return;
    if (res.status === 404) await goneWhileEditing(store, name);
    else await saved(res);
  } catch {
    editError.value = "Couldn't save the changes. Try again.";
  } finally {
    saving.value = false;
  }
}

// The dialog's image was deleted or renamed since the page loaded: the dialog closes, the page
// says so, and the grid catches up, focus going to the same kind of button nearby.
async function goneWhileEditing(store: StoreId, name: string) {
  const opener = editing.value?.dialog === "retire" ? ".thumb-retire" : ".thumb-edit";
  await dropThenRefocus(await stopEditing(), opener, drop(store, [name]));
  problem.value = goneSinceLoaded(name).problem;
  await load();
}

// For everyone (FR15, FR16), "" clearing the description. A new name renames the image, and
// the grid catches up with storage, which links it under its new name; a name already in the
// store is refused on its field.
async function save(typedName: string, typedDescription: string) {
  const name = editedName();
  if (name === undefined) return;
  const edit = storeImageEditFrom(name, typedName, typedDescription);
  fieldErrors.value = edit.ok ? {} : { name: edit.nameError };
  if (!edit.ok) return;
  const { request } = edit;
  const store = props.store;
  await saveFromDialog(
    name,
    () => sendJson(storeImagePath(store, name), "PUT", request),
    async (res) => {
      const refusal = res.status === 409 ? await refusalMessage(res) : undefined;
      if (refusal) {
        fieldErrors.value = { name: refusal };
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (request.name === name) {
        if (state.value.status === "loaded") {
          state.value.links = state.value.links.map((link) =>
            link.name === name ? describedAs(link, request.description) : link,
          );
        }
        await finishEditing();
        return;
      }
      await stopEditing();
      await load();
      await nextTick();
      (controlOf(request.name, ".thumb-edit") ?? searchField.value)?.focus();
    },
  );
}

// For everyone, keeping the image (FR29, FR30). The grid catches up with the API, and focus
// goes to the image, now at the end of the grid.
async function retire(on: string, typedReason: string) {
  const name = editedName();
  if (name === undefined) return;
  const retirement = retirementFrom(on, typedReason);
  fieldErrors.value = retirement.ok ? {} : retirement.errors;
  if (!retirement.ok) return;
  const store = props.store;
  await saveFromDialog(
    name,
    () => sendJson(storeRetirementPath(store, name), "PUT", retirement.request),
    async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await stopEditing();
      await load();
      await nextTick();
      controlOf(name, ".thumb-open")?.focus();
    },
  );
}

// For everyone, every ticked image in store at once, with one date and reason (FR36). Those
// that couldn't be retired stay ticked; any deleted since the page loaded say so. The grid
// catches up with the API, and focus goes to Select all, or to Retire while some are left.
// A store switched to meanwhile isn't this one.
async function retireTicked(on: string, typedReason: string) {
  const retirement = retirementFrom(on, typedReason);
  fieldErrors.value = retirement.ok ? {} : retirement.errors;
  if (!retirement.ok) return;
  const store = props.store;
  saving.value = true;
  const { gone, failed } = await sendEach(tickedInStore.value, (name) =>
    sendJson(storeRetirementPath(store, name), "PUT", retirement.request),
  );
  saving.value = false;
  if (props.store !== store) return;
  await stopEditing();
  ticked.value = failed;
  problem.value = manyProblem("retire", item.value, gone, failed.length);
  await load();
  await focusAction(failed.length > 0 ? "retire-selected" : "select-all");
}

// For everyone, once confirmed (FR32): the image goes back among the others in name order.
// from: what opens it, which keeps focus. An image deleted since the page loaded says so, and
// the grid catches up. A store switched to meanwhile isn't this one.
async function restore({ name }: { name: string }, from: HTMLElement) {
  const store = props.store;
  problem.value = undefined;
  if (!(await askToConfirm(`Restore ${name} to the store?`, "Restore image", from))) return;
  try {
    const res = await apiFetch(storeRetirementPath(store, name), { method: "DELETE" });
    if (props.store !== store) return;
    if (res.status === 404) problem.value = goneSinceLoaded(name).problem;
    else if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch {
    problem.value = `Couldn't restore ${name}. Try again.`;
    return;
  }
  await load();
  await nextTick();
  controlOf(name, ".thumb-open")?.focus();
}

// One of an image's controls on its thumbnail, the tile found by the image's name.
function controlOf(name: string, selector: string) {
  const tile = [...document.querySelectorAll("main [data-test=image]")].find(
    (each) => each.querySelector("[data-test=name]")?.textContent === name,
  );
  return tile?.querySelector<HTMLElement>(selector);
}
</script>

<template>
  <PageTitle
    :title="title"
    help="store"
    :may-change="canChangeStore(store)"
    help-label="Help for this store"
    help-title="Store help"
  />
  <p class="visually-hidden" role="status" data-test="announcement">{{ announcement }}</p>
  <p v-if="state.status === 'loading'">Loading…</p>
  <p v-else-if="state.status === 'error'" role="alert">Couldn't load the store's images.</p>
  <template v-else>
    <!-- A fresh instance per store, so a failed upload's Try again never reaches another. -->
    <FileUpload
      v-if="canChangeStore(store)"
      :key="store"
      :path="storeUploadsPath(store)"
      :names="state.links.map((link) => link.name)"
      :rule="stores[store].uploadRule"
      images-only
      @changed="uploaded"
      @problem="problem = $event"
    />
    <p v-if="problem" class="notice" role="alert" data-test="file-problem">{{ problem }}</p>
    <template v-if="state.links.length > 0">
      <div class="view-bar">
        <button
          ref="exportButton"
          type="button"
          class="word-export-button"
          :disabled="running !== undefined"
          @click="exportCatalogue">
          <FontAwesomeIcon :icon="icons.exportWord" />
          {{ running === "catalogue" ? "Exporting…" : "Export to Word" }}
        </button>
      </div>
      <p v-if="failed.catalogue" class="notice" role="alert" data-test="catalogue-error">
        Couldn't make the catalogue. Try again.
      </p>
      <p v-if="missed > 0" class="notice" role="alert" data-test="catalogue-missed">
        {{ counted(missed, "image") }} couldn't be added to the catalogue.
      </p>
      <FilterBar
        label="Search the store"
        clear-label="Clear"
        noun="image"
        :shown="found.length"
        :total="state.links.length"
        :filtered="searching"
        :selection-label="`${counted(ticked.length, item)} selected`"
        :selectable="canChangeStore(store)"
        @clear="searched = ''"
      >
        <div class="field">
          <label :for="`${uid}-search`">Name or description</label>
          <input
            :id="`${uid}-search`"
            ref="searchField"
            v-model="searched"
            name="search"
            type="search"
          />
        </div>
        <template v-if="canChangeStore(store)" #actions>
          <button v-if="!allTicked" type="button" data-test="select-all" @click="selectAll">
            Select all
          </button>
        </template>
        <template v-if="canChangeStore(store) && ticked.length > 0" #selection>
          <button
            type="button"
            class="icon-button"
            data-test="clear-selection"
            aria-label="Clear selection"
            data-tooltip="Clear selection"
            @click="clearSelection"
          >
            <FontAwesomeIcon :icon="icons.clearSelection" />
          </button>
          <button
            v-if="tickedInStore.length > 0"
            type="button"
            data-test="retire-selected"
            @click="startRetiringTicked"
          >
            Retire {{ counted(tickedInStore.length, item) }}
          </button>
          <button
            type="button"
            data-test="remove-selected"
            :disabled="deleting"
            @click="removeTicked"
          >
            Remove {{ counted(ticked.length, item) }}
          </button>
        </template>
      </FilterBar>
      <p v-if="found.length === 0" data-test="no-matches">No images match this search.</p>
      <ImageGrid
        v-else
        :key="store"
        :department="store"
        :links-path="storeImageLinksPath(store)"
        :images="found"
        :given-links="state.links"
        :may-remove="canChangeStore(store)"
        :may-edit="canChangeStore(store)"
        :may-retire="canChangeStore(store)"
        :deleting="deleting"
        :problem="problem"
        :selectable="canChangeStore(store)"
        v-model:selected="ticked"
        @choose="choose($event)"
        @download="choose($event, true)"
        @remove="remove"
        @edit="(image, from) => startEditing('edit', image, from)"
        @retire="(image, from) => startEditing('retire', image, from)"
        @restore="restore"
      />
    </template>
    <p v-else data-test="no-images" tabindex="-1">The {{ departments[store].name }} store has no images yet.</p>
    <StoreImageDialog
      v-if="editing?.dialog === 'edit'"
      :key="editing.image.name"
      :name="editing.image.name"
      :description="editing.image.description ?? ''"
      :saving="saving"
      :name-error="fieldErrors.name ?? ''"
      :error="editError"
      @save="save"
      @cancel="finishEditing"
    />
    <StoreRetireDialog
      v-if="editing?.dialog === 'retire'"
      :key="editing.image.name"
      :what="editing.image.name"
      :saving="saving"
      :errors="fieldErrors"
      :error="editError"
      @save="retire"
      @cancel="finishEditing"
    />
    <StoreRetireDialog
      v-if="editing?.dialog === 'retire-ticked'"
      :what="counted(tickedInStore.length, item)"
      :saving="saving"
      :errors="fieldErrors"
      error=""
      @save="retireTicked"
      @cancel="finishEditing"
    />
  </template>
</template>
