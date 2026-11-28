<script setup lang="ts">
import { onMounted, useId, useTemplateRef } from "vue";
import FormActions from "@/components/common/FormActions.vue";
import ModalDialog from "@/components/common/ModalDialog.vue";

// A form in the app's modal dialog, titled, open as it's shown with focus in its first field,
// as a stores image's edit and retirement are: its fields go in the slot, then FormActions'
// error, Save and Cancel. error: why the last save failed, if it did. Saving and cancelling are
// the owner's to handle, which closes it; while a save is on its way, Escape waits, as Cancel
// does. Only Cancel and Escape close it, never a tap beside it, so nothing typed is lost by
// mistake.
defineProps<{ title: string; saving: boolean; error: string }>();
const emit = defineEmits<{ save: []; cancel: [] }>();

const titleId = useId();
const dialog = useTemplateRef("dialog");
const form = useTemplateRef("form");

onMounted(() => {
  dialog.value?.open();
  form.value?.querySelector<HTMLElement>("input, textarea")?.focus();
});
</script>

<template>
  <ModalDialog
    ref="dialog"
    :labelledby="titleId"
    ignores-backdrop
    @close="saving || emit('cancel')"
  >
    <form ref="form" class="form" :aria-busy="saving" novalidate @submit.prevent="emit('save')">
      <h2 :id="titleId">{{ title }}</h2>
      <slot />
      <FormActions :saving="saving" :error="error" @cancel="emit('cancel')" />
    </form>
  </ModalDialog>
</template>
