<script setup lang="ts">
import { MAX_DESCRIPTION_LENGTH } from "@app/shared";
import { computed, ref } from "vue";
import CountedTextarea from "@/components/common/CountedTextarea.vue";
import { useFieldIds } from "@/composables/useFieldIds.ts";
import { todayInUk } from "@/utils/dates.ts";
import FormDialog from "./FormDialog.vue";

// Retiring one of a store's images, from its Retire button, or the images ticked, from Retire
// beside the search (stores FR29, FR30, FR36), in a dialog of the Date retired, today unless
// changed, and the Reason, which takes a description's 300 characters. what: the image's name,
// or how many ("2 images"); errors: why what's typed can't be saved, by field; error:
// why the last save failed, if it did. Saving and cancelling are the page's to handle, which
// closes it.
const props = defineProps<{
  what: string;
  saving: boolean;
  errors: Partial<Record<"on" | "reason", string>>;
  error: string;
}>();
const emit = defineEmits<{ save: [on: string, reason: string]; cancel: [] }>();

const on = ref(todayInUk());
const reason = ref("");
const { idFor, errorFor, invalid } = useFieldIds<"on" | "reason">(computed(() => props.errors));
</script>

<template>
  <FormDialog
    :title="`Retire ${what}`"
    :saving="saving"
    :error="error"
    @save="emit('save', on, reason)"
    @cancel="emit('cancel')"
  >
    <div class="field">
      <label :for="idFor('on')">Date retired</label>
      <input :id="idFor('on')" v-model="on" type="date" name="on" v-bind="invalid('on')" />
      <p v-if="errors.on" :id="errorFor('on')" class="field-error">{{ errors.on }}</p>
    </div>
    <div class="field">
      <label :for="idFor('reason')">Reason</label>
      <CountedTextarea
        :id="idFor('reason')"
        v-model="reason"
        :max="MAX_DESCRIPTION_LENGTH"
        :error-id="errors.reason && errorFor('reason')"
        :aria-invalid="errors.reason ? true : undefined"
        name="reason"
        rows="4"
      />
      <p v-if="errors.reason" :id="errorFor('reason')" class="field-error">{{ errors.reason }}</p>
    </div>
  </FormDialog>
</template>
