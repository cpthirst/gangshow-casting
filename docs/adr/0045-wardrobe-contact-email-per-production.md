# 0045. A Wardrobe contact email per production

- **Status**: Accepted
- **Date**: 2026-12-13
- **Deciders**: Nick Hirst

## Context

The Wardrobe lead wants every costume sheet to start with the same message: **PLEASE NAME EVERYTHING!**, the year's instructions (what every cast member brings, the Costume Parade date), and "Any problems" followed by their email address (production-costume-sheets FR17, FR18).

Two rules stand in the way:
- **The repo is public.** Anything written into the code, tests or seed data is published. A volunteer's address can't go there, and the instructions name a date that changes every year.
- **iCUE keeps almost nothing about the team.** CLAUDE.md allows only each account's username (ADR 0018) and its use of the app (ADR 0023). An email address is a new kind of personal data about an adult volunteer, so it needs a decision.

## Options considered

1. **Write the text and address into the sheet builder**: no new data / publishes the address in the public repo, and every change, including the yearly date, needs a release.
2. **Let the address sit inside the free-text instructions**: one field / the app stores contact data without saying so, nothing checks it's an address, and nobody reviewing the data model would know it's there.
3. **A Costume sheets record per production, with the instructions and an optional contact email, that only Admins change**: the address is named, checked and scoped like the rest of the production's data / one more small record, and one exception to the team-data rule.

## Decision

We will keep one **Costume sheets** record per production: **Instructions** (free text, at most 2,000 characters) and an optional **Wardrobe contact email**. Only Admins change it, on the Productions page; every signed-in account can read it, because it prints on the sheets everyone can generate.

The email is a contact address its owner chose to give to cast families. It is the only contact detail iCUE keeps, and nothing about the team beyond usernames, usage and this address. It lives only in the production's data: never in code, tests, fixtures or seed data, which use `example.org` addresses. A new production starts with a copy of the newest production's record, so the contact carries over until an Admin changes it; this record is the one thing that does, and items and casting still never carry over. Each production's copy goes when that production is deleted (ADR 0037).

CLAUDE.md's safeguarding rule names this exception.

## Consequences

- **Easier**: Wardrobe changes the message or the contact each year without a release; the address is visible as data, not hidden in prose.
- **Harder**: one more per-production record to clear when a production is deleted, and one more exception to remember in the team-data rule.
- **Revisit if**: someone asks for more contact details (a phone number, contacts for other departments), or for the cast's own contact details. Either needs its own ADR, not an extension of this one.
