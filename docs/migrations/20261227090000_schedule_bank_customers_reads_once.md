# 20261227090000_schedule_bank_customers_reads_once.sql (2026-12-27, v2.9915)

The schedule, the bank lines and customers: who is reading is worked out once per read, not once per row. The third file from the runtime hunt of 2026-12-26, after `20261227011500_job_reads_once` (jobs) and `20261227063000_on_site_reads_once` (boxes and materials).

## What it does

**One new function.** `customers_on_my_schedule()` returns every customer `user_has_schedule_block_for_customer(customer)` answers true for: a customer with a job the caller is on the schedule of, on any day. It is `STABLE SECURITY DEFINER` with `search_path = public`, as that function is, and is granted to `authenticated` and `service_role` and revoked from `PUBLIC` and `anon`, as that function is. With nobody signed in it answers an empty array. The row function stands unchanged.

**Seven `ALTER POLICY` statements**, run from one loop. Each policy's wording is read back from the database and only the calls named here are replaced in it. A policy that does not exist, or has nothing left to replace, is passed over.

| Table | Policy | What changed in its wording |
|---|---|---|
| `job_schedule_blocks` | `job_schedule_blocks_select` | `is_office_staff()` and `is_dev()` are each inside a scalar subquery |
| `mercury_transactions` | `mercury_transactions assistant select` | `is_assistant()`, the same way |
| `mercury_transactions` | `mercury_transactions dev select` | `is_dev()`, the same way |
| `customers` | `Masters see own customers` | `is_office_staff()`, the same way |
| `customers` | `Owners see all customers` | `is_dev()`, the same way |
| `customers` | `Users can see their own customers or customers from masters who` (the name stops at 63 characters) | `is_office_staff()`, the same way |
| `customers` | `Field crew see customers on their schedule` | `user_has_schedule_block_for_customer(id)` became `id = ANY ((SELECT customers_on_my_schedule())::uuid[])` |

Nothing else changes: no write policy, no restrictive policy (`archived_fence`), not `job_schedule_blocks_bid_select`, not `mercury_transactions master select`, which was already a subquery, not the `cost_agent` policies, not a grant on a table, not a column, not the row function.

## Why

A policy's expression is evaluated for every row a statement touches. `is_office_staff()`, `is_dev()` and `is_assistant()` are `SECURITY DEFINER` SQL functions, which the planner cannot inline, so written bare each ran again per row, and each run looks the caller up in `users`. Inside a scalar subquery the planner runs the call once per statement, as an InitPlan. All three are `STABLE` and read only who the caller is, so once per statement gives the answer once per row gave.

`user_has_schedule_block_for_customer(id)` takes the row's id, so it cannot be wrapped as it stands. A function that answers every such customer at once keeps its rights and runs once.

For a caller the office's test turns away, `job_schedule_blocks_select` still looks each block's job up in `jobs_ledger`, and for a job that caller reads it may still call `can_access_project_row(project)` and `assistants_share_master(caller, master)`. Both take a value from the row and are not part of this change. What they cost is measured below.

## The check that v2.9912 lacked

v2.9912 added two sets to the read policy on `jobs_ledger`, and a function that reads `jobs_ledger` once per row as its caller then worked both sets out once per row (fixed in v2.9913). Before this file was written, prod was searched for the same shape on these three tables: a function that runs as its caller, takes an argument, reads `customers`, `mercury_transactions` or `job_schedule_blocks`, and is named in a policy. There is none. Sixteen policies on other tables read `customers` in a subquery written into the policy itself, where the set is worked out once per statement. `can_access_project_row` reads `customers` as its owner, past the policies.

## Checked on prod, read-only (2026-12-27)

**Same rows.** For each of the 93 people in `users`, archived ones included, and for nobody signed in, both wordings were run over every row of each table and compared row by row. The new wording was the migration's own text as Postgres prints it back after applying it to a local copy of the schema, with the set function's body written in place, since prod does not have it yet.

