# 0044. Selecting many in a list

- **Status**: Accepted
- **Date**: 2026-11-29
- **Deciders**: Nick Hirst

## Context

A store's page lets someone tick images and act on all of them at once: Select all, Clear selection, Retire and Remove (stores.E3.S5, stores.E3.S6). This is the app's first list where things are selected and acted on together, and others may follow, such as the Cast list or a production's files. Without one pattern, each would grow its own buttons, wording and layout.

Three things went wrong on the way, so the pattern has to rule them out:
- **The page jumped.** The first tick made Clear selection, Retire and Remove appear beside the search. At 320px each pill is about 170px wide, so they wrapped onto new rows and pushed the list down. Desktop jumped too.
- **Focus was lost.** A button that hides itself once pressed, like Select all, dropped keyboard focus.
- **Requests flooded.** Sending one request per ticked item, all at once, could hit the API's throttles on a whole store.

## Options considered

1. **Buttons inline beside the search**, as first built: simple, but it jumps at every width once more than one button shows.
2. **Swap the search row for the selection's buttons** (Gmail and Google Photos on the web): steady on desktop. At 320px three text buttons still wrap, unless they become icons only, which hides the count from a bulk Remove.
3. **Always keep room for the buttons**: nothing moves, but a phone gives two or three empty rows to buttons that aren't showing.
4. **A "Select" mode, or a "More" menu**: nothing moves, but every bulk action takes an extra tap, and the app has no menu pattern yet.
5. **A selection bar of its own**: fixed to the foot of the screen on phones, as iOS Photos, Google Photos on mobile and Material's contextual bottom bar do; on desktop it shares the count's row under the search, which keeps room for it. It's a new pattern, and on phones it must not hide what has focus.

## Decision

We will select many through the shared search bar, `FilterBar`, as option 5 describes. A list that can be selected from:

- **Ticks**: a checkbox on each item, named for it ("Select crown.jpg"), shown only to those who may make the changes the list offers.
- **Select all**: sits in `FilterBar`'s `actions` slot, beside the search's Clear. It ticks every item the search shows, never ones it hides, and a search unticks what it hides. It shows while anything shown is unticked.
- **The selection bar**: holds what's done to the ticked items, in `FilterBar`'s `selection` slot. The page passes the slot only while anything is ticked, and `selectionLabel` names the bar's group ("2 props selected").
  - Its buttons, in this order: Clear selection (an × icon button), then each change, as pills like the search bar's.
  - On a phone it's fixed to the foot of the screen, over the list. The page keeps matching room below its last row and for anything tabbed to.
  - On a wide screen it shares the count's row under the search. `selectable` keeps that row as tall as the bar, beneath a hairline dividing it from the search, so the first tick moves nothing.
- **Hiding and focus**: each control is hidden, never disabled, when it would do nothing. One that hides itself when pressed hands focus to the control that takes its place: Select all to Clear selection and back, and a finished change to Select all.
- **Wording**: buttons count what they act on in the list's own word, from one place: a store's `item` in the shared list of stores ("Retire 2 sets", "Remove 1 prop", "Retire 3 costumes"). The same word goes in the change's dialog or confirmation and in its "Couldn't …" message.
- **Requests**: a change to many sends the existing one-item request for each, through `sendEach`, no more than six at a time. Items gone since the page loaded say so, through `manyProblem`. Those that fail stay ticked, with "Couldn't retire 1 prop. Try again."

## Consequences

- **Easier**:
  - A new list that selects many gets the bar, its layout at every width and its no-jump room by passing two slots to `FilterBar`.
  - Bulk actions need no new API route, and the API's own checks and refusals apply to each item as they do to one.
- **Harder**:
  - A bar fixed over the list has to keep its room at the page's foot, or it hides the last row.
  - A list that adds selection must also give a word for its items.
  - A page with many changes may outgrow one row on a phone; a third text button won't fit at 320px.
- **Revisit if**:
  - A list needs more than two changes for its selection.
  - Lists grow to hundreds of items, where one request each, six at a time, is too slow; that would call for a bulk route, through a story.
  - A list needs selecting across a search.
