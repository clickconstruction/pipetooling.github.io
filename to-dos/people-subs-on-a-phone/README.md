---
name: "People → Subs on a phone"
number: 521
group: close
status: asked 2026-12-25 with the audit of People on a phone · built the same day as three PRs, all merged 2026-12-26 · PR 1, the roster's cards and a sub's sheet, in v2.9870 · PR 2, the ledger's bank tick and bank lines, in v2.9886 · PR 3, the four tiles, in v2.9884 · looked at in the lens's sealed frame at 375 px on invented people · not looked at on a real phone
summary: >
  People → Subs drew cards on a phone and kept the bench, the documents, the portal, the work orders and the track
  record behind a link to the desk's six-column table, which scrolled sideways. This card puts all of it on the card
  or on the sheet the card opens, retires the link, and gives the phone's ledger the bank tick and its bank lines.
next: The owner's own look on a phone, on People → Subs and on its Ledger. Then delete the folder.
size: M as a train of three (M · S · S)
blocker: The owner's own look.
ver: v2.9870
---

# People → Subs on a phone (#521)

Written 2026-12-25. The mock-up is [`mockup.html`](mockup.html) beside this file. Every name and amount in it is made up.

## The ask

The owner's goal for People, carried from punch list #516:

> I need to offer the same capability on mobile as I do in desktop.

Card #516 did the Pay tabs. An audit of the rest of People on 2026-12-25 split what was left across five sessions. This card is Subs. The others are Hours, Users, the small pay fixes (#520) and the wide tables outside Pay (#519).

## What the audit found, checked in the code

| Found | True | What this card does |
|---|---|---|
| The roster's cards leave out the bench, the documents, the portal, open work orders, the track record, the credit note and the General Conditions pill | Yes | PR 1 |
| *Show the full table, with the bench and the documents* swaps in the desk's table, which scrolls sideways | Yes | PR 1 retires it |
| The tiles drop *Adds up* on a phone, and *On nobody's row* when it is zero | Yes | PR 3 |
| The ledger's phone list has no bank tick | Yes. A ticked line read *✓ checked* and nothing could be ticked | PR 2 |
| The ledger's phone list has no By date view | No. **By date** and **By sub** are both there on a phone. What a phone lacked on By date was *Find bank lines*, the match to a bank line, its undo, the sending number and what was left on the sheet | PR 2 |
| The tab reads 768 px as a phone, not the app's 640 px | Yes. Left as it is: see *The two widths* | none |

## The decision

- **A card opens a sheet.** A card keeps what is read at a glance: the name, what we owe, the status, the credit note and the pills. One press at its foot opens the sub's sheet, which holds the rest. The press says what is behind it: *Bench · Portal · 2 documents · 1 work order*.
- **The acts stand in the sheet, never on the card.** *Reactivate* saves on one press. On a card a scroll could press it. This is card #516's rule for *Record payment*.
- **The table is gone from a phone.** Every desk column and the Documents row has a home on the card or in the sheet, so nothing is left behind the link and the link is retired.
- **The parts of #516 are reused.** The sheet is `PhoneSheet`. The presses and typed boxes take `PAY_WINDOW_PHONE_CSS` through `data-pay-window`, which the tab now draws for itself on a phone.
- **A desk stays as it is.** Its pills now come from the component the cards draw, with the same markup.

## The plan

| PR | What | Where |
|---|---|---|
| 1 | The roster: the card's credit note, pills and foot press, the sub's sheet, the link retired, presses a fingertip tall | `PeopleSubsTab.tsx`, `SubRosterPhoneSheet.tsx`, `SubComplianceBadges.tsx`, `SubPortalGlobeButton.tsx`, `lib/people/subRosterPhone.ts` |
| 2 | The ledger's phone list: the bank tick, *Find bank lines*, the match and its undo, the sending number, what is left on the sheet | `components/jobs/SubPaymentsLedger.tsx`, shared with Jobs → Subs |
| 3 | The four tiles on a phone, two to a row | `PeopleSubsReach.tsx` |

## The two widths

`PeopleSubsTab` and `SubPaymentsLedger` ask `useIsNarrowScreen`, which answers at 768 px. The phone rule's presses (`PAY_WINDOW_PHONE_CSS`) and the rest of the app's phone screens answer at 640 px. No test showed a fault, so the 768 px line stays.

What it means: from 641 to 768 px the roster draws its cards and the sheet, with presses the size a desk draws them. That is a tablet held upright or a narrow window, where a pointer or a steadier hand is likelier. Moving the tab to 640 px would give that width the six-column table back, which does not fit it.

## How to verify

In the lens's sealed frame at 375 × 812, on invented people, so nothing reaches the live data. The sample world has one sub and no sub sheets.

- No part of People → Subs scrolls sideways, on the Roster or on the Ledger.
- Every press is 44 px tall, or has that reach. A typed box is 16 px.
- A card's foot press opens the sheet. **Bench…** opens its form there, and **Put on the bench** turns the sheet to **Reactivate**.
- **+ File a document** in the sheet files one, and its pill turns on the card.

Looked at this way on 2026-12-25: the cards, the sheet, the bench and the way back, and a COI filed from the sheet.

**Not looked at, and why.** The sheet of what we owe and a ledger line, at phone width with money on them: the sample world has no sub sheets, so the render tests hold these. Nothing was looked at on a real phone: this machine has no login. On a real phone, look at the date box in the bench form and in a document's row, the portal's window opened from the sheet, and the bank line picker on a ledger line.

## Left for later

- The windows this tab opens were not sized for a phone here: Record payment and Back-charge (`SubLaborPaymentModals`), *Whose is it…*, *Take the teammates off…* and the papers. They open and work on a phone as they did.
- The sheet of what we owe is the schedule's `ScheduleSheet`. Its own **Close** stands 35 px tall.
- A bench or a document save that fails replaces the whole tab with its error, at every width. It was so before this card.
