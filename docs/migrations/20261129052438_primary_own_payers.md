# 20261129052438_primary_own_payers.sql (2026-11-29, v2.8859)

A primary reads who pays when for the payers of their own jobs alone. Punch list #400, the rule over payers. The owner's answer of 2026-11-25, in their own words: *"Own jobs payers only"*. That answer covers the build. The push waits on its own yes.

**Applied** to prod on 2026-11-29 at 10:17 UTC with `bash scripts/db-push.sh`, after #10247 merged, as the database lane's record of that day has it; `npm run check:migration-drift` read 1,531 versions applied against 1,531 files on `origin/main` at 15:41 UTC that day, this version among them (read in the docs pass after #10223).

## Why

The train of 2026-11-19 held a primary to their own jobs at about fifty doors. PR 5 ([`20261119104000`](./20261119104000_primary_money_desks.md)) closed the money desks and left four reads open, because the Bill tab of a primary's own job draws from them:

- `get_billed_customer_pay_speeds()`, the days each payer takes to pay.
- `list_job_promised_pay_dates()`, the day a payer promised, by job.
- `can_read_payment_promises()`, the gate five other readers ask.
- `list_ar_returned_check_payers(integer)`, the checks that came back.

Each answered a primary for every payer in the company. A primary on no job read all of it.

## The rule

- **A primary's own jobs** are the ones `is_job_people(job)` says yes to: the job's account manager, its bid's estimator or account manager, or the author of the accepted estimate. It is what the per-job money reads already ask (PR 2 of the train).
- **Their own payers** are the customer and the GC of those jobs.
- **A primary reads who pays when for those payers**: on their own jobs, and on any other job the same payer pays for. A pay speed is a payer's, not a job's, so it is drawn from all that payer's bills.

Four helpers hold it, each a definer that answers for the caller alone and nothing for anyone who is not a primary:

| Helper | Answers |
|---|---|
| `primary_own_payer_ids()` | the payers, as a set |
| `primary_payer_job_ids()` | their own jobs and every job one of those payers is on, as a set |
| `primary_reads_payer(uuid)` | one payer, for a row policy |
| `primary_reads_invoice_payer(uuid)` | one bill, for a row policy |

## What it changes

| Door | Before, for a primary | After, for a primary |
|---|---|---|
| `can_read_payment_promises()` | `true` | `false`. It is the whole-company gate |
| `list_job_payment_promises()` | every live promise | the promises on the jobs of their own payers, or filed under one |
| `list_payment_promise_records()` | every record | the same rows |
| `get_billed_customer_pay_speeds()` | every payer | `customers`, `customerTypes` and `receipts` hold their own payers. `company`, `segments` and `quality` are whole |
| `list_job_promised_pay_dates()` | every job | the jobs of their own payers |
| `list_ar_returned_check_payers(integer)` | every returned check | the ones on the jobs of their own payers |
| `payer_pay_calendars`, read | every row | their own payers' |
| `invoice_payer_acceptances`, `invoice_due_days`, read | every row | the bills on the jobs of their own payers |

The company's median, the two segments and the data quality counts name no payer. A bill whose payer has no history is dated from them, so they stay.

## What stays

- **Dev, master, assistant, controller and the service role** read as before at every door. The controller is named wherever the assistant is: `is_assistant()` covers both, and the lists that name roles by hand name both.
- **`list_job_payment_promises_for(job)` and `list_paid_claims`.** Neither is touched. Each already asks the gate or `is_job_people(job)`, so with the role out of the gate a primary reads them on their own jobs alone. That is narrower than the rule: a job that is not theirs, of a payer who is, is read through the lists above and not through these two. Nothing a primary's screen draws needs more.
- **Every write.** `can_write_payment_promises()` and the functions behind it are not touched.
- **Every name, argument and returned shape.** So the client is safe on either side of the push.

## The guard at the head of the file

Each of the six functions is replaced whole. The plan on the card says to replace a function from its live definition and never from an old file. No copy of the schema could be stood up where this was written (Docker Desktop served another account of the Mac), so each body was cut by a script from the newest migration that defines it and changed by named replacements.

So the file asks the database first. Step 0 reads `md5(prosrc)` of each of the six and stops the push, with nothing changed, unless each is the body the file was written from or the body the file writes.

| Function | From | md5 before | md5 after |
|---|---|---|---|
| `can_read_payment_promises()` | `20261009235900` | `cfc43056325386d05584e7b50f10ed85` | `0389aea8d4786c41bd69275d0aa3c9f1` |
| `list_job_payment_promises()` | `20261019080000` | `70c2a83ea27bdb3f544cdf9b2d289e74` | `cd5013cf244956d417d0b658a04d76fa` |
| `list_payment_promise_records()` | `20261019080000` | `7285d81db53f2742bf3f6b08f19b9bff` | `5c85a2dbea02d60d935c5bea586b3173` |
| `get_billed_customer_pay_speeds()` | `20261026121000` | `1c1010aba28619988576cb023aaec1c6` | `55f5cc700c00065c5594abc404065168` |
| `list_job_promised_pay_dates()` | `20261026121000` | `62c4c933b2ed25819d097a56b133c516` | `d29c0719fed8cb68c339d01052479bc7` |
| `list_ar_returned_check_payers(integer)` | `20261002001000` | `0ddc579c0600346b8e7b179bb1e9ae63` | `c205aa052b9aff9e560b82ce2e51efe3` |

A refusal from the guard reads `primary_own_payers: <function> is not the body this file was written from`. It means that function changed on prod since its file, by a hand or by a migration this branch does not hold. Do not push past it: read the live body, and restate this file from it.

