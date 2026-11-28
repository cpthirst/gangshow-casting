<script setup lang="ts">
import { useTemplateRef } from "vue";

// The app's modal dialog, as Help, the confirmation and a stores image's edit open: nothing
// behind it can be reached until it closes. Escape, the browser's cancel and a click on the
// backdrop each ask its owner to close it, as its own Close or Cancel does, so the owner says
// what closing means and where focus goes. A form's dialog ignores the backdrop
// (ignoresBackdrop), so a stray tap beside it never loses what's typed.
const props = defineProps<{ labelledby: string; ignoresBackdrop?: boolean }>();
const emit = defineEmits<{ close: [] }>();
const dialog = useTemplateRef("dialog");

// A click on the backdrop lands on the dialog itself; the content fills it, so a click inside
// lands there instead.
function closeIfOutside(event: MouseEvent) {
  if (!props.ignoresBackdrop && event.target === dialog.value) emit("close");
}

defineExpose({
  open: () => dialog.value?.showModal(),
  close: () => dialog.value?.close(),
  isOpen: () => dialog.value?.open === true,
});
</script>

<template>
  <dialog
    ref="dialog"
    class="dialog"
    :aria-labelledby="labelledby"
    @click="closeIfOutside"
    @keydown.esc.prevent="emit('close')"
    @cancel.prevent="emit('close')"
  >
    <div class="dialog-content"><slot /></div>
  </dialog>
</template>
