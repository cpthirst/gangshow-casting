import type { StoreImageRetirement } from "@app/shared";
import { type IconDefinition, icon } from "@fortawesome/fontawesome-svg-core";
import type PhotoSwipe from "photoswipe";
import "photoswipe/style.css";
import { onUnmounted } from "vue";
import { icons } from "@/utils/icons.ts";
import { retirementLines } from "@/utils/store-retirement.ts";

/** An image the viewer shows, and its thumbnail on the page. */
export interface ViewerImage {
  name: string;
  src: string;
  /** Its size, from its thumbnail once that has loaded; 0 until then. */
  width: number;
  height: number;
  /** What opens it, which has focus again when the viewer closes on it. */
  thumbnail: HTMLElement;
  /** A few lines about it, shown under its name: a stores image's (stores FR17). */
  description?: string | undefined;
  /** When and why a stores image was retired, which its info button shows (FR31). */
  retired?: StoreImageRetirement | undefined;
}

/** What the viewer's Open and Download do with the image shown: the page's to handle, as a
 *  row's are. Each is called during the click, so a new tab may open then. A page that edits
 *  its images gives an Edit too, one that retires them a Retire, for an image that isn't
 *  retired, and a Restore, in a retired image's info: the viewer calls each once it has closed,
 *  so whatever it opens keeps focus. */
export interface ViewerActions {
  open(name: string): void;
  download(name: string): void;
  edit?: ((name: string) => void) | undefined;
  retire?: ((name: string) => void) | undefined;
  restore?: ((name: string) => void) | undefined;
}

/**
 * Opens images large over the page, to swipe, zoom, open, download and close
 * (production-image-gallery FR8, FR9, FR10). PhotoSwipe (ADR 0042) brings the swiping,
 * zooming, keyboard, focus trap and the setting to reduce motion; its code loads only on the
 * first open.
 */
