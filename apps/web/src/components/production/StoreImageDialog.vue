<script setup lang="ts">
import { MAX_DESCRIPTION_LENGTH, MAX_FILE_NAME_LENGTH, nameParts } from "@app/shared";
import { computed, ref } from "vue";
import CountedTextarea from "@/components/common/CountedTextarea.vue";
import { useFieldIds } from "@/composables/useFieldIds.ts";
import FormDialog from "./FormDialog.vue";

// One of a store's images' details, edited in a dialog opened from its pencil (stores FR15,
// FR16): its Name, beside the extension it keeps, and its Description, up to 300 characters.
// name: the image's; nameError: why the name typed can't be saved; error: why the last save
// failed, if it did. Saving and cancelling are the page's to handle, which closes it.
const props = defineProps<{
  name: string;
  description: string;
  saving: boolean;
  nameError: string;
  error: string;
}>();
const emit = defineEmits<{ save: [name: string, description: string]; cancel: [] }>();

const { stem, extension } = nameParts(props.name);
const typedName = ref(stem);
const description = ref(props.description);
// The name, with its extension, takes no more than a file's name holds.
const maxStem = MAX_FILE_NAME_LENGTH - extension.length;
const { idFor, errorFor, invalid } = useFieldIds<"name" | "description">(
  computed(() => ({ name: props.nameError })),
);
</script>

<template>
  <FormDialog
    :title="`Edit ${name}`"
    :saving="saving"
    :error="error"
    @save="emit('save', typedName, description)"
    @cancel="emit('cancel')"
  >
    <div class="field">
      <label :for="idFor('name')">Name</label>
      <div class="input-suffix">
        <input
          :id="idFor('name')"
          v-model="typedName"
          name="name"
          autocomplete="off"
          :maxlength="maxStem"
          v-bind="invalid('name')"
        />
        <span data-test="extension">{{ extension }}</span>
      </div>
      <p v-if="nameError" :id="errorFor('name')" class="field-error">{{ nameError }}</p>
    </div>
    <div class="field">
      <label :for="idFor('description')">Description</label>
      <CountedTextarea
        :id="idFor('description')"
        v-model="description"
        :max="MAX_DESCRIPTION_LENGTH"
        name="description"
        rows="4"
      />
    </div>
  </FormDialog>
</template>
