---
id: stores.E3.S3
title: Mark a stores item as retired
epic: E3
status: done
---

## Story

As a Scenery, Props or Wardrobe manager, I want to mark an item as retired, with when and why, without deleting its photo, so that the store shows what's really there while we keep a record in case it's ever rebuilt.

## Acceptance criteria

In each AC, the Props store has barrel.jpg, crown.jpg and throne.jpg ("Painted wood, heavy"), and someone with Stage is on its page, unless the AC says otherwise.

### AC1: Someone who can change the store sees Retire
Then each image that isn't retired has a Retire button, with the moon icon, on its thumbnail and in the viewer, named for the image ("Retire throne.jpg")

### AC2: Nobody else sees it, and the API refuses them
Given someone with only Director is on the Props stores page
Then no image has a Retire button
And a retire request from them is refused with the Stage department's refusal

### AC3: Retire asks when and why
When they choose Retire on throne.jpg
Then a labelled dialog opens with **Date retired**, set to today, and **Reason**

### AC4: Saving marks it retired and keeps the photo
Given the dialog from AC3
When they enter "Leg snapped at the 2026 get-out" and save
Then throne.jpg shows greyed out in the grid, and it can still be opened, viewed and downloaded

### AC5: A reason is needed
Given the dialog from AC3
When they save without a reason
Then the dialog stays open and says a reason is needed

### AC6: The reason has the description's limit
Given the dialog from AC3
When the reason passes 300 characters
Then it can't be saved, and the count shows only near the limit, as for a description

### AC7: Cancelling changes nothing
Given the dialog from AC3
When they cancel
Then throne.jpg isn't retired, and focus returns to its Retire button

### AC8: Retired images sit at the bottom of the grid
Given throne.jpg and barrel.jpg are retired
Then the grid shows crown.jpg, then barrel.jpg and throne.jpg, greyed out and in name order, after it

### AC9: The viewer's info button says why
Given throne.jpg was retired on 3 November 2026, for "Leg snapped at the 2026 get-out"
When anyone signed in opens it in the viewer
Then it has an info button beside download, which shows "Retired 3 November 2026" and the reason

### AC10: An image in store has no info button
When anyone opens crown.jpg in the viewer
Then there's no info button

### AC11: Restore undoes it
Given throne.jpg is retired
When someone with Stage chooses Restore in its info and confirms
Then throne.jpg is back in name order with the others, no longer greyed, and its date and reason are gone

### AC12: Only those who can change the store can restore
Given throne.jpg is retired
When someone with only Director opens its info
Then it has no Restore button, and a restore request from them is refused

### AC13: The overview counts only what's in store
Given throne.jpg is retired
When anyone opens the Stores overview
Then it shows Props with "2 images"

### AC14: A retired image can still be deleted
Given throne.jpg is retired
When someone with Stage deletes it with the trash icon and confirms
Then it's gone from the store, with its date and reason

### AC15: An image deleted elsewhere says so
Given throne.jpg was deleted in another browser since the page loaded
When they retire it
Then the page says it's no longer in the store, and the grid catches up

## Notes

- FRs: FR29, FR30, FR31, FR32
- Depends on: stores.E3.S1 (the dialog and the 300-character count follow the description's), stores.E2.S3 (AC13)
- Retiring keeps the image in file storage. Its date and reason are stored beside its description, so the ADR from E1.S1 is amended to say so. No new AWS resource.
- Safeguarding: a reason is about the item. Help (E5.S1) says not to name cast members in it, as for descriptions. It's shown as text, never as HTML.
- The icon comes from the app's shared Font Awesome set (`utils/icons.ts`). It is `faMoon`, a moon: the item is retired, not gone, distinct from the trash icon that deletes.
- The grid and viewer are shared with the production gallery. The greyed look, the bottom-of-grid order and the info button are options of the shared pieces, off on the production pages, and tested once in the shared pieces' own tests.
- A retired image keeps its pencil: its name and description can still be edited.
- Decided by Nick Hirst, 2026-11-28: date and reason, undoable with Restore. Who retired it isn't kept: a retirement would otherwise hold a team member's username indefinitely, shown to everyone signed in, beyond the team data CLAUDE.md allows.
- Decided by Nick Hirst, 2026-11-28, on ux-reviewer's advice: a tile's icons come off the photo, into a row of their own above it, as a list's icons come first. Three 44px phone icons would cover a 140px tile's whole top strip. Each tile, top to bottom:
  - the icon row (`.thumb-icons`, no longer positioned over the photo): left-aligned, wrapping as a safety net, the shared `.icon-button` sizes, in the order pencil, Retire, trash. Someone who can't change the store sees no row.
  - the square photo.
  - the name on one line, cut short with an ellipsis.
  - the description, if any, cut to two lines (no space kept when there's none), inside the open button.
- The grid is `repeat(auto-fill, minmax(8.5rem, 1fr))`: two columns at 320px and 360px, about six on desktop. A retired tile greys only its photo, never its icons, and has a "Retired" `.pill` on its own line under the name, so grey isn't the only sign. Its Retire icon goes, leaving pencil then trash. The production file pages use the same tile: their row holds only the trash, and their images have no description.
- Out of scope: a history of retirements and restores; retiring several at once.
