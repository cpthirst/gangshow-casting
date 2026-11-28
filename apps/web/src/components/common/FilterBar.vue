<script setup lang="ts">
import { useTemplateRef } from "vue";
import { matchesLabel } from "@/utils/filter.ts";

// A list's filters, laid out by the page in the slot, with a Clear button and a live count of
// what they match. The `actions` slot holds the page's own buttons for what's listed, after
// Clear.

defineProps<{
  /** What the filters search, for screen readers. */
  label: string;
  clearLabel: string;
  /** What's counted, in the singular: "image". */
  noun: string;
  shown: number;
  total: number;
  filtered: boolean;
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
    <!-- One row on a phone, so a page's button appearing beside Clear doesn't push the list
         down. -->
    <div class="filter-bar-buttons">
      <button type="button" data-test="clear-filters" :disabled="!filtered" @click="clear">
        {{ clearLabel }}
      </button>
      <slot name="actions" />
    </div>
  </form>
  <!-- A live region, so screen readers hear the new count as the filters change. -->
  <p class="match-count" data-test="count" role="status">
    {{ matchesLabel(shown, total, filtered, noun) }}
  </p>
</template>
