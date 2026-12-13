---
name: "The Lien desk knows a release on record, and the dev seat can set a claim by hand"
number: 513
group: ready
status: written 2026-12-13 on the owner's word · piece 1 built 2026-12-13 as v2.9736, the dev seat alone, owing one `dev-mcp` deploy · pieces 2 and 3 not started
summary: >
  A claim was worked out from a job's open bills while a signed release sat in a mailbox. A
  person remembered the release, and the app did not. The dev seat could dry-run the affidavit
  but could not set the claim by hand, record the release, or say what the claim is made of.
  Three pieces close that: the seat sets a claim by hand, the desk knows a release on record,
  and the dry run says what the claim is made of.
next: Piece 1's `dev-mcp` deploy after its PR merges, then one live dry run against an id that matches nothing. Piece 2 waits on the managing session's word. No call is open.
size: M
blocker: none
mockup: required for piece 2's line on the Affidavits pane — one warning line under Ask the attorney before this is filed, drawn before it is built
opinion: build — the claim box and its table exist, so piece 1 is a door onto them and nothing new
---

# The Lien desk knows a release on record, and the dev seat can set a claim by hand

Written 2026-12-13, hand-off run 37. That day the owner and the dev seat worked a lien question on a job. The affidavit dry run worked out a claim from the open bills. A signed release for part of that money sat in a mailbox, and nothing on the Lien desk said so. The owner's word: *Please help me write the card and then implement it today, right now.*

## What is there today

- **A claim set by hand exists on the desk.** The claim box on Monthly notices (`src/components/jobs/LienClaimBox.tsx`) saves one row a job on `job_lien_claim_corrections` through `src/lib/jobs/lienClaimCorrectionIo.ts`: an amount off what the sent bills owe, a required reason, who and when. The Affidavits pane and the dev seat's `plan_affidavit_draft` already read it (`correctedClaim` in `src/lib/jobs/lienClaimCorrection.ts`).
- **The dev seat could not write that row.** It could only read the claim back.
- **A release has no home.** The desk records the notices it sent and the affidavit it filed (`job_lien_filings`). A release a party signed and sent back is a file in a mailbox or a Drive folder, and no pane reads it.
- **The dry run says a figure and not its parts.** `plan_affidavit_draft` answers the claim as one number.

## The plan

Three pieces, in build order, one small PR each.

1. **The dev seat sets or clears a job's claim by hand, with a reason.** `plan_claim_by_hand` → `apply_claim_by_hand`, beside `plan_affidavit_draft`. The dry run shows the worked-out amount, the new amount, the reason and what the paper would say, and writes nothing. The apply writes the claim box's own row as the signed-in dev. It is refused in words once the paper is sent for approval, approved, held, filed or missed. No migration.
2. **A release on record.** The dev seat records one on a job, a plan → apply pair, with the file taken from a mail hit or a Drive file. The Affidavits pane and the affidavit dry run both warn when the job has one. The line says its date and what it covers, under *Ask the attorney before this is filed*. This piece needs a place to keep the release, so it owes a migration.
3. **The affidavit dry run says what the claim is made of.** Each open bill with its day, what was paid against it, what is open, and any release on record that covers it.

## Stays with people

Send for approval, approve, sign, notarize and record with the county. The seat sets a figure and records a paper. It never sends a sworn paper anywhere, and what a sworn paper claims is the person's and their attorney's to decide.

## Where it stands

Piece 1 is built as v2.9736 (`docs/recent-features/v2.9736.md`), `dev-mcp` 0.145.0. It owes one `dev-mcp` deploy and no push. Pieces 2 and 3 are not started.

## Left to do

- Piece 1: the deploy, `npm run check:edge-drift`, and one live dry run against an id that matches nothing.
- Piece 2, on the managing session's word once piece 1 is live. Its migration, its mockup and its look come with it.
- Piece 3.

## How to verify

1. Piece 1: `src/lib/devMcp/devMcpClaimByHand.test.ts` holds the kernel and pins the verb to the claim box's row.
2. Piece 1 live: `plan_claim_by_hand` with an id that matches nothing answers *No job … is visible to you* and writes nothing.
3. Piece 1 on a ZZ Test job with a sent bill: the plan answers the worked-out amount and the new claim, the apply lands, the claim box on Monthly notices shows the figure and the reason, and a clear puts the job's figure back.
