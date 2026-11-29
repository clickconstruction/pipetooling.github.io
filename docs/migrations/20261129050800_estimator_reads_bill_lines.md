# 20261129050800_estimator_reads_bill_lines.sql (2026-11-29, v2.8850)

An estimator reads What we buy. Punch list #298, call 7, answered 2026-11-25: *Estimators too*. That answer covers the build. The push waits on its own yes.

**Applied** to prod on 2026-11-29 at 11:03 UTC with `bash scripts/db-push.sh`, right after #10230 merged, as the database lane's record of that day has it; `npm run check:migration-drift` read 1,531 versions applied against 1,531 files on `origin/main` at 15:41 UTC that day, this version among them (read in the docs pass after #10223).

## Why

Materials → **What we buy**, **Price over time** and **What to stock** read one view, `supply_purchase_lines`. The view is an invoker over two tables, `supply_papers` and `supply_paper_lines` ([`20261109170000`](./20261109170000_supply_paper_lines.md)). Both were read by the office alone, `is_office_staff()`: a dev, a master, an assistant, a controller. A second pair of policies lets the parts book roles read a quote or a bid ([`20261111040000`](./20261111040000_price_rows.md)).

So an estimator read no bill's line, and the tab was the office's. The card's default for call 7 was the office and an estimator. It was built office only, since widening the read opens accounts payable's lines to estimators, and that was the owner's to say.

## What it changes

Two read policies, one a table. Nothing else.

| Policy | Table | Who | Which rows |
|---|---|---|---|
| `supply_papers_estimator_purchase_read` | `supply_papers` | an estimator who is not a digital twin | a paper whose `kind` is `invoice` or `credit` |
| `supply_paper_lines_estimator_purchase_read` | `supply_paper_lines` | the same | the lines of those papers |

The view is not touched. It keeps its own rule for what counts as a purchase: a bill or a credit that still has its bill's row and whose lines add up or a person accepted. An estimator reads the same rows of it as the office.

## What stays closed to an estimator

- **A ship ticket, an acknowledgement, a statement and any other kind of paper.** A quote and a bid were theirs already, under the parts book's policy.
- **The bills' own rows**, `supply_house_invoices`: what is owed, what is paid, the due day, the PO text, the link to the PDF.
- **Which job a bill is on**, `supply_house_invoice_job_allocations`, and the PO Generator's ledger.
- **The sweep's holds and reads**, `supply_bill_holds` and `supply_bill_reads`.
- **Every write.** No write policy is made. The service role writes both tables, and `supply_paper_save` keeps its own office gate.

So the estimator's page filters by a house and by months, and not by a job. The client leaves the job's filter off the page, and the Jobs column off What to stock, when it reads no bill's jobs. What to stock tells a trip to the counter from a bill's size alone for an estimator, since the PO code on a bill is the bill's own row. **Whether an estimator should also read which job a bill was for is a call nobody has made.** It would be one more read policy, on the bills' job shares.

## Who the new policies do not name

- **A digital twin.** It carries the estimator's role and reads no bill, as with the outside papers ([`20261120080000`](./20261120080000_estimator_reads_outside_papers.md)). Whether a twin should read what the company paid is a call of its own.
- **An archived account**, closed by `archived_fence`, the restrictive policy already on both tables.
- **A primary, a superintendent, a subcontractor, a helper.** As before.

The office is not named either: `is_office_staff()` already covers the assistant and the controller in the two office policies, and they are not touched.

## What the push leaves on prod

Two policies and their two comments. No table, column, row, function, trigger or privilege is made or changed. `CREATE POLICY` takes its table's `ACCESS EXCLUSIVE` lock for an instant and reads no row; `SET lock_timeout = '3s'` opens the file, so a push that cannot get the lock fails fast and is tried again. No table is created, so the four closing calls do not apply. Safe to run twice: each policy is dropped if there and made again.

## Order

