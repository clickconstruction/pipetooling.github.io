# 20261129210903_coi_sent_back_stops_counting.sql (2026-11-29, v2.8967)

The Document builder, punch list #416, a fault of walk 1j: a certificate marked good and then sent back kept `status` `signed`, so it still counted as the company's insurance. The rule was answered on 2026-11-29: it stops counting, and the one before it counts again.

- **`document_builder_coi_send_back(paper, sheet, missing)`** now sets `status` to `received` and clears `signed_at`. `received` is the state a certificate has before the office marks it good, and it counts for nothing. The door, the checks, the refusals and the grants are as they were.
- **The one before it counts again** with no further change. Every reader of a company's insurance counts signed certificates alone, so the company's newest signed certificate before this one is the newest again.
- **Both roads end in one state.** A certificate sent back at its first look was already `received`. One sent back after it was marked good now reads the same: `received`, with `sheet_sent_back_at` and `sheet_missing`.
- **A newer upload** lands on that row, as it does for a first look (`gc_trade_coi` keeps one waiting certificate a company). Its `sent_at` is then later than `sheet_sent_back_at`, which is how the builder reads a new certificate waiting for a look.
- **Marked good again**, it is `signed` with today's day in `signed_at`, and what was sent back is cleared (`document_builder_coi_mark_good`, not changed).
- **The rows already in the old state take the rule.** One `UPDATE` moves every company certificate that is `signed` with a `sheet_sent_back_at` to `received`. Marking a certificate good clears `sheet_sent_back_at`, so that pair means marked good and then sent back. A notice says how many rows moved. It is raised after the rows have moved, so it is a record and not a stop. **The stop is the same count read just before the push**: the prod desk read 1 row at 21:13 UTC on 2026-11-29, pushes on 1 or 2, and stops on 0 or more. The builder is a dev's alone and was walked on test rows only.
- **What it leaves.** The insurance promise a signed certificate kept stays kept (`gc_trade_promises`). `gc_mark_company_coi_good`, the press on a company's record, still takes a `received` certificate that was sent back and has no newer file. `sheet_asks` and `sheet_checked_at` keep what the certificate was once good against.
- It opens with the lock timeout. It makes no table, so it does not call the four fences. `CREATE OR REPLACE`, and an `UPDATE` that finds nothing on a second run.
- No signature changes, so no types PR follows, and no edge function is redeployed.

Checked before the push: `supabase/tests/coi_checked_against_a_sheet/20_scenario.sql`, in the bed `coi-checked-against-a-sheet`, which re-applies both migrations in version order. New in the bed: a good certificate sent back is received with no filed day; the company's older signed certificate is then its newest; marked good again it is signed today; and the `UPDATE`'s own statement moves a row put in the old state and leaves a good one alone. This Mac has no Docker, so the bed's run is CI's.

Apply: `supabase db push` after the merge.
