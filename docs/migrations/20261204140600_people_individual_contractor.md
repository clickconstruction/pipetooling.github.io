# 20261204140600_people_individual_contractor.sql (2026-12-04, v2.9345)

Punch list #457 (`to-dos/secrecy-three-papers.md`), call A. One column, `people.individual_contractor`: whether a sub's People file is one person working for themselves.

Nothing kept that fact. A site's ask skips every login whose role is subcontractor and every People file whose kind is sub, so an individual contractor is never asked for a secrecy paper. Taunya's pick of 2026-12-01: *one tick on a sub's People file, **Individual contractor**, off by default. Ticked, they are asked the base and the read-in like our own people.* This file is the column alone.

## What it changes

- **`people.individual_contractor`**: a new `boolean`, `NOT NULL DEFAULT false`. A constant default, so a catalog change with no rewrite of the table. False on every row: nothing is backfilled, since no row kept the fact.

Safe to run twice (`ADD COLUMN IF NOT EXISTS`). It makes no table, so it ends with no fence call. No policy and no grant changes: the column is read and written under the table's own row security, as `license_asked` is.

## What it does not change

**Who is asked for a paper.** `site_paper_covers_user`, `job_papers_for_person`, `job_papers_roster_now` and `site_secrecy_preview` are not touched. Reading the column there changes who is sent what, so it is its own migration, opened for a look and not armed.

## The order on prod

**This file first, then the page.** No page read or wrote the column at the push. Since v2.9347 the roster reads it with its people (`usePeopleRoster`) and the **Edit person** window's tick writes it on a sub's file (`individualContractor.ts`), and nothing else reads it.

## Read back after the push

The column exists, and no row holds `true`.

## Applied

Pushed after `20261204140200` (card #437), by the session that merged it. The ledger lists this version: the dev seat's `check_migration_ledger` read 1,562 applied on 2026-12-04 at 21:24 UTC, with this one among them, against 1,562 files on `origin/main`.
