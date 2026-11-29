---
id: stores.E3.S5
title: Remove many images from a store at once
epic: E3
status: done
---

## Story

As a Scenery, Props or Wardrobe manager clearing out a store, I want to tick several photos and remove them in one go, so that I don't have to confirm each one in turn.

## Acceptance criteria

In each AC, the Props store has barrel.jpg, crown.jpg, lantern.png and throne.jpg, which is retired, and someone with Stage is on its page, unless the AC says otherwise.

### AC1: Someone who can change the store sees a checkbox on each tile
Then each tile has a small checkbox over the top-left corner of its photo, named for the image ("Select crown.jpg")
And no Remove button shows beside the search

### AC2: Nobody else sees them
Given someone with only Director is on the Props stores page
Then no tile has a checkbox, and there's no Remove button beside the search

### AC3: Ticking shows Remove beside the search, with the count
When they tick crown.jpg and lantern.png
Then a "Remove 2 images" button shows beside the search
And with only crown.jpg ticked it reads "Remove 1 image"

### AC4: Unticking the last one hides it again
Given crown.jpg is the only one ticked
When they untick it
Then the Remove button goes

### AC5: Ticking doesn't open the viewer
When they tick crown.jpg
Then the viewer stays closed, and choosing crown.jpg's photo still opens it

### AC6: Removing asks once, and cancelling keeps them
Given crown.jpg and lantern.png are ticked
When they choose "Remove 2 images", then "Cancel" in the confirmation that asks "Remove 2 images? This can't be undone."
Then nothing is removed, and both stay ticked

### AC7: Confirming removes every ticked image
Given the confirmation from AC6 is open
When they confirm
Then crown.jpg and lantern.png are removed with their descriptions, barrel.jpg and throne.jpg stay, and the Remove button goes

### AC8: Retired images can be ticked and removed too
When they tick throne.jpg and confirm its removal
Then throne.jpg is removed

### AC9: A search keeps only what it shows ticked
Given crown.jpg and lantern.png are ticked
When they search for "crown"
Then the button reads "Remove 1 image", and clearing the search leaves only crown.jpg ticked

### AC10: Removing everything shows the empty store
When they tick all four and confirm
Then the page says the Props store has no images yet

### AC11: Images already removed elsewhere say so, and the rest go
Given someone removed lantern.png in another browser since the page loaded
When they tick crown.jpg and lantern.png here and confirm
Then crown.jpg is removed, the page says "lantern.png isn't there any more.", and catches up with the store

### AC12: Images that couldn't be removed stay ticked
Given the connection drops while crown.jpg and lantern.png are being removed, after crown.jpg has gone
Then lantern.png stays, still ticked, and the page says "Couldn't remove 1 image. Try again."

## Notes

- FRs: FR35
- Depends on: stores.E3.S4 (the search bar the Remove button sits in), stores.E3.S3 (the tile layout)
- Each image is removed with the existing remove request, one per image, so the API's refusal (E1.S3 AC6) and "isn't there any more" (E1.S3 AC7) are already met and need only a wiring check. No new API.
- The checkbox sits over the photo's top-left corner, free since E3.S3 moved the icons into a row above it: at 320px the pencil, Retire and trash fill that row's whole width. It's an option of the shared grid, off on the production file pages. It comes before the open button in keyboard order, and a tick shows on the photo too, so a ticked tile is clear at a glance. Its look follows the app's other checkboxes (`AccessChoice.vue`, `ItemEditor.vue`). The confirmation is the shared `ConfirmDialog`, and its wording follows E1.S3's ("Remove throne.jpg? This can't be undone.") and E2.S2's counts ("Replace 2 files?").
- The button says "Remove", not "Delete", as the trash icon does. It's hidden, not disabled, when nothing is ticked (CLAUDE.md, "Simplicity").
- Ticks live only on the page: leaving it, or reloading, clears them.
- After removing, focus goes where a single remove sends it (`dropThenRefocus`).
- Decided by Nick Hirst, 2026-11-28: a checkbox at the top left of each tile and a Remove button beside the search, built in the E3 batch. On ux-reviewer's advice, the checkbox goes over the photo's corner, not in the icon row.
- Out of scope: a "select all" checkbox; ticking on the production file pages; retiring or restoring many at once.
- Since stores.E3.S6 (2026-11-29), the button and its confirmation count in the store's own word, "Remove 2 props", and the button sits in the selection bar with Clear selection and Retire.
