# 20261203044629_lien_release_override_office.sql (2026-12-03, v2.9264)

The database takes a lien release with money still open from the whole office, on one condition: the row carries the record of the prompt with its three boxes. Punch list #477. The owner's words of 2026-12-02: "the office should still be able to override and release a lien", and the warning "should have checkboxes in it forcing the person overriding it to mark" three things. The owner's *Yes, build it* on the drawing is of the same day.

**Applied.** On prod: `npm run check:migration-drift` read 1,554 local files and 1,554 remote versions, fully applied, on 2026-12-04 at 08:31 UTC, and the ledger lists this version.

## Why

Since v2.8742 the trigger `job_lien_filings_early_on_check_guard` refuses three writes from anyone but a leader, a controller or a dev ([`20261127164654`](20261127164654_lien_early_on_check_three_roles.md)). The second of them is a `release_of_record` row that gains `releasedUnpaidReason`: a release with money still open. The owner now gives that one to the office, the assistant included, behind a prompt strong enough for a person who is only clicking. The screen draws the prompt. The table has to ask for the same thing, or a request written by hand skips the boxes.

## What it makes

Nothing new. It replaces the one function, `job_lien_filings_early_on_check_guard`. The trigger already on `job_lien_filings` calls it.

For a signed-in caller who is not a dev, a leader (`master_technician`) or a controller:

1. **A release before its check clears** (`releasedBeforeClearedReason`) is refused as before. *Only a leader, a controller or a dev can release a lien before its check clears.*
2. **A release with money still open** (`releasedUnpaidReason`) passes only when all of this holds, and is refused with `42501` otherwise. *A lien is released with money still open only by the office, with all three boxes ticked, a reason and a note.*
   - the row is new (an insert);
   - the caller is in the office (`is_office_staff()`: a dev, a leader, an assistant, a controller);
   - `fields.releaseOverride` is an object whose `by` is the caller's own id;
   - its `boxes.noReLien`, `boxes.fundsCleared` and `boxes.chainAgrees` are each `true`;
   - its `reason` and its `note` hold words;
   - its `reason` is the same words as `releasedUnpaidReason`.
3. **The record itself.** `fields.releaseOverride` on any new row that does not pass rule 2 is refused. *An override is kept only on a release the office made with all three boxes ticked, a reason and a note.* An update that sets, changes or removes it is refused. *Only a leader, a controller or a dev can change what an override kept.*
4. **`fields.fundsConfirmed`** is refused as before.

A leader, a controller and a dev pass all of it, with or without the record. The screen asks them for it too.

A part of the record that is left out counts as not there. Each test is folded to false when it reads `NULL`, so a record with a box missing, a reason missing or a release reason of `null` is refused and not waved through. The SQL bed found this before the push: the first cut let a record with one box left out pass.

## What stays as it was

- Every other insert and update of the table, for every role the policies pass.
- A release that already carries `releasedUnpaidReason`: only a reason that is new or reworded is held.
- A caller with no sign-in passes: the service role and the edge functions that use it.
- No table, column, row, policy, grant or trigger is made or changed.

## What it does not do

It does not tell an early release from an ordinary one. The database reads no bank row and no bill, so a release row that leaves the reason out is an ordinary release to it. The screen is what knows money is still open. This file makes sure the reason the screen writes then cannot be written without the record.

It does not check that the boxes were ticked honestly. The record says who ticked them.

## What a caller can learn from it

Nothing about any row. It reads the new row, the old row and the caller's own role.

## What the push leaves on prod

One function, replaced with `CREATE OR REPLACE`. The trigger is not touched, so no lock is taken on `job_lien_filings`. `SET lock_timeout = '3s'` opens the file. No table is created, so the four closing calls do not apply. Safe to run twice.

## Order

Either order is safe. The client calls nothing this migration creates.

- **The client first, the push after** (the usual way): until the push, an assistant who goes through the prompt and presses **Save release record** is refused in the old trigger's words. Nothing is written. A leader, a controller and a dev save as before.
- **The push first:** the older client offers an assistant no press, so nothing reaches the new rule.

So: push right after the merge, so the office's press works as soon as the page is live.

## Verify after the push

Read-only: `npm run check:migration-drift` reads this version as applied.

The refusals and the one pass are the SQL bed's to show: `supabase/tests/lien_early_on_check/20_scenario.sql`, run by `npm run test:pg:lien-early-on-check` and by CI's SQL beds. A live try needs a ZZ Test lien, View as an assistant and the live-write slot.
