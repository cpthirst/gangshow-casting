import {
  CastList,
  CostumeList,
  CostumeSheetHeading,
  ItemNoteList,
  MicPlotList,
  PropList,
  RoleList,
  RunningOrder,
} from "@app/shared";
import { micPlotListOf } from "@/utils/mic-plot.ts";
import { propsListOf } from "@/utils/props.ts";
import { loadRequired } from "./load-data.ts";
import {
  castPath,
  costumeSheetHeadingPath,
  costumesPath,
  departmentNotesPath,
  micPlotPath,
  propsPath,
  rolesPath,
  runningOrderPath,
} from "./production.ts";

export type LatestShow = Awaited<ReturnType<typeof latestShow>>;

/** The cast, roles and running order as saved right now, so an export holds the latest
 *  casting, not what the page loaded earlier (casting-overview-by-item FR15). Throws if any
 *  of them can't be loaded, or there's no saved running order yet. */
export async function latestShow() {
  const [cast, { roles }, order] = await Promise.all([
    loadRequired(castPath(), CastList),
    loadRequired(rolesPath(), RoleList),
    loadRequired(runningOrderPath(), RunningOrder),
  ]);
  return { cast: cast.members, roles, order };
}

export type LatestCostumeSheets = Awaited<ReturnType<typeof latestCostumeSheets>>;

/** The casting, every costume and what heads every sheet, as saved right now
 *  (production-costume-sheets FR9, FR18). Throws if anything it needs can't be loaded. */
export async function latestCostumeSheets() {
  const [show, { costumes }, heading] = await Promise.all([
    latestShow(),
    loadRequired(costumesPath(), CostumeList),
    loadRequired(costumeSheetHeadingPath(), CostumeSheetHeading),
  ]);
  return { ...show, costumes, heading };
}

/** The production's title and its props list as saved right now, with the casting as it is
 *  at that moment (production-props FR22). Throws if anything it needs can't be loaded. */
export async function latestPropsList() {
  const [show, { props }, { notes }] = await Promise.all([
    latestShow(),
    loadRequired(propsPath(), PropList),
    loadRequired(departmentNotesPath("props"), ItemNoteList),
  ]);
  return {
    title: show.order.title,
    halves: propsListOf({ ...show, props, notes }),
  };
}

/** The production and its mic plot as saved right now, with the casting as it is at that
 *  moment (production-mics FR14). Throws if anything it needs can't be loaded. */
export async function latestMicPlot() {
  const [show, { items: plots }, { notes }] = await Promise.all([
    latestShow(),
    loadRequired(micPlotPath(), MicPlotList),
    loadRequired(departmentNotesPath("mic-plot"), ItemNoteList),
  ]);
  return {
    title: show.order.title,
    productionId: show.order.productionId,
    halves: micPlotListOf({ ...show, plots, notes }),
  };
}
