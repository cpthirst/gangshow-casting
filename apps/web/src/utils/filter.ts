// What the app's filter bars share: how typed text matches, and how the matches are counted.

// Case- and accent-free text, so "zoe" finds "Zoë" (standard Unicode normalisation).
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("en-GB")
    .trim();

/** Whether any of the texts contains what's typed, ignoring case and accents. */
export function textMatches(typed: string, ...texts: (string | undefined)[]) {
  const query = plain(typed);
  return texts.some((text) => text !== undefined && plain(text).includes(query));
}

/** "1 image", "2 images". */
export const counted = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

/** "56 cast members", or "12 of 56 cast members" while filtered. */
export const matchesLabel = (shown: number, total: number, filtered: boolean, noun: string) =>
  filtered ? `${shown} of ${counted(total, noun)}` : counted(total, noun);