**The client and the push go together: push right after the merge.** The PR shows the tab to an estimator. Nothing it calls is new, so `check:calls-ahead` does not label it and no deploy is held. But between the merge and the push an estimator who opens the tab reads no line, and the page says there are no bill lines yet, which is not true. Nothing breaks, and nobody else sees a change.

No types PR and no function deploy follow the push: a policy is in neither.

## Read before the push

**The PR's thread did not read prod.** This file was written from the migrations. A hand change on prod would not show there. So read these three first, read-only:

```sql
SELECT tablename, policyname, permissive, cmd, roles, qual
  FROM pg_policies
 WHERE schemaname = 'public' AND tablename IN ('supply_papers', 'supply_paper_lines')
 ORDER BY tablename, policyname;
SELECT table_name, grantee, string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privileges
  FROM information_schema.role_table_grants
 WHERE table_schema = 'public' AND table_name IN ('supply_papers', 'supply_paper_lines')
 GROUP BY table_name, grantee ORDER BY table_name, grantee;
SELECT p.oid::regprocedure AS helper, p.prosecdef, pg_get_userbyid(p.proowner) AS owner,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS signed_in_may_call
  FROM pg_proc p
 WHERE p.oid IN ('public.is_estimator()'::regprocedure, 'public.is_digital_twin()'::regprocedure);
```

What the migrations say prod reads:

- **Policies, on each table.** Two permissive `SELECT` policies: `…_office_read` on `( SELECT is_office_staff() )` and `…_price_sheet_read` on the quote and bid kinds for `may_edit_parts_book()`. Seven restrictive ones: `archived_fence`, `digital_twin_write_fence_delete`, `_insert` and `_update`, `read_only_users_cannot_delete`, `_insert` and `_update`. **No permissive policy for INSERT, UPDATE or DELETE.** One on prod is a surprise: stop and say so before the push.
- **Privileges.** `authenticated` holds SELECT. If it also holds INSERT, UPDATE or DELETE, from the project's default privileges, no row can be written all the same, since no policy allows it; say so, and do not stop for it. `service_role` holds all. No row for `anon`.
- **Helpers.** Both are definers owned by `postgres`, and the signed-in role may call both. **If either answers `false` for `signed_in_may_call`, stop: every read of the two tables by a signed-in person would fail on the new policy.**

## Verify after the push

Read-only. The first read again: each table now lists a third permissive `SELECT` policy, `…_estimator_purchase_read`, to `authenticated`, and nothing else is changed. Then `npm run check:migration-drift`.

A look, by a person: an estimator opens Materials and finds **What we buy** in the Purchase group. The page draws parts and spend. Its three figures (spent on parts, charges, distinct parts) equal the office's for the same months. There is no Job filter. **No press is made for the proof.**

## Roll back

A new migration that drops the two policies. The bed's last block does exactly this inside a savepoint. The client then shows an estimator a tab with no lines, so the tab's row in `src/lib/materials/materialsTabs.ts` goes back with it.

## Test

`npm run test:pg:estimator-reads-bill-lines`, new: `supabase/tests/estimator_reads_bill_lines/20_scenario.sql`, listed in `scripts/sql-beds.txt`. The whole schema, one transaction that rolls back, the migration applied a second time first. A made-up house with three bills, five papers (a bill that adds up, an accepted credit, a bill whose sums are off, a ship ticket, a quote), one hold, and seven made-up people.

- The read policies on both tables read as the file leaves them, both keep the archived seal, and no permissive policy writes.
- An assistant and a controller read every paper and the two purchases, the credit signed negative.
- An estimator reads the two bills, the credit and the quote, and no ship ticket. They read the same two purchases as the office. They read no bill's own row and no hold. An insert is refused, and after a tried update and delete every paper and line stands as written.
- A digital twin and a primary read the quote as before and no bill. An estimator who left and a helper read nothing.
- **The mutant.** With the two policies dropped inside a savepoint, the estimator is back to the quote alone and reads no purchase. That is what this file opens.

**The bed was not run locally.** Docker Desktop serves one account of this Mac at a time and was another account's on 2026-11-29. The PR's SQL beds job runs it; read that leg green before the push.
