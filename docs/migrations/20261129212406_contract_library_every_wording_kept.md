# 20261129212406_contract_library_every_wording_kept.sql (2026-11-29, v2.8968)

The Contract library keeps every wording a paper has had (the contract editor's design, change 4). One function redefined, two triggers replaced, two inserts. No table, no column, no policy. Additive.

**Applied** to prod on 2026-11-30 at 00:52 UTC with `supabase db push`, after #10381 merged, as the database lane's record of that day has it; `npm run check:migration-drift` read 1,537 versions applied against 1,537 files on `origin/main` at 03:10 UTC on 2026-11-30, this version among them (read in the docs pass after #10291).

## What was true before

`contract_text_versions` (`20260928050129`) holds the history of a paper's words, written by two triggers on `contract_template_documents`. Both ran `WHEN (audience = 'customer')`. A staff paper's and a sub's paper's **Edit** and **Save** overwrote `book_body_html` with nothing kept, and a **Delete** left nothing. On prod that was 19 of the library's 20 papers (11 staff, 8 subs, 1 customer).

## What it does, in order

1. **`record_contract_book_version()`** no longer counts a change of audience as a new wording. A row is written on an add, on a change of the words, the format, the name or the version date, and on a delete. The Book's editor sets the audience in a second `UPDATE`, which would otherwise write every paper's words twice now that every audience is recorded.
2. **A first row for every paper that has none**: `change_kind` `baseline`, the words as they stand, stamped at the paper's `updated_at`. A paper that already has a row is left alone.
3. **`contract_book_version_on_write`** and **`contract_book_version_on_delete`** are replaced with no `WHEN`, by `CREATE OR REPLACE TRIGGER`, so there is no moment with no trigger on the table. The write trigger's column list drops `audience`.
4. **Catch up.** For each paper whose newest row is not what the paper says today, one row of what it says now: `baseline` when it has none, `changed` stamped `now()` otherwise. It closes the moment between steps 2 and 3, when the old triggers still skipped a staff paper's save.

A deleted paper's row is `removed` with an empty body, as before: what it said is the row before it, which every paper now has.

## Who reads it, and what a screen shows

RLS on `contract_text_versions` is unchanged: **SELECT** dev · master · assistant-like, no write policy. Settings → Contracts & terms is the one screen that reads the table. It matches rows to its own entries by key (`versionsFor`) and ignores the rest, so it draws nothing new for a staff paper. A paper on a flow that is not a customer's gains its **History** there, since its entry names the paper's id. No screen reads a staff paper's or a sub's paper's rows yet: the paper's own page is the design's change 5.

The Settings tab reads the newest 1,000 rows of the table with their words (`fetchContractHistory`). Twenty first rows and a row per save are far under that.

## Not covered

A paper's Spanish words (`book_body_es`, `name_es`) and its link (`canonical_document_url`) are not in the history table, so a change to either is not recorded. A form's PDF keeps its own revisions on `contract_form_templates`.

## House rules

Opens with `SET lock_timeout = '3s'`. No `CREATE TABLE`, so no fence calls. `CREATE OR REPLACE TRIGGER` takes a short `SHARE ROW EXCLUSIVE` lock on `contract_template_documents`, a table of twenty rows that only the office's library writes; on a busy moment the push fails fast and is retried. Idempotent: a second run writes no row.

## Tried before the push

The SQL bed `contract-library-wording` (`npm run test:pg:contract-library-wording`, in `scripts/sql-beds.txt`) runs on the PR against the whole schema: three papers left as prod held them, the migration applied over them twice, then every audience and every kind of save inside one transaction, and the mutant with the old customer-only trigger. **It was not run on the Mac that wrote it**: no Docker was running there and it has no Postgres server. CI's run is the proof.

## Apply order

Push any time after the merge. No client reads anything new, and no types change.

## Read back after the push

One plain `SELECT`, counts alone: every row of `contract_template_documents` has at least one `contract_text_versions` row with `source_kind = 'contract_book'` and its id as `source_key`. On the day this was written that is 20 papers, 19 of them gaining a `baseline` row.
