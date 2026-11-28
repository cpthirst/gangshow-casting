<script setup lang="ts">
import { computed, useId } from "vue";
import { charactersLeft } from "@/utils/characters-left.ts";

// A free-text field of up to `max` characters, which takes no more, saying how many are left
// only near the limit (ADR 0014), as an item's notes, a costume field and a stores image's
// description do. errorId: the field's error, while it has one, which describes it too. Its
// other attributes (id, name, rows, labels, aria-invalid, disabled) are the textarea's.
defineOptions({ inheritAttrs: false });
const text = defineModel<string>({ required: true });
const props = defineProps<{ max: number; errorId?: string | undefined }>();

const countId = useId();
const left = computed(() => charactersLeft(text.value, props.max));
const describedBy = computed(
  () => [left.value && countId, props.errorId].filter(Boolean).join(" ") || undefined,
);
</script>

<template>
  <textarea v-bind="$attrs" v-model="text" :maxlength="max" :aria-describedby="describedBy" />
  <p v-if="left" :id="countId" class="characters-left" data-test="count">{{ left }}</p>
</template>
