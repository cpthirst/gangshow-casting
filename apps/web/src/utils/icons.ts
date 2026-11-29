// The app's icons, named by what they mean, so every page uses the same icon for the same
// job (ADR 0013). Font Awesome's free solid set; each is imported on its own, so only these
// are bundled. Icons are decorative: the button or link around them carries the name.
import {
  faArrowDown,
  faArrowRightArrowLeft,
  faArrowUp,
  faChevronLeft,
  faChevronRight,
  faCircle,
  faCircleDot,
  faCircleInfo,
  faCircleQuestion,
  faDownload,
  faFile,
  faFileAudio,
  faFileExcel,
  faFileImage,
  faFilePdf,
  faFilePowerpoint,
  faFileWord,
  faGripVertical,
  faHammer,
  faKey,
  faList,
  faMicrophone,
  faMoon,
  faPen,
  faPersonWalkingLuggage,
  faShirt,
  faSquareXmark,
  faTrashCan,
  faTriangleExclamation,
  faUpRightFromSquare,
  faUserCheck,
  faUserSlash,
  faUsers,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";

export const icons = {
  edit: faPen,
  // Open an item's page for each department from the Production overview.
  scenery: faHammer,
  props: faPersonWalkingLuggage,
  sfx: faFileAudio,
  micPlot: faMicrophone,
  wardrobe: faShirt,
  remove: faTrashCan,
  // Retire a stores image: it's kept, not gone, unlike the trash icon's delete.
  retire: faMoon,
  // Untick everything selected.
  clearSelection: faXmark,
  // A file on an item's Scenery, SFX or Wardrobe page: one for each type the team uses most, and a general
  // one for the rest. Every image type shares one, as the free set has no PNG or JPG icon.
  file: faFile,
  pdfFile: faFilePdf,
  wordFile: faFileWord,
  excelFile: faFileExcel,
  powerPointFile: faFilePowerpoint,
  imageFile: faFileImage,
  // Audio only on an item's SFX page, where it plays in the browser.
  audioFile: faFileAudio,
  // The image viewer's: show the image alone in a new tab, or save it.
  openInTab: faUpRightFromSquare,
  download: faDownload,
  // An account's actions on the Accounts page.
  resetPassword: faKey,
  disable: faUserSlash,
  enable: faUserCheck,
  cast: faUsers,
  // The Excel files: the casting grid and the mic plot.
  exportFile: faFileExcel,
  // Every role exports Word documents from the Overview.
  exportWord: faFileWord,
  drag: faGripVertical,
  moveUp: faArrowUp,
  moveDown: faArrowDown,
  moveToOtherHalf: faArrowRightArrowLeft,
  allItems: faList,
  back: faChevronLeft,
  forward: faChevronRight,
  // A different shape for each clash severity, so it never relies on colour alone.
  error: faSquareXmark,
  warning: faTriangleExclamation,
  info: faCircleInfo,
  // Opens a page's help (in-app-help).
  help: faCircleQuestion,
  // A person's timeline on the Overview: in an item, or not. Different shapes, so it never
  // relies on colour alone.
  inItem: faCircleDot,
  notInItem: faCircle,
};