export function useImageViewer(label: () => string, actions: ViewerActions) {
  let viewer: PhotoSwipe | undefined;
  // Where the viewer says a problem the page has, such as a download that failed.
  let problem: HTMLElement | undefined;
  let left = false;
  // What to do once the viewer has closed, as after its Edit.
  let afterClose: (() => void) | undefined;

  async function open(images: ViewerImage[], index: number) {
    const { default: PhotoSwipe } = await import("photoswipe");
    // The page went while its code was on its way.
    if (left) return;
    viewer?.destroy();
    const pswp = new PhotoSwipe({
      dataSource: images.map(({ name, src, width, height }) => ({ src, alt: name, width, height })),
      index,
      loop: true,
      // To the thumbnail of the image last shown, not the one first chosen.
      returnFocus: false,
    });
    const current = () => images[pswp.currIndex];
    const shown = () => current()?.name ?? "";
    const isRetired = () => current()?.retired !== undefined;
    // Closes the viewer, then hands the image shown to the page, so whatever it opens keeps
    // focus.
    const handOver = (act: (name: string) => void) => () => {
      const name = shown();
      afterClose = () => act(name);
      pswp.close();
    };
    // A button named for the image shown ("Edit crown.jpg"), kept up as it changes, and there
    // only for the images `shows` says. One that `toggles` something open is closed again.
    const button = (
      verb: string,
      order: number,
      glyph: IconDefinition,
      act: (element: HTMLElement) => void,
      { shows = (): boolean => true, label = verb, toggles = false } = {},
    ) => ({
      name: verb.toLowerCase(),
      // Its tooltip, as PhotoSwipe's own buttons have.
      title: verb,
      order,
      isButton: true,
      html: icon(glyph).html.join(""),
      onClick: (_event: MouseEvent, element: HTMLElement) => act(element),
      onInit: (element: HTMLElement) =>
        pswp.on("change", () => {
          element.setAttribute("aria-label", `${label} ${shown()}`);
          element.hidden = !shows();
          if (toggles) element.setAttribute("aria-expanded", "false");
        }),
    });
    // A line of text under the bar, kept up as the image shown changes: as text, never markup.
    // A panel's is on the viewer's backing for text.
    const caption = (
      name: string,
      text: (image: ViewerImage | undefined) => string,
      { panel = false } = {},
    ) => ({
      name,
      appendTo: "root" as const,
      onInit: (element: HTMLElement) => {
        element.classList.add("pswp__hide-on-close");
        if (panel) element.classList.add("pswp__panel");
        pswp.on("change", () => {
          element.textContent = text(images[pswp.currIndex]);
        });
      },
    });
    // A retired image's info, shown from its button: when and why, as text, and Restore if the
    // page restores images. Closed again as the image shown changes.
    let info: HTMLElement | undefined;
    const toggleInfo = (toggle: HTMLElement) => {
      const opens = toggle.getAttribute("aria-expanded") !== "true";
      toggle.setAttribute("aria-expanded", String(opens));
      info?.toggleAttribute("hidden", !opens);
    };
    // What the info says of the image shown: nothing for one in store.
    function infoFor({ retired }: ViewerImage) {
      if (!retired) return [];
      const lines = retirementLines(retired).map((line) => {
        const paragraph = document.createElement("p");
        paragraph.textContent = line;
        return paragraph;
      });
      const { restore } = actions;
      if (!restore) return lines;
      // A text button, as the page's are.
      const row = document.createElement("div");
      row.className = "button-row";
      const back = document.createElement("button");
      back.type = "button";
      back.textContent = "Restore";
      back.setAttribute("aria-label", `Restore ${shown()}`);
      back.addEventListener("click", handOver(restore));
      row.append(back);
      return [...lines, row];
    }
    pswp.on("uiRegister", () => {
      // On a line of its own under the bar: between the counter and the buttons, a phone
      // leaves it no room. Its description, if it has one, goes under it.
      pswp.ui?.registerElement(caption("name", (image) => image?.name ?? ""));
      pswp.ui?.registerElement(
        caption("description", (image) => image?.description ?? "", { panel: true }),
      );
      // Beside the zoom control and Close, sharing their keyboard handling, in a thumbnail's
      // order: the pencil, then Retire, before Open and Download, then a retired image's Info.
      const { edit, retire } = actions;
      if (edit) pswp.ui?.registerElement(button("Edit", 6, icons.edit, handOver(edit)));
      if (retire) {
        const shows = () => !isRetired();
        pswp.ui?.registerElement(button("Retire", 7, icons.retire, handOver(retire), { shows }));
      }
      pswp.ui?.registerElement(button("Open", 8, icons.openInTab, () => actions.open(shown())));
      pswp.ui?.registerElement(
        button("Download", 9, icons.download, () => actions.download(shown())),
      );
      pswp.ui?.registerElement(
        button("Info", 9.5, icons.info, toggleInfo, {
          shows: isRetired,
          label: "Info on",
          toggles: true,
        }),
      );
      pswp.ui?.registerElement({
        name: "info",
        appendTo: "root",
        onInit: (element) => {
          info = element;
          element.classList.add("pswp__panel", "pswp__hide-on-close");
          pswp.on("change", () => {
            element.hidden = true;
            const image = current();
            element.replaceChildren(...(image ? infoFor(image) : []));
          });
        },
      });
      pswp.ui?.registerElement({
        name: "problem",
        appendTo: "root",
        onInit: (element) => {
          element.setAttribute("role", "alert");
          // Marked as the page's own problems are.
          element.classList.add("notice");
          problem = element;
          pswp.on("change", () => {
            element.textContent = "";
          });
        },
      });
    });
    pswp.on("loadComplete", ({ content, slide }) => measure(content.element, slide));
    pswp.on("destroy", () => {
      if (viewer === pswp) {
        viewer = undefined;
        problem = undefined;
      }
      images[pswp.currIndex]?.thumbnail.focus({ preventScroll: true });
      const then = afterClose;
      afterClose = undefined;
      then?.();
    });
    pswp.init();
    pswp.element?.setAttribute("aria-label", label());
    pswp.element?.setAttribute("aria-modal", "true");
    viewer = pswp;
  }

  onUnmounted(() => {
    left = true;
    viewer?.destroy();
  });
  return {
    open,
    /** Closes it, as when the page catches up with storage. */
    close: () => viewer?.close(),
    /** Says a problem while it's open, or (undefined) clears it. */
    say(text: string | undefined) {
      if (problem) problem.textContent = text ?? "";
    },
  };
}

type Slide = NonNullable<PhotoSwipe["currSlide"]>;

// An image whose thumbnail hadn't loaded opens at the screen's size, then takes its own once
// it arrives: storage doesn't say how big an image is.
function measure(element: HTMLElement | undefined, slide: Slide) {
  if (!(element instanceof HTMLImageElement) || slide.width || !element.naturalWidth) return;
  slide.content.width = slide.width = element.naturalWidth;
  slide.content.height = slide.height = element.naturalHeight;
  slide.resize();
}
