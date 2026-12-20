---
id: production-props.E7.S1
title: A note on each prop
epic: E7
status: done
---

## Story

As someone on the props team, I want to add a short note to a prop, such as "borrowed from 3rd Chester" or "goes stage left after the scene", so that whoever sets and collects it has what they need, on the page and on the printed props list.

## Acceptance criteria

### AC1: A prop can be added with a note
Given pat, with Stage, is adding a prop to Pirate Sketch
When pat adds "Treasure chest" with the note "Borrowed from 3rd Chester, return after the show"
Then the card shows "Treasure chest" with that note under it, and the note is still there on reload

### AC2: A prop without a note shows nothing extra
Given pat adds "Telescope" to Pirate Sketch and leaves the note empty
When the card shows
Then it shows "Telescope" and its roles, with no note and no empty space for one

### AC3: Editing changes the note
Given "Treasure chest" has the note "Borrowed from 3rd Chester, return after the show"
When pat edits it, changes the note to "Goes stage left after the scene" and saves
Then the card shows the new note

### AC4: Clearing the note removes it
Given "Treasure chest" has a note
When pat edits it, empties the note and saves
Then the card shows no note, and the edit form's note is empty when opened again

### AC5: A note is up to 500 characters
Given pat is adding or editing a prop
When pat types a note of 500 characters
Then the note field says "0 characters left", and takes no more

### AC6: The API refuses a note over 500 characters
Given "pat" has Stage
When pat sends a request to add or edit a prop with a note of 501 characters
Then the response is 400, and nothing is saved

### AC7: Props saved before notes have no note
Given "Lantern" was saved before props had notes
When anyone opens Village Square's props page, or pat edits Lantern
Then the card shows no note, and the edit form's note is empty

### AC8: The Word props list shows each prop's note
Given Pirate Sketch has "Treasure chest" with the note "Borrowed from 3rd Chester, return after the show", and "Telescope" with no note
When anyone generates the props list
Then Treasure chest's Prop cell shows its name with the note under it, and Telescope's shows only its name

## Notes

- FRs: FR30
- Depends on: production-props.E6.S4 (done)
- The note goes in the existing add/edit prop form, as a labelled "Note" text area after Quantity, and saves with the rest of the prop. Edits have no revision check today, and the note doesn't add one.
- Reuse the shared note limit (`MAX_NOTE_LENGTH`, `SavedNoteText`) and `CountedTextarea`, which shows the count only near the limit and takes no more, as costume fields do (CLAUDE.md: "Show a limit only near the limit"). Its own tests cover the count, so AC5 needs only a check that the prop form uses it.
- The note is trimmed when saved, and "" means no note. Line breaks are kept on the card and in the Word cell.
- On the card the note sits under the name, in the card's secondary text style, so the name still leads.
- In Word the note goes inside the Prop cell rather than in a new column, so the table still fits a portrait page.
- Seeing the note needs no permission (FR3). Only Stage or an Admin sees the edit form, as today (FR19). The existing permission tests cover that: no new test.
- A note is free text and could hold personal details. Like Props notes, it's for the production team only. Add the note to ADR 0022's "Later changes" note for the Props List (what the file may hold).
- The Overview's and Props page's counts and sorting don't change.
- Cutting an item already removes its props, notes included: no new clean-up.
- Out of scope: searching or filtering by note, and a note per carrier.
