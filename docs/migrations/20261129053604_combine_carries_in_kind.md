# 20261129053604_combine_carries_in_kind.sql (2026-11-29, v2.8869)

A combine of two jobs carries what was paid in kind. Punch list #301, the loose end under *Left*: *a combine of two jobs carries no line across*. The card names it as one migration and no call. The push waits on its own yes.

**Applied** to prod on 2026-11-29 at 10:12 UTC with `bash scripts/db-push.sh`, after #10256 merged, as the database lane's record of that day has it; `npm run check:migration-drift` read 1,531 versions applied against 1,531 files on `origin/main` at 15:41 UTC that day, this version among them (read in the docs pass after #10223).

## Why

The combine, `migrate_job_ledger_costs_and_delete(p_from, p_to, p_allow_billed)`, moves a job's costs, labor and records onto the job that is kept and deletes the other. It never named the in-kind tables ([`20261110071633`](./20261110071633_in_kind_arrangements.md)). Two things went with the deleted job:

- **A line given in kind that counts on the source job as material.** `in_kind_lines.cost_job_id` is `ON DELETE SET NULL`, so the line fell back to overhead with no word. The kept job's cost never showed it.
- **The source job's place on a deal.** `jobs_ledger.in_kind_arrangement_id` went with its row. The kept job's open bill then read as an ordinary bill, late like any other.

## What it changes

One function restated. No table, column, index or policy. The combine is its newest body ([`20261118233000`](./20261118233000_combine_carries_job_held_trip.md)) with three variables, one block ahead of the source job's delete, and one key on its answer.

1. **The lines.** Every line whose `cost_job_id` is the source job takes the kept job, a line taken back among them, since the row is the record of where it stood. A line on overhead and a line on another job are not touched.
2. **The deal.** The kept job takes the source job's deal when all of these hold, which is the rule `in_kind_arrangement_set_jobs` keeps: the kept job is on no deal, the deal is open, and the kept job is the deal's customer's, as its customer or as its GC.
3. **The answer** gains `in_kind`: `lines_moved`, a count, and `arrangement`, one word.

| `arrangement` | What happened |
|---|---|
| `carried` | the kept job took the source job's deal |
| `same` | both were on that deal already |
| `left` | the kept job has a deal of its own, or is another customer's: the source's place on the deal went with the job |
| `none` | the source job was on no deal |

## What stays

