import { departments, storeIds, storePageName, storeTitle } from "@app/shared";
import type { Component } from "vue";
import { createRouter, createWebHistory, type RouterHistory } from "vue-router";
import { cancelQuestion } from "@/composables/useConfirm.ts";
import AccountsPage from "@/pages/AccountsPage.vue";
import CastFlowPage from "@/pages/CastFlowPage.vue";
import CastingItemPage from "@/pages/CastingItemPage.vue";
import CastingItemsPage from "@/pages/CastingItemsPage.vue";
import CastingOverviewPage from "@/pages/CastingOverviewPage.vue";
import CastPage from "@/pages/CastPage.vue";
import HelpPage from "@/pages/HelpPage.vue";
import MicPlotItemPage from "@/pages/MicPlotItemPage.vue";
import NotFoundPage from "@/pages/NotFoundPage.vue";
import ProductionOverviewPage from "@/pages/ProductionOverviewPage.vue";
import ProductionsPage from "@/pages/ProductionsPage.vue";
import PropsItemPage from "@/pages/PropsItemPage.vue";
import RunningOrderPage from "@/pages/RunningOrderPage.vue";
import SceneryItemPage from "@/pages/SceneryItemPage.vue";
import SfxItemPage from "@/pages/SfxItemPage.vue";
import StorePage from "@/pages/StorePage.vue";
import StoresOverviewPage from "@/pages/StoresOverviewPage.vue";
import UsagePage from "@/pages/UsagePage.vue";
import WardrobeItemPage from "@/pages/WardrobeItemPage.vue";
import WelcomePage from "@/pages/WelcomePage.vue";

declare module "vue-router" {
  interface RouteMeta {
    title: string;
    /** The menu page to mark as current, for a page that isn't in the menu itself. */
    menuPage?: string;
    /** What the Usage page calls a menu page whose title alone is ambiguous there. */
    usageTitle?: string;
    /** The page belongs to no production, so switching production stays on it. */
    acrossProductions?: true;
  }
}

const APP_NAME = "iCUE";

/** Names the page in the browser tab, e.g. once a page knows which item it shows. */
export function showPageTitle(title: string) {
  document.title = `${title} · ${APP_NAME}`;
}

interface MenuPage {
  path: string;
  name: string;
  component: Component;
  meta: { title: string; usageTitle?: string; acrossProductions?: true };
  /** What the route gives its component, as one page shared by several entries is told which. */
  props?: Record<string, string>;
  /** Left out of non-admins' menus. The API refuses them anyway: this only tidies the menu. */
  adminOnly?: boolean;
}

/** A label in the menu with its own pages beneath it; the label isn't a page itself. */
interface MenuGroup {
  name: string;
  title: string;
  pages: MenuPage[];
}

// The menu lists these in order. To add a page: add an entry here, or to a group's pages.
// Each name is also what the Usage page records it as (MenuPageName in @app/shared), so a new or renamed page goes there too.
export const menuPages: (MenuPage | MenuGroup)[] = [
  // Where signing in lands, and the app's own address (in-app-help FR1).
  {
    path: "/",
    name: "welcome",
    component: WelcomePage,
    meta: {
      title: "Welcome",
    },
  },
  {
    name: "show",
    title: "Show",
    pages: [
      {
        path: "/running-order",
        name: "running-order",
        component: RunningOrderPage,
        meta: {
          title: "Running order",
        },
      },
      {
        path: "/cast",
        name: "cast",
        component: CastPage,
        meta: { title: "Cast" },
      },
    ],
  },
  {
    name: "casting",
    title: "Casting",
    pages: [
      {
        path: "/casting/overview",
        name: "casting-overview",
        component: CastingOverviewPage,
        meta: {
          title: "Overview",
        },
      },
      {
        path: "/casting/items",
        name: "casting-items",
        component: CastingItemsPage,
        meta: {
          title: "Items",
        },
      },
    ],
  },
  {
    name: "production",
    title: "Production",
    pages: [
      {
        path: "/production/overview",
        name: "production-overview",
        component: ProductionOverviewPage,
        meta: {
          title: "Overview",
          // Casting has an Overview too.
          usageTitle: "Production overview",
        },
      },
      {
        path: "/production/cast-flow",
        name: "cast-flow",
        component: CastFlowPage,
        meta: { title: "Cast flow" },
      },
    ],
  },
  // Apart from the production's pages, as stores belong to none (stores FR1, ADR 0043).
  {
    name: "stores",
    title: "Stores",
    pages: [
      {
        path: "/stores/overview",
        name: "stores-overview",
        component: StoresOverviewPage,
        meta: { title: "Overview", usageTitle: "Stores overview", acrossProductions: true },
      },
      ...storeIds.map(
        (store): MenuPage => ({
          path: `/stores/${store}`,
          name: storePageName(store),
          component: StorePage,
          props: { store },
          meta: {
            title: departments[store].name,
            usageTitle: storeTitle(store),
            acrossProductions: true,
          },
        }),
      ),
    ],
  },
  {
    name: "admin",
    title: "Admin",
    pages: [
      {
        path: "/admin/accounts",
        name: "accounts",
        component: AccountsPage,
        meta: { title: "Accounts" },
        adminOnly: true,
      },
      {
        path: "/admin/productions",
        name: "productions",
        component: ProductionsPage,
        meta: { title: "Productions" },
        adminOnly: true,
      },
      {
        path: "/admin/usage",
        name: "usage",
        component: UsagePage,
        meta: { title: "Usage" },
        adminOnly: true,
      },
    ],
  },
  {
    path: "/help",
    name: "help",
    component: HelpPage,
    meta: { title: "Help" },
  },
];

