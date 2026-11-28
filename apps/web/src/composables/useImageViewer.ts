import { type IconDefinition, icon } from "@fortawesome/fontawesome-svg-core";
import type PhotoSwipe from "photoswipe";
import "photoswipe/style.css";
import { onUnmounted } from "vue";
import { icons } from "@/utils/icons.ts";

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
}

/** What the viewer's Open and Download do with the image shown: the page's to handle, as a
 *  row's are. Each is called during the click, so a new tab may open then. A page that edits
 *  its images gives an Edit too, which the viewer calls once it has closed, so whatever it
 *  opens keeps focus. */
export interface ViewerActions {
  open(name: string): void;
  download(name: string): void;
  edit?: ((name: string) => void) | undefined;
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
    const shown = () => images[pswp.currIndex]?.name ?? "";
    // A button named for the image shown, kept up as it changes.
    const button = (verb: string, order: number, glyph: IconDefinition, act: () => void) => ({
      name: verb.toLowerCase(),
      // Its tooltip, as PhotoSwipe's own buttons have.
      title: verb,
      order,
      isButton: true,
      html: icon(glyph).html.join(""),
      onClick: act,
      onInit: (element: HTMLElement) =>
        pswp.on("change", () => element.setAttribute("aria-label", `${verb} ${shown()}`)),
    });
    // A line of text under the bar, kept up as the image shown changes: as text, never markup.
    const caption = (name: string, text: (image: ViewerImage | undefined) => string) => ({
      name,
      appendTo: "root" as const,
      onInit: (element: HTMLElement) => {
        element.classList.add("pswp__hide-on-close");
        pswp.on("change", () => {
          element.textContent = text(images[pswp.currIndex]);
        });
      },
    });
    pswp.on("uiRegister", () => {
      // On a line of its own under the bar: between the counter and the buttons, a phone
      // leaves it no room. Its description, if it has one, goes under it.
      pswp.ui?.registerElement(caption("name", (image) => image?.name ?? ""));
      pswp.ui?.registerElement(caption("description", (image) => image?.description ?? ""));
      // Beside the zoom control and Close, sharing their keyboard handling.
      pswp.ui?.registerElement(button("Open", 8, icons.openInTab, () => actions.open(shown())));
      pswp.ui?.registerElement(
        button("Download", 9, icons.download, () => actions.download(shown())),
      );
      const { edit } = actions;
      if (edit) {
        pswp.ui?.registerElement(
          button("Edit", 7, icons.edit, () => {
            const name = shown();
            afterClose = () => edit(name);
            pswp.close();
          }),
        );
      }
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
