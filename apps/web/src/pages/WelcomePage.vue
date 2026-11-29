<script setup lang="ts">
import logo from "@/assets/logo.jpg";
import { isAdmin } from "@/services/sign-in.ts";
</script>

<template>
  <div class="welcome">
    <img class="welcome-logo" :src="logo" alt="Chester Gang Show" width="1200" height="488" />
    <h1>Welcome</h1>
    <p data-test="intro">
      This is iCUE, the Chester Gang Show's app for managing the show, so every department works
      from the same information. Today it covers casting, showing who is in which item and when,
      and what each department needs for each item.
    </p>
    <p data-test="help-note">
      New here? Check out <RouterLink :to="{ name: 'help' }">Help</RouterLink> first: it explains
      what each page is for and what its buttons do.
    </p>
  </div>
  <section class="welcome-areas" aria-labelledby="welcome-areas-heading">
    <h2 id="welcome-areas-heading">Where to find things</h2>
    <p>
      Use the menu to move around. It has the areas below: choose one to go to its first page.
      Help sits beside them. You open the newest production. To look back at an older one, which
      you can view but not change, choose it under the year.
    </p>
    <dl>
      <dt>
        <!-- The first page in the group: the menu opens the group when it arrives. -->
        <RouterLink :to="{ name: 'running-order' }" data-test="area-show">Show</RouterLink>
      </dt>
      <dd>
        The show itself: the <RouterLink :to="{ name: 'running-order' }">Running order</RouterLink>
        of items, and the <RouterLink :to="{ name: 'cast' }">Cast</RouterLink>, with each member's
        section.
      </dd>
      <dt>
        <!-- The first page in the group: the menu opens the group when it arrives. -->
        <RouterLink :to="{ name: 'casting-overview' }" data-test="area-casting">Casting</RouterLink>
      </dt>
      <dd>
        Who is in which item: the
        <RouterLink :to="{ name: 'casting-overview' }">Overview</RouterLink> by person, by item or
        as a grid, and the <RouterLink :to="{ name: 'casting-items' }">Items</RouterLink> with how
        far each one's casting has got.
      </dd>
      <dt>
        <!-- The first page in the group: the menu opens the group when it arrives. -->
        <RouterLink :to="{ name: 'production-overview' }" data-test="area-production"
          >Production</RouterLink
        >
      </dt>
      <dd>
        What each department needs for each item, on one page: the
        <RouterLink :to="{ name: 'production-overview' }">Overview</RouterLink>, with the show's
        items in running order and a button to open each department's page for them. Each item's
        Scenery page holds its set plans, designs and photos, for everyone to download. The
        Overview's SFX and Wardrobe buttons open each item's sound effects files and costume
        designs, with notes for each. Its Mic plot button opens each item's 24 mics, with who
        wears each, and Generate Mic Plot saves them all as an Excel file. Stage, Tech or
        Wardrobe lets someone change that department's pages, and Director lets them change
        every department's.
      </dd>
      <dt>
        <!-- The first page in the group: the menu opens the group when it arrives. -->
        <RouterLink :to="{ name: 'stores-overview' }" data-test="area-stores">Stores</RouterLink>
      </dt>
      <dd>
        Photos of what the show keeps in store, from one show to the next: its scenery, props and
        costumes. The <RouterLink :to="{ name: 'stores-overview' }">Overview</RouterLink> lists
        each store, and each store's page holds its photos and exports them as a Word catalogue.
        They stay the same whichever year is open.
      </dd>
      <template v-if="isAdmin">
        <dt>
          <!-- The first page in the group: the menu opens the group when it arrives. -->
          <RouterLink :to="{ name: 'accounts' }" data-test="area-admin">Admin</RouterLink>
        </dt>
        <dd>
          Looking after iCUE: the team's sign-in
          <RouterLink :to="{ name: 'accounts' }">Accounts</RouterLink>, the
          <RouterLink :to="{ name: 'productions' }">Productions</RouterLink> by year, and
          <RouterLink :to="{ name: 'usage' }">Usage</RouterLink>, showing who on the team uses iCUE
          and how often.
        </dd>
      </template>
    </dl>
  </section>
</template>
