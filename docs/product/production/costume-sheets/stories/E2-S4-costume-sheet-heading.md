---
id: production-costume-sheets.E2.S4
title: Head every costume sheet with "PLEASE NAME EVERYTHING!", instructions and a Wardrobe contact
epic: E2
status: done
---

## Story

As someone on the Wardrobe team, I want every costume sheet to start with "PLEASE NAME EVERYTHING!", this production's instructions and who to contact, set once by an Admin, so that every family gets the same message with their sheet and nobody retypes it.

## Acceptance criteria

### AC1: An Admin saves the instructions and email
Given I am an Admin on the Productions page, and 2027 is the newest production
When I enter Instructions "All Gang to have:-" and "Black pumps and black ankle socks", on two lines, and Wardrobe contact email "wardrobe@example.org" in the **Costume sheets** form, and save
Then the form shows both as saved, the two lines kept apart
And reloading the page shows the same

### AC2: Either field can be left empty
Given 2027's Costume sheets has Instructions and Wardrobe contact email "wardrobe@example.org"
When an Admin clears the email and saves
Then the save succeeds and the email shows empty, the Instructions unchanged

### AC3: A new production starts with the previous one's
Given 2027 is the newest production, and its Costume sheets has Instructions "All Gang to have:-" and Wardrobe contact email "wardrobe@example.org"
When an Admin starts 2028
Then 2028's Costume sheets form shows the same Instructions and email
And changing 2028's leaves 2027's as it was

### AC4: A new production after one with nothing saved starts empty
Given 2027's Costume sheets has nothing saved
When an Admin starts 2028
Then 2028's Costume sheets form shows both fields empty

### AC5: Only Admins see the form and only Admins can save
Given I signed in with Wardrobe and Director but not Admin
When I open the Productions page
Then there is no Costume sheets form
And a save sent straight to the API is refused as not allowed, and nothing changes

### AC6: An email that isn't one is refused
Given I am an Admin
When I save Wardrobe contact email "lesley at example"
Then the email field says it must be an email address, and nothing is saved

### AC7: Instructions over the limit are refused
Given I am an Admin
When I save Instructions of 2,001 characters
Then the save is refused saying the limit is 2,000 characters, and nothing is saved

### AC8: A stale save is refused
Given two Admins opened 2027's Costume sheets, and the first saved new Instructions
When the second saves their own
Then the second's save is refused, and the form shows what the first saved

### AC9: A past production's is view only
Given 2026 is a past production with saved Costume sheets
When a save for 2026 is sent to the API
Then it is refused with "You can view this past production, but not change it."

### AC10: Deleting a production deletes its settings
Given 2026 has saved Costume sheets
When an Admin deletes 2026
Then its Costume sheets are gone with the rest of its data

### AC11: The heading comes before the items on every costume sheet
Given 2027's Costume sheets has Instructions "All Gang to have:-" and "Black pumps and black ankle socks" on two lines, and Wardrobe contact email "wardrobe@example.org"
And the cast is Alex Morgan and Jo Brown
When the costume sheets are generated
Then each of Alex's and Jo's pages has, after their name, section and group and before the table, "PLEASE NAME EVERYTHING!", then "All Gang to have:-" and "Black pumps and black ankle socks" as separate lines, then "Any problems wardrobe@example.org"

### AC12: PLEASE NAME EVERYTHING! stands out
When the costume sheets are generated
Then "PLEASE NAME EVERYTHING!" is bold, red and larger than the instructions

### AC13: Empty settings leave only PLEASE NAME EVERYTHING!
Given 2027's Costume sheets has nothing saved
When the costume sheets are generated
Then each page has "PLEASE NAME EVERYTHING!" before the table, and no instructions or "Any problems" line

### AC14: No email, no contact line
Given 2027's Costume sheets has Instructions but no Wardrobe contact email
When the costume sheets are generated
Then each page shows the instructions and no "Any problems" line

### AC15: The casting sheets are unchanged
Given 2027's Costume sheets has Instructions and an email
When the casting sheets are generated
Then no page has "PLEASE NAME EVERYTHING!", the instructions or the email

### AC16: Help describes the form
Given I open Help for the Productions page
Then it describes the Costume sheets form: what each field is for, that it prints at the top of every costume sheet, that a new production starts with the previous one's, and that only Admins change it

### AC17: The costume sheets are two font sizes smaller
When the costume sheets are generated
Then their text is 9 pt, their headings 14 and 11 pt, and "PLEASE NAME EVERYTHING!" 11 pt, each two of Word's usual sizes down from the other documents'
And each item row is two lines of 9 pt text tall
And the casting sheets keep their 11 pt text

### AC18: Role is narrower, the costume columns wider
When the costume sheets are generated
Then the table's columns are #, Item Name, Role, From Wardrobe and From Cast Member at 7%, 28%, 13%, 28% and 24% of the page

### AC19: The instructions are in italics
Given 2027's Costume sheets has Instructions and Wardrobe contact email "wardrobe@example.org"
When the costume sheets are generated
Then the instructions and the "Any problems wardrobe@example.org" line are in italics
And "PLEASE NAME EVERYTHING!" is not

## Notes

- FRs: FR17, FR18, FR19
- Depends on: ADR 0045 accepted
- Larger than ~400 lines (a record with file and Dynamo stores, a route, the form, the copy on start and the sheet heading). It stays whole at the user's request (2026-12-13).
- The settings are one record per production, with a revision for stale saves, as an item's notes are: reuse the notes' save-and-refuse shapes and stale-save flow rather than copying them (CLAUDE.md, "Extend the shared piece").
- AC3 is the one thing that carries over between productions. Items and casting still never do (CLAUDE.md). The copy happens once, when the production starts; after that the two are independent.
- AC9 is the shared past-production rule (ADR 0036), and AC10 the shared production delete (ADR 0037): one check each that the new record uses them.
- The heading is the costume sheets' kind's choice, through the shared sheet document, as the hatching is (E2.S3): not a copy of the sheet. The settings join the costume sheets' existing load.
- Text is shown as text, never as markup, on the page and in Word.
- Tests use made-up text and `example.org` addresses only.
- AC17, AC18, AC19 and the red in AC12 were added 2026-12-13, at the user's request, before the PR merged.
- Out of scope: a settings page of its own; other departments' settings; the heading on the casting sheets, props list or mic plot.