| Table | People checked | Rows passed, summed over people | Rows lost | Rows gained |
|---|---|---|---|---|
| `customers` | 93 and nobody | 18,740 | 0 | 0 |
| `job_schedule_blocks` | 93 and nobody | 92,188 | 0 | 0 |
| `mercury_transactions` | 93 and nobody | 170,379 | 0 | 0 |

That comparison ran as the database owner with each person's sign-in set, so the reads inside the wording, of `jobs_ledger` and `users`, were not held to that person's own policies, in either wording alike. A second pass covered that for the schedule, whose policy reads `jobs_ledger`: signed in as `authenticated` under the real policies, each person's own read of `job_schedule_blocks` was filtered by the new wording, and it refused none of the 36,981 rows the 94 read between them.

**Same wording.** On the local copy, with every migration applied, exactly 7 of 7,597 policies differ after this file, and none after a second run. Each of the seven is byte for byte what it was once `( SELECT is_office_staff() AS is_office_staff)`, `( SELECT is_dev() AS is_dev)` and `( SELECT is_assistant() AS is_assistant)` are read back as the bare calls and the set test as the row call. The copy's starting wording of all nine permissive read policies on the three tables matches prod's.

**Time.** Before the push the new wording could not be timed under the real policies, so two sets of figures were taken then. The reads after the push are under Release order.

Today's reads under the real policies, signed in as `authenticated` as the first person of each role, every row of the table:

| Table | Dev | Office | Helper | Subcontractor | Estimator |
|---|---|---|---|---|---|
| `job_schedule_blocks` (2,700 rows) | 304 ms | 603 ms | 646 ms | 632 ms | 612 ms |
| `mercury_transactions` (15,489 rows) | 214 ms | 417 ms | 408 ms | 409 ms | 409 ms |
| `customers` (528 rows) | 61 ms | 120 ms | 272 ms | 271 ms | 120 ms |

Both wordings as a plain filter on the same read, run as the database owner with that person's sign-in set and the archived fence beside it. Old wording, then new:

| Table | Dev | Office | Helper | Subcontractor | Estimator |
|---|---|---|---|---|---|
| `job_schedule_blocks` | 305 → 1.6 ms | 608 → 1.7 ms | 858 → 237 ms | 856 → 237 ms | 628 → 4.2 ms |
| `customers` | 79 → 1.3 ms | 144 → 1.6 ms | 248 → 2.1 ms | 261 → 1.9 ms | 270 → 2.1 ms |
| `mercury_transactions` | 9.2 ms | 9.0 ms | 0.3 ms | 0.3 ms | 0.3 ms |

What the filter figures are and are not:

- For `customers` the filter passed the rows the real read returns for every role (528, 528, 45, 17, 528), and the old filter is close to the real read. The new figure is the best estimate there is of the read after the push.
- For a dev and the office on `job_schedule_blocks` the same holds: the old filter matches the real read to within 5 ms.
- For a helper, a subcontractor and an estimator on `job_schedule_blocks` the filter is not their read. The owner's lookup of each block's job is not held to their policies on `jobs_ledger`, so the filter passed 2,105, 1,491 and 2,700 blocks where they really read 244, 1,488 and 866. Their figure after the push was not known before it. Today's 612 to 646 ms is the office's 603 ms, which is the bare office test, and 9 to 43 ms of everything else.
- For `mercury_transactions` there is one figure, because as a plain filter a test that names no column is run once by the planner under either wording. As a policy the old wording runs it per row: that is the 214 to 417 ms above, and the bed counts the calls. The figure is what a read costs with the test run once: 9 ms to return every line, 0.3 ms to return none.

**What is left per row on the schedule, measured.** With `assistants_share_master(…)` taken out of the new wording the helper's filter drops from 237 ms to 4.0 ms. With `can_access_project_row(…)` taken out it drops to 234 ms. So nearly all of what is left is `assistants_share_master`, whose body is `is_office_staff()` and which runs for each job the lookup finds. Under the real policies a crew member's lookup finds few jobs, so the real cost is smaller than 237 ms: after the push a helper's whole read took 34 ms. It is a change to what the policy says, not to how it is written, so it is left for a file of its own.

