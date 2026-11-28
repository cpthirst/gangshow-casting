<script setup lang="ts">
import { MAX_DESCRIPTION_LENGTH } from "@app/shared";
import { onMounted, ref, useId, useTemplateRef } from "vue";
import CountedTextarea from "@/components/common/CountedTextarea.vue";
import FormActions from "@/components/common/FormActions.vue";
import ModalDialog from "@/components/common/ModalDialog.vue";

// One of a store's images' details, edited in a dialog opened from its pencil (stores FR15):
// its Description, up to 300 characters. name: the image's; error: why the last save failed,
// if it did. Saving and cancelling are the page's to handle, which closes it; while a save is
// on its way, Escape waits, as Cancel does. Only Cancel and Escape close it, never a tap
// beside it, so nothing typed is lost by mistake.
const props = defineProps<{
  name: string;
  description: string;
  saving: boolean;
  error: string;
}>();
const emit = defineEmits<{ save: [description: string]; cancel: [] }>();

const description = ref(props.description);
const titleId = useId();
const fieldId = useId();
const dialog = useTemplateRef("dialog");

onMounted(() => {
  dialog.value?.open();
  document.getElementById(fieldId)?.focus();
});
</script>

<template>
  <ModalDialog
    ref="dialog"
    :labelledby="titleId"
    ignores-backdrop
    @close="saving || emit('cancel')"
  >
    <form class="form" :aria-busy="saving" novalidate @submit.prevent="emit('save', description)">
      <h2 :id="titleId">Edit {{ name }}</h2>
      <div class="field">
        <label :for="fieldId">Description</label>
        <CountedTextarea
          :id="fieldId"
          v-model="description"
          :max="MAX_DESCRIPTION_LENGTH"
          name="description"
          rows="4"
        />
      </div>
      <FormActions :saving="saving" :error="error" @cancel="emit('cancel')" />
    </form>
  </ModalDialog>
</template>
