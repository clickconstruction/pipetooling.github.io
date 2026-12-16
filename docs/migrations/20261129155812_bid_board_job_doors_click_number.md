# 20261129155812_bid_board_job_doors_click_number.sql (2026-11-29, v2.8908)

The job a bid became also answers its Click number. Punch list #306, findings 501 and 502 of run 11's first walk. No table, no client change in this PR.

**Applied** to prod on 2026-11-29 with `supabase db push`, in the ledger by the database lane's read of 20:32 UTC that day; `npm run check:migration-drift` read 1,537 versions applied against 1,537 files on `origin/main` at 03:10 UTC on 2026-11-30, this version among them (read in the docs pass after #10291).

## Why

[`20261129052954`](./20261129052954_bid_board_job_doors.md) gave the Bid Board one narrow door to the job a bid became. It answers the job's id, its HCP number, its Drive folder link and its photo count.

A job made in the app has a Click number and no HCP number. For such a job the door answered an empty number. So the J camera read *Job photos: none yet on the job* and the J folder *Job folder: the job*, while the row's own chip read the job's number. On a bid with two jobs, nothing said which job the pair opens.

The pair is drawn for an estimator and a primary, who read no `jobs_ledger` row. The won block's read, `list_bid_jobs_opened`, answers a Click number to the office and an estimator and never to a primary. So only this door can name the job for everyone the pair is drawn for.

## What it changes

| Piece | Change |
|---|---|
| `bid_job_doors` | `click_number` added as its last column. `CREATE OR REPLACE`, with its options (`security_invoker = false`, `security_barrier = true`) written again. |
| `bid_board_job_doors(p_bid_ids uuid[])` | Its answer gains `click_number` as the last column. `CREATE OR REPLACE` refuses a new answer shape, so the function is dropped and made again in the file's one transaction, with its comment and its grants. |

Both columns are the job's own, as `jobs_ledger` holds them: text, and empty when the job has none of that kind.

## What stays

- **The gate.** `caller_reads_bid` is not touched. The view still keeps only bids the caller reads, behind `security_barrier`.
- **One row a bid**, the newest job.
- **The grants:** the view `SELECT` to `authenticated` and `service_role`, the function `EXECUTE` to the same two, `PUBLIC` and `anon` revoked on both.
- **Every policy on `jobs_ledger`.** Still no money, no customer and no name leaves.

## Order

The client on main reads `hcp_number` alone and ignores a column it does not know. So the push goes first. Then one `chore(types)` PR. Then the client PR that names the job by the number the chip reads, HCP first and else Click, which reads a column only this push makes.

## Locks

None on a table. One view replaced and one function dropped and made. A call of `bid_board_job_doors` that lands inside the transaction waits for it and is then answered by the new function.

## Read before the push

1. The function has one definition and nothing depends on it, so the drop is not refused:

```sql
SELECT p.oid::regprocedure::text AS fn, pg_get_function_result(p.oid) AS answers, p.prosecdef AS definer,
       (SELECT count(*) FROM pg_depend d WHERE d.refobjid = p.oid AND d.deptype = 'n') AS dependents
FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'bid_board_job_doors';
```

Expected: one row, `bid_board_job_doors(uuid[])`, answering five columns with no `click_number`, not a definer, no dependent.

2. The view's columns and options:

```sql
SELECT (SELECT string_agg(a.attname, ', ' ORDER BY a.attnum) FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped) AS columns,
       c.reloptions
FROM pg_class c WHERE c.oid = 'public.bid_job_doors'::regclass;
```

Expected: `bid_id, job_id, hcp_number, drive_link, photo_count`, and options `security_invoker=false, security_barrier=true`.

3. The grants on both, read from the catalog (the management API's read-only reader is shown nothing by `information_schema`'s grant views):

```sql
SELECT 'view' AS what, c.relacl::text AS acl, pg_get_userbyid(c.relowner) AS owner FROM pg_class c WHERE c.oid = 'public.bid_job_doors'::regclass
UNION ALL
SELECT 'function', p.proacl::text, pg_get_userbyid(p.proowner) FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'bid_board_job_doors';
```

Expected: the view owned by `postgres`, `authenticated=r`, every privilege for `postgres` and `service_role`, and no `anon`; the function owned by `postgres`, `X` for `postgres`, `authenticated` and `service_role`, and no `anon` and no empty grantee (`PUBLIC`).

**Read on prod 2026-11-29 16:01 UTC, before the push:** all three as expected. One definition answering five columns, not a definer, no dependent. The view's five columns and both options. The grants as written above.

## Read after the push

The same three. Expected: the function answers six columns, the last `click_number text`, still not a definer; the view's columns end in `click_number`, with the same two options; the grants are the same as before. Then the dev seat reads `bid_board_job_doors` for a ZZ Test bid with a job: its row carries `click_number`.

## Proved, and not

`supabase/tests/bid_board_job_doors/20_scenario.sql`, run by `npm run test:pg:bid-board-job-doors` and by CI's SQL beds on the PR. Beside what it held before, with made-up bids and jobs:

- a job with both numbers answers both, and a job with an HCP number alone answers an empty Click number;
- a job made in the app, with no HCP number, is named by its Click number, through the function and through the view read straight;
- a twin reads its own bid's job by its Click number.

The bed now applies this file a second time, which must change nothing. The first file cannot run again after this one: a view gives up no column and a function keeps its answer's shape.

**The bed was not run on the Mac that wrote it**: it has no Docker. CI's bed leg on the PR is its first run.

## After the push

1. `npm run gen-types:linked`, shipped as one `chore(types)` PR with the edge kernel copy and the dev seat's catalog.
2. One `dev-mcp` deploy after that PR, when the drift check names it.
3. The client PR (`ready-cards`): `indexJobDoors` numbers the job as the won block does.