- **Every hold of the combine**, in its own words: the billing guard, a work order on both jobs, an open agreement on both, pay applications on both.
- **A source job with a bill or a payment.** The combine still refuses it unless it is asked to let them go (`p_allow_billed`, the Delete job window's reassign). Then they go with the job as before, an In kind payment among them, and its row in `in_kind_line_payments` with it. The line stays in the deal's ledger and reads as partly on no bill, which is what taking a payment off a bill by hand already does. Moving a payment between jobs is not what a combine does, for any kind of payment.
- **Who may combine**, the function's owner and its grants. `CREATE OR REPLACE` keeps them.
- **The client.** It reads no key this adds, so it is safe on either side of the push. No types change: the function's name, arguments and returned type are as they were. No function deploy.

## The guard at the head of the file

The combine is about 700 lines and is replaced whole. No copy of the schema could be stood up where this was written (Docker Desktop served another account of the Mac), so the body was cut by a script from the newest migration that defines it and changed by three named replacements, each asserted to match once.

So the file asks the database first. Step 0 reads `md5(prosrc)` of the combine and stops the push, with nothing changed, unless it is the body the file was written from or the body the file writes.

| | md5 of `prosrc` |
|---|---|
| before, from `20261118233000` | `a8c50693f88030f21d6e76a17b6a83c0` |
| after | `a42e4faee016b38483251eb8c63059a0` |

A refusal reads `combine_carries_in_kind: migrate_job_ledger_costs_and_delete is not the body this file was written from`. It means the combine changed on prod since its file. Do not push past it: restate this file from the live body.

**Any migration that restates the combine after this branch was cut (2026-11-29, `origin/main` at `f9a0dbcaa7`) must be merged into this one first**, or this file would undo it. The guard refuses that push too, since the body would not be the one this was written from.

## What the push leaves on prod

One function replaced. No row moves at the push: the block runs when someone next combines two jobs. `CREATE OR REPLACE FUNCTION` takes no table lock. `SET lock_timeout = '3s'` opens the file all the same. No table is created, so the four closing calls do not apply. Safe to run twice.

## Order

Any order of the merge and the push. Until the push, a combine does what it did.

## Read before the push

**The PR's thread did not read prod.** Read these three first, read-only:

```sql
SELECT p.oid::regprocedure AS fn, md5(p.prosrc) AS body_md5, p.prosecdef, pg_get_userbyid(p.proowner) AS owner
  FROM pg_proc p
 WHERE p.proname = 'migrate_job_ledger_costs_and_delete' AND p.pronamespace = 'public'::regnamespace;
SELECT conrelid::regclass AS tbl, conname, confdeltype
  FROM pg_constraint
 WHERE contype = 'f' AND confrelid = 'public.jobs_ledger'::regclass AND conrelid = 'public.in_kind_lines'::regclass;
SELECT tgrelid::regclass AS tbl, tgname, tgenabled
  FROM pg_trigger
 WHERE tgrelid IN ('public.in_kind_lines'::regclass, 'public.in_kind_arrangements'::regclass) AND NOT tgisinternal
 ORDER BY 1, 2;
```

What prod is expected to read:

1. **One row**: `migrate_job_ledger_costs_and_delete(uuid,uuid,boolean)`, `body_md5` the *before* value above, a definer owned by `postgres`. **Two rows, or another md5, is the guard's refusal read early: do not arm the PR.**
2. **One foreign key** from `in_kind_lines` to `jobs_ledger`, on `cost_job_id`, `confdeltype` `n` (set null).
3. **Triggers.** The migrations name two on `in_kind_arrangements`, `in_kind_arrangements_guard` and `in_kind_arrangements_end_releases_jobs`, and none of their own on `in_kind_lines`. Each table also carries the statement block every table carries, `read_only_block_stmt`. Any other trigger on `in_kind_lines` could refuse the block's update: say so before the push.

## Verify after the push

Read-only. The first read again: `body_md5` is the *after* value. Then `npm run check:migration-drift`.

No combine is made for the proof. The next real combine of a job that carries a line or a deal answers with `in_kind` in its result; the kept job's page then shows the deal's chip and the line under its cost.

## Roll back

A new migration that restates the combine from `20261118233000_combine_carries_job_held_trip.sql`. A line already carried stays on the kept job, which is where it belongs.

## Test

`npm run test:pg:combine-in-kind`, new: `supabase/tests/combine_in_kind/20_scenario.sql`, listed in `scripts/sql-beds.txt` beside `combine-rows`. The whole schema, one transaction that rolls back, the migration applied a second time first. A made-up landlord who pays in kind, a second customer, two deals, twelve jobs and six lines. Each combine runs as a dev under RLS, as the press does.

- The body hashes to the *after* value.
- **Carried.** A kept job of the landlord's on no deal takes the deal, and the source's two lines count on it, the one taken back among them. A line on overhead, a line on another job and every other line stay.
- **Left.** A kept job with a deal of its own keeps it. A kept job of another customer takes none, and still takes the line.
- **Same**, and **none**.
- A deal that ends lets its job go, as before.
- **What the block stands in for.** A job deleted by hand, with no combine, leaves its line on overhead: the foreign key's own rule.

`combine-rows` plays the rest of the combine on this same body, since its runner re-applies the newest file that defines the function.

**No bed was run locally.** Docker Desktop serves one account of this Mac at a time and was another account's on 2026-11-29. The PR's SQL beds job runs both, and it is also the first run of the guard against a schema built from every migration. Read that leg green before the push.