## What the push leaves on prod

Four new functions, six replaced, three policies re-created, seven comments. No table, column, row, trigger or privilege on a table. `CREATE OR REPLACE` keeps each function's owner and grants. `DROP POLICY` and `CREATE POLICY` take their table's exclusive lock for an instant; the three tables are small and `SET lock_timeout = '3s'` opens the file. `supabase db push` runs the file in one transaction, so no reader meets a table between the drop and the create. No table is created, so the four closing calls do not apply. Safe to run twice: the guard knows the bodies the first run wrote.

## Order

Any order of the merge and the push is safe. The PR changes no client file. Until the push, prod is as it was.

**Owed after the push:** a `chore(types)` PR, since the four new functions appear in the generated types and in `dev-mcp`'s catalog (`bash scripts/db-push.sh` regenerates both). Then one `dev-mcp` deploy, which the drift check asks for once its catalog has moved. No client waits on either.

## Read before the push

**The PR's thread did not read prod.** Read these four first, read-only:

```sql
SELECT p.oid::regprocedure AS fn, md5(p.prosrc) AS body_md5, p.prosecdef, pg_get_userbyid(p.proowner) AS owner
  FROM pg_proc p
 WHERE p.oid IN ('public.can_read_payment_promises()'::regprocedure, 'public.list_job_payment_promises()'::regprocedure,
                 'public.list_payment_promise_records()'::regprocedure, 'public.get_billed_customer_pay_speeds()'::regprocedure,
                 'public.list_job_promised_pay_dates()'::regprocedure, 'public.list_ar_returned_check_payers(integer)'::regprocedure)
 ORDER BY 1;
SELECT tablename, policyname, permissive, cmd, roles, qual
  FROM pg_policies
 WHERE schemaname = 'public' AND tablename IN ('payer_pay_calendars', 'invoice_payer_acceptances', 'invoice_due_days')
 ORDER BY tablename, policyname;
SELECT p.oid::regprocedure AS helper, p.prosecdef, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS signed_in_may_call
  FROM pg_proc p
 WHERE p.oid IN ('public.is_primary()'::regprocedure, 'public.is_job_people(uuid)'::regprocedure);
SELECT proname, pg_get_function_identity_arguments(oid) AS args
  FROM pg_proc
 WHERE pronamespace = 'public'::regnamespace
   AND proname IN ('primary_own_payer_ids', 'primary_payer_job_ids', 'primary_reads_payer', 'primary_reads_invoice_payer');
```

What prod is expected to read:

1. **The six bodies.** Each `body_md5` is the *md5 before* of the table above. All six are definers owned by `postgres`. **One that differs is the guard's refusal, read early: do not arm the PR.**
2. **The policies.** One permissive `SELECT` policy on each table, `…_select_billed_money`, to `authenticated`, on `can_read_payment_promises()`. The restrictive fences each table carries are not touched. A second permissive read policy on any of the three is a surprise: say so before the push.
3. **The two helpers the rule stands on.** Both definers, both callable by the signed-in role.
4. **No row.** A function of one of those four names on prod is not this file's: stop.

## Verify after the push

Read-only. The first read again: each `body_md5` is now the *md5 after*. The second: each policy's `qual` names `can_read_payment_promises()` and a `primary_reads_…` helper. The fourth: four rows. Then `npm run check:migration-drift`.

A look, by a person, with no press: `View as` a primary who has a job, on that job's Bill tab. The expected-pay date, the pay calendar line and the returned-checks warning draw as before. `View as` the sample primary, who is on no job: nothing they see changes, since no screen of theirs asks these doors without a job.

## Roll back

A new migration that restates the six functions from the files in the table above and the three policies on the gate alone. The four helpers can stay: nothing else calls them. The bed's last block puts the role back in the gate inside a savepoint and shows what that opens.

## Test

`npm run test:pg:primary-own-payers`, new: `supabase/tests/primary_own_payers/20_scenario.sql`, listed in `scripts/sql-beds.txt`. The whole schema, one transaction that rolls back, the migration applied a second time first. Three made-up payers, four jobs, and six made-up people: a primary who account-manages one job, a primary on nothing, an assistant, a controller, a master and a helper.

- The six bodies hash to the *md5 after* of the table above, the four helpers are definers that `anon` cannot call, and the three policies ask the gate and the rule.
- **The primary with a job** is not named by the gate. Their rule answers two payers and three jobs. They read those payers' pay speeds and the company's median, and the dates, promises, records, returned check, calendar, accepted day and due day on those jobs. Nothing of the third payer or the fourth job.
- **The primary on nothing** reads the company's median and no payer, no job and no row.
- **The assistant, the controller and the master** read every payer and every job, as before. The rule answers them nothing: it is a primary's.
- **The helper** reads nothing, as before.
- **A job that changes hands** takes the rule with it: the first primary reads no job, the second reads the first's old payers.
- **The mutant.** With the role back in the gate inside a savepoint, the primary on nothing reads every job's promises and all three tables whole. That is what this file closes.

Three older beds change with it, each where it said a primary on nothing reads through the gate: `primary_money_desks` (the gate now answers a primary `false`, and the reads still answer), `job_people` (a primary on nothing no longer reads another job's promises) and `pay_calendar` (a primary on no job of the payer reads no calendar, accepted day or due day).

**No bed was run locally.** Docker Desktop serves one account of this Mac at a time and was another account's on 2026-11-29. The PR's SQL beds job runs them, and it is also the first run of the guard against a schema built from every migration. Read that leg green before the push.