**Not checked:** `cost_agent` and `anon`. The database login these reads used may not take the `cost_agent` role, whose own policies are not touched. `anon` may execute none of the helpers, old or new, so it should meet the refusal it met. That is reasoned, not run.

## Tested

`npm run test:pg:schedule-bank-customers-reads-once` (`supabase/tests/schedule_bank_customers_reads_once/`, in `scripts/sql-beds.txt`): the whole schema applied, this file applied twice, then 31 assertions.

- No read policy on the three tables is left with a bare role helper or the crew's per-row test, six policies carry a wrapped helper, and the crew's policy on `customers` asks the set.
- The seven policies are for the roles they were for. The set runs as its owner, is stable, and `anon` cannot run it.
- The office, a master, a dev, a controller, a primary, two helpers, a subcontractor, an estimator, an archived helper and nobody signed in each read the customers, schedule blocks and bank lines they should.
- For each of them the set names the customers the row function says yes to, a customer that does not exist and no customer at all included.
- A read of every block, bank line or customer runs its helper as often as a read of one row does. A helper's read of every customer runs the set once and the row function never.

Run against the old wording on a local copy, the 21 assertions about reads and sets still pass and the 10 about wording and call counts fail. Eight of the ten other scenarios that read these tables pass on the local copy with this file applied; the other two stop on their own setup there, before any read. All of that ran on a local Postgres 15 with stand-ins; the SQL beds check on the PR is the run on the Supabase image.

## Release order

Merge the PR, then `bash scripts/db-push.sh` from a clean checkout of `main`. The client needs nothing: no name it calls is added, renamed or removed, so it is correct on either side of the push. `ALTER POLICY` takes a brief exclusive lock on each of the three tables, and `job_schedule_blocks` and `customers` are busy: `lock_timeout = '3s'` fails the push fast if one is held, and it is then run again in a quieter moment.

After the push, this reads 7:

```sql
SELECT count(*) FROM pg_policies
WHERE schemaname = 'public' AND cmd = 'SELECT'
  AND tablename IN ('job_schedule_blocks', 'mercury_transactions', 'customers')
  AND qual ~ 'SELECT (is_office_staff|is_dev|is_assistant|customers_on_my_schedule)\(\)';
```

**Pushed 2026-12-27, within two minutes of the merge at 10:54 UTC.** The query read 7, no read policy on the three tables is left with a bare helper, and prod has 7,597 policies as before. The same reads under the real policies, as the first person of each role, before the push and after, the better of two runs:

| Table | Dev | Office | Helper | Subcontractor | Estimator |
|---|---|---|---|---|---|
| `job_schedule_blocks` | 304 → 4.6 ms | 603 → 4.7 ms | 646 → 33.5 ms | 632 → 21.3 ms | 612 → 9.6 ms |
| `mercury_transactions` | 214 → 8.4 ms | 417 → 8.6 ms | 408 → 3.9 ms | 409 → 3.9 ms | 409 → 3.9 ms |
| `customers` | 61 → 0.7 ms | 120 → 0.8 ms | 272 → 2.7 ms | 271 → 2.5 ms | 120 → 1.1 ms |

Every read returned the rows it returned before: 2,700, 2,700, 244, 1,488 and 866 schedule blocks, and 528, 528, 45, 17 and 528 customers. The bank lines were 15,490 for a dev and the office, one more than before because a line had arrived, and none for the other three. The Materials on site tables and `jobs_ledger`, timed beside them, read as they did after `20261227063000`: 12 to 14 ms and 2.5 to 5.1 ms.

## Undo

A new migration that puts each of the seven policies' wording back: the three wrapped calls as bare calls and the set test as `user_has_schedule_block_for_customer(id)`. `customers_on_my_schedule()` may stay: nothing else calls it.
