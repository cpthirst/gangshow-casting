<script setup lang="ts">
import { useTemplateRef } from "vue";
import { matchesLabel } from "@/utils/filter.ts";

// A list's filters, laid out by the page in the slot, with a Clear button and a live count of
// what they match. The `actions` slot holds the page's own buttons for what's listed, after
// Clear. The `selection` slot holds its buttons for what's selected, given only while anything
// is, in a bar named by selectionLabel ("2 images selected"). On a wide screen it shares the
// count's row under the filters, which is kept tall enough for it wherever the list is
// selectable; on a phone it's fixed to the foot of the screen, over the list, as photo apps do.
// Either way, the first tick never pushes the list down.

defineProps<{
  /** What the filters search, for screen readers. */
  label: string;
  clearLabel: string;
  /** What's counted, in the singular: "image". */
  noun: string;
  shown: number;
  total: number;
  filtered: boolean;
  selectionLabel?: string;
  /** Whether the page can select from the list, so the count's row keeps room for the bar. */
  selectable?: boolean;
}>();
const emit = defineEmits<{ clear: [] }>();

const form = useTemplateRef("form");

// Clear disables itself once nothing is filtered, so focus goes to the first filter rather
// than being lost.
function clear() {
  emit("clear");
  form.value?.querySelector<HTMLElement>("input, select")?.focus();
}
</script>

<template>
  <form ref="form" class="filter-bar" role="search" :aria-label="label" @submit.prevent>
    <slot />
    <!-- One row on a phone. Buttons for what's selected go in the selection bar instead, so
         none appearing pushes the list down. -->
    <div class="filter-bar-buttons">
      <button type="button" data-test="clear-filters" :disabled="!filtered" @click="clear">
        {{ clearLabel }}
      </button>
      <slot name="actions" />
    </div>
  </form>
  <div class="match-row" :class="{ selectable }">
    <!-- A live region, so screen readers hear the new count as the filters change. -->
    <p class="match-count" data-test="count" role="status">
      {{ matchesLabel(shown, total, filtered, noun) }}
    </p>
    <div v-if="$slots.selection" class="selection-bar" role="group" :aria-label="selectionLabel">
      <slot name="selection" />
    </div>
  </div>
</template>
