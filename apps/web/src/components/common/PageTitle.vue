<script setup lang="ts">
import { computed } from "vue";
import { isOpenProductionChangeable } from "@/services/production.ts";
import { hasAccessToChange } from "@/services/sign-in.ts";
import { helpFor } from "@/utils/help.ts";
import HelpButton from "./HelpButton.vue";

// Every page's title row: its title, a View only badge for someone who can't change the page
// or on any page about a past production (simplify FR10, FR21), and its Help button. The page's Help says who may change it.
// helpLabel and helpTitle name the button and dialog for a page whose own title changes.
// mayChange says whether the viewer can change a store's page, as every store's page shares one
// Help entry, which can't say which store is open.
const props = defineProps<{
  title: string;
  help: string;
  helpLabel?: string;
  helpTitle?: string;
  mayChange?: boolean;
}>();

const page = computed(() => helpFor(props.help));
const viewOnly = computed(() => {
  const { changedBy, acrossProductions } = page.value;
  // Everything about a past production is view only, even a page no one can change anyway.
  if (!acrossProductions && !isOpenProductionChangeable()) return true;
  if (changedBy === undefined) return false;
  return changedBy === "store" ? !props.mayChange : !hasAccessToChange(changedBy);
});
</script>

<template>
  <div class="page-title-row">
    <h1>{{ title }}</h1>
    <!-- Words, not colour, so a screen reader reads it straight after the title. -->
    <span v-if="viewOnly" class="badge" data-test="view-only">View only</span>
    <HelpButton :page="help" :label="helpLabel" :title="helpTitle" />
  </div>
</template>
