<script setup lang="ts">
import {
  CostumeSheetHeading,
  MAX_COSTUME_SHEET_INSTRUCTIONS_LENGTH,
  SaveCostumeSheetHeadingRequest,
} from "@app/shared";
import { computed, onMounted, ref, watch } from "vue";
import CountedTextarea from "@/components/common/CountedTextarea.vue";
import { useFieldIds } from "@/composables/useFieldIds.ts";
import { useUnsavedGuard } from "@/composables/useUnsavedGuard.ts";
import { loadRequired } from "@/services/load-data.ts";
import { costumeSheetHeadingPath } from "@/services/production.ts";
import { sendJson } from "@/services/sign-in.ts";

// What heads every costume sheet in a production, which only Admins see and change
// (production-costume-sheets FR17). Saved whole, as an item's notes are, refusing a save
// someone else beat.
const props = defineProps<{ production: string }>();

const path = computed(() => costumeSheetHeadingPath(props.production));
const status = ref<"loading" | "ready" | "error">("loading");
const revision = ref(0);
const instructions = ref("");
const contactEmail = ref("");
const instructionsError = ref("");
const emailError = ref("");
/** A refused or failed save. */
const formError = ref("");
const saving = ref(false);
/** "Costume sheets saved.": shown beside Save, and announced, until something changes. */
const announcement = ref("");
const { idFor, errorFor, invalid } = useFieldIds(
  computed(() => ({ instructions: instructionsError.value, "contact-email": emailError.value })),
);

/** What was last loaded or saved. */
const held = ref<CostumeSheetHeading>();
const unsaved = computed(
  () =>
    held.value !== undefined &&
    (instructions.value !== held.value.instructions ||
      contactEmail.value !== held.value.contactEmail),
);
useUnsavedGuard(() => unsaved.value, "Discard your unsaved changes to the costume sheets?");

function show(heading: CostumeSheetHeading) {
  held.value = heading;
  revision.value = heading.revision;
  instructions.value = heading.instructions;
  contactEmail.value = heading.contactEmail;
}

// Typing makes any earlier message out of date. Showing what's saved isn't typing, so it
// keeps the message that explains it.
watch([instructions, contactEmail], () => {
  if (!unsaved.value) return;
  announcement.value = "";
  instructionsError.value = "";
  emailError.value = "";
  formError.value = "";
});

async function load() {
  show(await loadRequired(path.value, CostumeSheetHeading));
}

async function save() {
  const request = SaveCostumeSheetHeadingRequest.safeParse({
    instructions: instructions.value,
    contactEmail: contactEmail.value,
    revision: revision.value,
  });
  instructionsError.value = "";
  emailError.value = "";
  formError.value = "";
  if (!request.success) {
    const wrong = new Set(request.error.issues.map((issue) => issue.path[0]));
    if (wrong.has("contactEmail")) emailError.value = "Enter an email address.";
    if (wrong.has("instructions")) {
      instructionsError.value = `Instructions can be up to ${MAX_COSTUME_SHEET_INSTRUCTIONS_LENGTH.toLocaleString("en-GB")} characters.`;
    }
    return;
  }
  saving.value = true;
  try {
    const res = await sendJson(path.value, "PUT", request.data);
    if (res.status === 409) {
      await load();
      formError.value =
        "Someone else changed the costume sheets. Here they are now; your changes weren't saved.";
      return;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    show(CostumeSheetHeading.parse(await res.json()));
    announcement.value = "Costume sheets saved.";
  } catch {
    // What was typed stays in the fields, so nothing is lost.
    formError.value = "Couldn't save the costume sheets. Try again.";
  } finally {
    saving.value = false;
  }
}

onMounted(async () => {
  try {
    await load();
    status.value = "ready";
  } catch {
    status.value = "error";
  }
});
</script>

<template>
  <section aria-labelledby="costume-sheets-heading">
    <h2 id="costume-sheets-heading">Costume sheets</h2>
    <p v-if="status === 'loading'">Loading…</p>
    <p v-else-if="status === 'error'" role="alert">Couldn't load the costume sheets.</p>
    <form v-else class="form" novalidate @submit.prevent="save">
      <div class="field wide">
        <label :for="idFor('instructions')">Instructions</label>
        <CountedTextarea
          :id="idFor('instructions')"
          v-model="instructions"
          :max="MAX_COSTUME_SHEET_INSTRUCTIONS_LENGTH"
          :error-id="instructionsError ? errorFor('instructions') : undefined"
          :aria-invalid="instructionsError ? true : undefined"
          name="instructions"
          rows="8"
        />
        <p
          v-if="instructionsError"
          :id="errorFor('instructions')"
          class="field-error"
          role="alert"
        >
          {{ instructionsError }}
        </p>
      </div>
      <div class="field">
        <label :for="idFor('contact-email')">Wardrobe contact email</label>
        <input
          :id="idFor('contact-email')"
          v-model="contactEmail"
          name="contact-email"
          type="email"
          autocomplete="off"
          v-bind="invalid('contact-email')"
        />
        <p v-if="emailError" :id="errorFor('contact-email')" class="field-error" role="alert">
          {{ emailError }}
        </p>
      </div>
      <p v-if="formError" class="field-error form-error" role="alert">{{ formError }}</p>
      <div class="editor-actions">
        <button type="submit" class="primary" :disabled="saving">Save</button>
        <p class="saved-status" role="status">{{ announcement }}</p>
      </div>
    </form>
  </section>
</template>
