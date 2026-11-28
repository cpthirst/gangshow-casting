import { flushPromises } from "@vue/test-utils";

// Fills in and saves a form's dialog (FormDialog.vue) on a page, as someone tapping it would.

/** The dialog open on the page, if one is. */
export const openDialog = () => document.querySelector<HTMLDialogElement>("dialog[open]");

/** What the open dialog is named, by its title. */
export const dialogLabel = () =>
  document.getElementById(openDialog()?.getAttribute("aria-labelledby") ?? "")?.textContent;

/** The open dialog's field labelled `label`. */
export function fieldLabelled(label: string) {
  const labelled = [...(openDialog()?.querySelectorAll("label") ?? [])].find(
    (each) => each.textContent === label,
  );
  const field = document.getElementById(labelled?.htmlFor ?? "");
  if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) {
    throw new Error(`No ${label} field`);
  }
  return field;
}

/** Replaces what a field holds with `text`, as typing it would. */
export async function typeInto(field: HTMLInputElement | HTMLTextAreaElement, text: string) {
  field.value = text;
  field.dispatchEvent(new Event("input"));
  await flushPromises();
}

/** Chooses the open dialog's Save. */
export async function saveDialog() {
  openDialog()?.querySelector<HTMLButtonElement>("button[type=submit]")?.click();
  await flushPromises();
}
