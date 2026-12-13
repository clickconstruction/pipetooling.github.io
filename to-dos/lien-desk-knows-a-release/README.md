---
name: "The Lien desk knows a signed waiver and release, and the dev seat can set a claim by hand"
number: 513
group: ready
status: written 2026-12-13 on the owner's word · piece 1 built 2026-12-13 as v2.9736, the dev seat alone · piece 2a built 2026-12-13 as v2.9737, client only, the desk's line · pieces 2b and 3 not started
summary: >
  A claim was worked out from a job's open bills while a signed release sat in a mailbox. A
  person remembered the release, and the app did not. The dev seat could dry-run the affidavit
  but could not set the claim by hand, record the release, or say what the claim is made of.
  Three pieces close that: the seat sets a claim by hand, the desk knows a signed waiver and
  release, and the dry run says what the claim is made of.
next: Piece 2b, the affidavit dry run's same line and the seat's pair that records a waiver signed outside the app. Then piece 3. The look for piece 2a is by the road in `docs/recent-features/v2.9737.md`. No call is open.
size: M
blocker: none
mockup: not required — piece 2a adds lines to a box the Affidavits pane already draws, in that box's own style
opinion: build — the claim box and its table exist, so piece 1 is a door onto them and nothing new
---

# The Lien desk knows a signed waiver and release, and the dev seat can set a claim by hand

Written 2026-12-13, hand-off run 37. That day the owner and the dev seat worked a lien question on a job. The affidavit dry run worked out a claim from the open bills. A signed release for part of that money sat in a mailbox, and nothing on the Lien desk said so. The owner's word: *Please help me write the card and then implement it today, right now.*

## The words

This card says **a signed waiver and release** for the paper given for a payment. It was first written as *a release on record*. That name was changed on 2026-12-13, because the Lien desk already says *Release of record* for a different paper: the release of a filed lien, recorded with the county. The two must never read alike on a desk where one frees a property and the other gives up a claim to money.

## What is there today

- **A claim set by hand exists on the desk.** The claim box on Monthly notices (`src/components/jobs/LienClaimBox.tsx`) saves one row a job on `job_lien_claim_corrections` through `src/lib/jobs/lienClaimCorrectionIo.ts`: an amount off what the sent bills owe, a required reason, who and when. The Affidavits pane and the dev seat's `plan_affidavit_draft` already read it (`correctedClaim` in `src/lib/jobs/lienClaimCorrection.ts`).
- **The dev seat could not write that row.** It could only read the claim back.
- **The desk did not read the waivers the app keeps.** Each waiver and release made on Bill Customer is a row on `job_lien_releases`, with its form, its amount, its signed day and the bills it covers. No pane of the Lien desk read that table. A waiver signed outside the app is a file in a mailbox or a Drive folder, with no row at all.
- **The dry run says a figure and not its parts.** `plan_affidavit_draft` answers the claim as one number.

## The plan

Three pieces, in build order, one small PR each.

1. **The dev seat sets or clears a job's claim by hand, with a reason.** `plan_claim_by_hand` → `apply_claim_by_hand`, beside `plan_affidavit_draft`. The dry run shows the worked-out amount, the new amount, the reason and what the paper would say, and writes nothing. The apply writes the claim box's own row as the signed-in dev. It is refused in words once the paper is sent for approval, approved, held, filed or missed. No migration.
2. **A signed waiver and release.** Two PRs. **2a, client only:** the Affidavits pane reads the job's `job_lien_releases` rows and says each one past a draft under *Ask the attorney before this is filed*: its form, the day signed, the through date, the amount and the bills it covers. A draft or a voided row does not warn. **2b, the dev seat:** the affidavit dry run says the same line, and a plan → apply pair records a waiver signed outside the app on a job, with the file taken from a mail hit or a Drive file. The table exists, so 2b owes a migration only if a row recorded by hand needs a mark of its own.
3. **The affidavit dry run says what the claim is made of.** Each open bill with its day, what was paid against it, what is open, and any release on record that covers it.

## Stays with people

Send for approval, approve, sign, notarize and record with the county. The seat sets a figure and records a paper. It never sends a sworn paper anywhere, and what a sworn paper claims is the person's and their attorney's to decide.

## Where it stands

Piece 1 is built as v2.9736 (`docs/recent-features/v2.9736.md`), `dev-mcp` 0.145.0. Piece 2a is built as v2.9737 (`docs/recent-features/v2.9737.md`), client only, owing nothing on prod. Pieces 2b and 3 are not started.

## Left to do

- Piece 1: the deploy, `npm run check:edge-drift`, and one live dry run against an id that matches nothing.
- Piece 2a: the look, by the fragment's road.
- Piece 2b: the dry run's line and the seat's pair. Read first how the Bill Customer strip and the Dashboard's follow-up nudge draw a row recorded by hand.
- Piece 3.

## How to verify

1. Piece 1: `src/lib/devMcp/devMcpClaimByHand.test.ts` holds the kernel and pins the verb to the claim box's row.
2. Piece 1 live: `plan_claim_by_hand` with an id that matches nothing answers *No job … is visible to you* and writes nothing.
3. Piece 2a: `src/lib/jobs/lienWaiversOnRecord.test.ts` holds the kernel, and a render smoke in `LienDesk.render.test.tsx` draws the line.
4. Piece 1 on a ZZ Test job with a sent bill: the plan answers the worked-out amount and the new claim, the apply lands, the claim box on Monthly notices shows the figure and the reason, and a clear puts the job's figure back.
