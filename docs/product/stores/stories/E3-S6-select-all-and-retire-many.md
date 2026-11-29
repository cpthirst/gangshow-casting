---
id: stores.E3.S6
title: Select all, clear the selection, and retire many images at once
epic: E3
status: done
---

## Story

As a Scenery, Props or Wardrobe manager sorting out a store, I want to tick every image at once, clear my ticks, and retire the ticked images in one go, so that I can tidy a large store without working through it image by image.

## Acceptance criteria

In each AC, the Props store has barrel.jpg, crown.jpg, lantern.png and throne.jpg, which is retired, and someone with Stage is on its page with nothing ticked, unless the AC says otherwise.

### AC1: Select all shows beside the search
Then a "Select all" button shows beside the search
And no "Clear selection", Retire or Remove button shows

### AC2: Nobody else sees the selection buttons
Given someone with only Director is on the Props stores page
Then there's no "Select all", "Clear selection", Retire or Remove button

### AC3: Select all ticks every image shown
When they choose "Select all"
Then all four images are ticked, retired throne.jpg included
And "Select all" goes, and "Clear selection", "Retire 3 props" and "Remove 4 props" show

### AC4: Select all ticks only what a search shows
Given they have searched for "crown"
When they choose "Select all"
Then only crown.jpg is ticked, and clearing the search leaves only crown.jpg ticked

### AC5: Select all shows while anything shown is unticked
Given crown.jpg is ticked
Then "Select all" and "Clear selection" both show

### AC6: Clear selection unticks everything
Given all four images are ticked
When they choose "Clear selection"
Then nothing is ticked, "Select all" shows again, and "Clear selection", Retire and Remove go

### AC7: Retire counts only images still in store
Given crown.jpg and throne.jpg are ticked
Then the button reads "Retire 1 prop"
And with only throne.jpg ticked there's no Retire button, though "Remove 1 prop" shows

### AC8: Retire asks once, when and why
Given crown.jpg and lantern.png are ticked
When they choose "Retire 2 props"
Then the retire dialog opens, headed "Retire 2 props", with **Date retired** set to today and **Reason**

### AC9: Saving retires every ticked image in store
Given the dialog from AC8
When they enter "Replaced for the 2027 show" and save
Then crown.jpg and lantern.png show greyed out at the bottom of the grid, each giving that date and reason in the viewer's info
And nothing is ticked any more

### AC10: Cancelling retires nothing and keeps the ticks
Given the dialog from AC8
When they cancel
Then neither image is retired, both stay ticked, and focus returns to the Retire button

### AC11: A reason is needed
Given the dialog from AC8
When they save without a reason
Then the dialog stays open and says a reason is needed, and nothing is retired

### AC12: Images that couldn't be retired stay ticked
Given the connection drops while crown.jpg and lantern.png are being retired, after crown.jpg is done
Then crown.jpg is retired, lantern.png stays in store and ticked, and the page says "Couldn't retire 1 prop. Try again."

### AC13: Images already removed elsewhere say so, and the rest are retired
Given someone removed lantern.png in another browser since the page loaded
When they tick crown.jpg and lantern.png here and retire them
Then crown.jpg is retired, the page says "lantern.png isn't there any more.", and the grid catches up with the store

### AC14: Removing many still works from Select all
Given they chose "Select all"
When they choose "Remove 4 props" and confirm
Then the page says the Props store has no images yet

## Notes

- FRs: FR36
- Depends on: stores.E3.S5 (the ticks and the Remove button), stores.E3.S3 (retiring and its dialog)
- Each image is retired with the existing retire request, one per image, as Remove sends one remove request per image. So the API's refusal (E3.S3 AC2) is already met and needs only a wiring check. No new API.
- The buttons sit in the search bar's actions, where Remove is today, in the order Select all, Clear selection, Retire, Remove. Each is hidden, not disabled, when it can't do anything (CLAUDE.md, "Simplicity"). Check the bar at 320px; on phones the buttons may wrap to a row of their own below the search.
- "Clear selection" is a different button from the search's "Clear", which empties the search.
- The retire dialog is the shared `StoreRetireDialog`, headed with the count rather than a name. Its date default, reason limit and messages come from E3.S3 (AC3, AC5, AC6) and need only a wiring check.
- After a retire, focus goes to "Select all", which shows again once nothing is ticked. Select all and Clear selection each hide themselves when pressed, so focus passes to the other, which takes its place (ux-reviewer, agreed 2026-11-29).
- Selection bar, agreed 2026-11-29 after the first tick pushed the grid down:
  - Clear selection (an × icon), Retire and Remove gather in a bar of their own, which is shared through the search bar (FilterBar).
  - On phones it's fixed to the foot of the screen, over the grid, as photo apps do.
  - On a wide screen it shares the count's row under the search, which keeps room for it, so the grid never moves.
  - The browser walks check it at 320, 360 and 1280px.
- Each store counts what's ticked in its own word, from the shared list of stores: "Retire 2 sets", "Remove 1 prop", "Retire 3 costumes". This covers the selection bar's buttons and name, the retire dialog's heading, Remove's confirmation and the "Couldn't …" messages. It changes E3.S5's "Remove N images" too. The count under the search and the empty-store message still say "images", as they count the photos. Decided by Nick Hirst, 2026-11-29.
- Requests for many images go a few at a time (six), so ticking a whole store doesn't flood the API; removing many shares this.
- Decided by Nick Hirst, 2026-11-29:
  - The labels give the count, in the app's own words: "Retire 2 images" and "Remove 2 images", not "Retire All" or "Delete All".
  - Select all ticks only what the search shows.
  - Retire and Remove show from one ticked image.
- Out of scope: restoring many at once; ticking on the production file pages; a select-all checkbox in place of the button.
- The pattern is recorded for every list that selects many in [ADR 0044](../../../adr/0044-selecting-many-in-a-list.md).
