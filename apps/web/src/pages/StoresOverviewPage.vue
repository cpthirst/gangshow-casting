<script setup lang="ts">
import { departments, StoreImageCounts, storeIds, storePageName } from "@app/shared";
import { ref } from "vue";
import PageTitle from "@/components/common/PageTitle.vue";
import { loadRequired } from "@/services/load-data.ts";
import { storeImageCountsPath } from "@/services/production.ts";

// Every store in the shared list (stores FR3), each with how many images it holds and a link to
// its page, from one request (FR27). Stores belong to no production, so it's the same in every
// one (ADR 0043).

type Counts = StoreImageCounts["counts"];
type State = { status: "loading" } | { status: "error" } | { status: "loaded"; counts: Counts };

const state = ref<State>({ status: "loading" });

const imagesLabel = (count: number) =>
  count === 0 ? "No images" : `${count} ${count === 1 ? "image" : "images"}`;

async function load() {
  try {
    const { counts } = await loadRequired(storeImageCountsPath, StoreImageCounts);
    state.value = { status: "loaded", counts };
  } catch {
    state.value = { status: "error" };
  }
}

void load();
</script>

<template>
  <PageTitle title="Overview" help="stores-overview" />
  <p v-if="state.status === 'loading'">Loading…</p>
  <p v-else-if="state.status === 'error'" role="alert">Couldn't load the stores.</p>
  <div v-else class="table-scroll data-table-box" tabindex="0" role="region" aria-label="Stores">
    <table class="data-table">
      <thead>
        <tr>
          <th scope="col">Store</th>
          <th scope="col">Images</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="store in storeIds" :key="store">
          <th scope="row" class="title">
            <RouterLink :to="{ name: storePageName(store) }">{{ departments[store].name }}</RouterLink>
          </th>
          <td>{{ imagesLabel(state.counts[store]) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