/** Whether the named page is only for admins, such as Accounts. */
export const isAdminOnlyPage = (name: unknown) =>
  menuPages.some((entry) =>
    (isMenuGroup(entry) ? entry.pages : [entry]).some(
      (page) => page.name === name && page.adminOnly === true,
    ),
  );

export const isMenuGroup = (entry: MenuPage | MenuGroup): entry is MenuGroup => "pages" in entry;

/** The menu this person sees: no admin-only pages unless an admin, and no group left empty. */
export function menuFor(isAdmin: boolean, entries = menuPages) {
  const canSee = (page: MenuPage) => isAdmin || !page.adminOnly;
  return entries.flatMap((entry): (MenuPage | MenuGroup)[] => {
    if (!isMenuGroup(entry)) return canSee(entry) ? [entry] : [];
    const pages = entry.pages.filter(canSee);
    return pages.length > 0 ? [{ ...entry, pages }] : [];
  });
}

export function createAppRouter(history: RouterHistory = createWebHistory()) {
  const router = createRouter({
    history,
    routes: [
      ...menuPages.flatMap((entry) => (isMenuGroup(entry) ? entry.pages : [entry])),
      {
        path: "/casting/items/:itemId",
        name: "casting-item",
        component: CastingItemPage,
        meta: { title: "Item", menuPage: "casting-items" },
      },
      {
        path: "/production/items/:itemId/props",
        name: "props-item",
        component: PropsItemPage,
        meta: { title: "Item", menuPage: "production-overview" },
      },
      {
        path: "/production/items/:itemId/scenery",
        name: "scenery-item",
        component: SceneryItemPage,
        meta: { title: "Item", menuPage: "production-overview" },
      },
      {
        path: "/production/items/:itemId/sfx",
        name: "sfx-item",
        component: SfxItemPage,
        meta: { title: "Item", menuPage: "production-overview" },
      },
      {
        path: "/production/items/:itemId/wardrobe",
        name: "wardrobe-item",
        component: WardrobeItemPage,
        meta: { title: "Item", menuPage: "production-overview" },
      },
      {
        path: "/production/items/:itemId/mic-plot",
        name: "mic-plot-item",
        component: MicPlotItemPage,
        meta: { title: "Item", menuPage: "production-overview" },
      },
      // Where Sign out and switching production go first, so the page being left can ask
      // about unsaved changes.
      {
        path: "/leaving",
        name: "leaving",
        component: { render: () => null },
        meta: { title: "Leaving" },
      },
      { path: "/casting", redirect: "/casting/overview" },
      { path: "/admin", redirect: { name: "accounts" } },
      // Bookmarks from before the Admin menu.
      { path: "/accounts", redirect: { name: "accounts" } },
      { path: "/usage", redirect: { name: "usage" } },
      // Bookmarks from before the Casting menu (casting-menus FR4).
      { path: "/casting-grid", redirect: "/casting/overview" },
      // Bookmarks from before the Overview, or before Production's pages became views
      // (production-overview FR11). Any ?view is dropped.
      ...["stage", "tech", "wardrobe", "costume", "scenery", "props", "mic-plot", "sfx"].map(
        (old) => ({
          path: `/production/${old}`,
          redirect: { name: "production-overview", query: {} },
        }),
      ),
      { path: "/production/stage/props/:itemId", redirect: { name: "props-item" } },
      {
        path: "/:unknown(.*)*",
        name: "not-found",
        component: NotFoundPage,
        meta: { title: "Page not found" },
      },
    ],
  });

  // A question belongs to the page that asked it: once someone moves on (Back, or a link),
  // a yes mustn't act on a page they've left. A leaving page's own question about unsaved
  // changes is answered before this runs; an item's, on stepping to the next, after it.
  router.beforeEach(cancelQuestion);
  router.afterEach((to) => showPageTitle(to.meta.title));

  return router;
}
