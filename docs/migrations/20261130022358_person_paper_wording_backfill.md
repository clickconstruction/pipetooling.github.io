# 20261130022358_person_paper_wording_backfill.sql (2026-11-29, v2.8997)

A copy older than the pointer takes the wording it carries (the contract editor's keeping design, piece B's backfill). One `UPDATE` of one column. No table, no column, no function, no trigger, no policy.

## What was true before

`20261130003628` gave each copy of a library paper `applied_text_version_id`, set by a trigger whenever the copy's words, their format or its paper are written. Copies older than that push hold none, so the paper's own page matches each to a version by its words every time it is opened.

## What it does

For each row of `person_contract_documents` that holds no pointer, names its library paper and has words of its own, it sets the pointer to the wording of that paper whose words and format equal the copy's (blanks, tabs and line breaks around them taken off).

A paper's words can come back to an earlier wording, so two of its wordings may read alike. The copy takes the one that stood when it went: the newest of them saved on or before the day it was sent, or the day it was made for a copy never sent. A copy older than all of them takes the oldest. That is the page's own rule, `versionOfWords` in `src/lib/contracts/paperHistory.ts`.

## What it leaves alone

- A copy that names no library paper. Unassigning a packet clears that, and about 25 of the 39 copies out on prod named none on 2026-11-30. The page still finds those by the paper's name and matches them by their words.
- A copy with no words: a form, or a link alone.
- A copy whose words are no kept wording of its paper.
- Every copy that already holds a pointer.
- Every other column of every row.

## What it fires

No row trigger. Every row trigger on `person_contract_documents` is `UPDATE OF` named columns, none of them `applied_text_version_id`, the wording trigger among them, and the table has no `updated_at` trigger. The statement-level training block runs and lets a migration through.

## What to expect on prod

Read through the dev seat on 2026-11-29, counts only: 39 copies were out, about 14 of them naming their paper. The update can fill at most the copies that name a paper, sent or not, and of those only the ones whose words are a kept wording. Most papers' histories begin at `20261129212406`'s first rows, which hold what each paper said that day, so a copy whose words are older than its paper's last edit before then finds no wording and stays null.

## Proof

`scripts/pgtest-person-paper-wording-backfill.sh` (`npm run test:pg:person-paper-wording-backfill`), in `scripts/sql-beds.txt`. Its fixtures leave a paper whose words came back to an earlier wording and nine copies written with the wording trigger off. The migration is applied over them twice. The scenario reads back each copy, and a mutant fill that takes the newest wording names the wrong one for an old copy.

## Read-back after the push

Counts only: how many rows of `person_contract_documents` hold a pointer, before and after. No row may hold a pointer to a wording of another paper: `source_key` of the wording equals the copy's `applied_contract_template_document_id`.

## House rules

Opens with `SET lock_timeout = '3s'`. No `CREATE TABLE`, so no fence calls. The update locks only the rows it writes. Idempotent: a second run finds no copy to fill.

**Applied** to prod: the ledger held this version, under this file's name, on 2026-11-30 at 06:20 UTC, 1,539 versions applied against 1,539 files on `origin/main`, read through the dev seat's `check_migration_ledger` in the docs pass after #10416 (`npm run check:migration-drift` was not run: the worktree is not linked).
