# 20261227063000_on_site_reads_once.sql (2026-12-27, v2.9913)

Boxes and materials: who may touch a job is worked out once per read, not once per row, and a crew's two job sets are cheap to work out. It also takes back a slowdown that v2.9912 (`20261227011500_job_reads_once`) caused on these same reads for helpers and subcontractors.

## What v2.9912 slowed down

`on_site_can_touch_job(job)` is the gate on the Materials on site tables. A policy that calls it runs it for every row, and each run looks the job up in `jobs_ledger` under the caller's own policies. Since v2.9912 that small read works out the caller's two job sets, `helper_on_jobs()` and `subcontractor_readable_jobs()`, once per read. Inside a function called per row, once per read is once per row. For a helper on eighty jobs the two sets took 2 ms and 5 ms, so each row went from about 1.7 ms to about 6.6 ms.

Whole-table reads on prod under each role's own policies, as `authenticated`, read-only:

| Table | Role | 2026-12-26, before v2.9912 | 2026-12-27, after it |
|---|---|---|---|
| `job_material_movements` (289, then 342 rows) | dev | 521 ms | 567 ms |
| | office | 560 ms | 606 ms |
| | helper | 589 ms | 2,236 to 2,259 ms |
| `job_containers` (102, then 119 rows) | dev | 187 ms | 204 ms |
| | office | 201 ms | 217 ms |
| | helper | 202 ms | 752 to 760 ms |

A subcontractor's reads on the 27th took 2,236 to 2,280 ms and 786 to 1,011 ms, and an estimator's 1,116 and 396 ms. Neither was timed on the 26th. v2.9912's own checks timed `jobs_ledger` and its five child tables and did not time a table that reaches a job through a function.

## What it does

**The crew's two sets, restated.** `helper_on_jobs()` and `subcontractor_readable_jobs()` ask who the caller is once and ask `jobs_shut_to_me()` once, the set the fence on `jobs_ledger` already asks. They asked `job_shut_to_me(job)` for every team row and every schedule block. Each returns the same jobs. Their grants and their `SECURITY DEFINER` settings are as they were.

**One new function.** `on_site_jobs()` returns every job `on_site_can_touch_job(job)` answers true for: a job the caller reads in `jobs_ledger`, or one whose team holds a row of theirs that they read, and not shut to them. It is `STABLE` and runs as its caller with `search_path = public`, as `on_site_can_touch_job` does, so the two reads inside it meet the caller's own policies. It is granted to `authenticated` and `service_role` and revoked from `PUBLIC` and `anon`. With nobody signed in it answers an empty array.

**Twelve `ALTER POLICY` statements**, run from one loop. Each policy's wording is read back from the database and one thing in it is replaced: the call `on_site_can_touch_job(x)` becomes `x = ANY ((SELECT on_site_jobs())::uuid[])`, where x is `job_id` or an alias's `job_id`. A policy that does not exist, or no longer names the call, is passed over.

| Table | Policy | How it reaches the job |
|---|---|---|
| `job_containers` | `job_containers_select` | its own `job_id` |
| `job_material_movements` | `job_material_movements_select` | its own `job_id` |
| `job_box_photos` | `job_box_photos_select` | its own `job_id` |
| `job_places` | `job_places_select` | its own `job_id` |
| `job_part_renames` | `job_part_renames_select` | its own `job_id` |
| `sticker_runs` | `sticker_runs_select` | its own `job_id`, or the office for a run with none |
| `plan_parts` | `plan_parts_select` | its own `job_id`, beside its development and crew branches |
| `box_stickers` | `box_stickers_select` | its box, or its run until it is on a box |
| `box_sticker_events` | `box_sticker_events_select` | the box it came from or went to |
| `job_container_changes` | `job_container_changes_select` | its box |
| `job_container_moves` | `job_container_moves_select` | its box |
| `job_container_names` | `job_container_names_select` | its box |

Nothing else changes: no write policy (fourteen still call `on_site_can_touch_job` on the row being written), no restrictive policy (`archived_fence`, `job_material_movements_not_taken_back`), not `on_site_can_touch_job` itself, not `on_site_can_read_ties` or `painted_map_can_touch`, which call it and guard tables of zero to four rows, not a grant on a table, not a column.

## Why a set

The gate cannot be wrapped in a subquery as it stands, since it takes the row's job. It cannot be written into the policy as a subquery on `jobs_ledger` and stay cheap for the tables that reach the job through a box. A function that answers every job at once runs once per statement as an InitPlan, and it keeps the caller's rights, which is the point of the gate: a primary keeps their job scope and the office its reach.

`on_site_can_touch_job(NULL)` answers false and `NULL = ANY (…)` answers null. In all twelve policies the test sits under AND and OR and never under NOT, where null and false read the same row out. The policies were read one by one for that.

## Checked on prod, read-only (2026-12-27)

**The same jobs.** For each of the 93 people in `users`, archived ones included, and for nobody signed in, signed in as `authenticated` under the real policies, `on_site_can_touch_job(job)` was asked of each of the 955 jobs and compared with membership in the new function's body, written in place since prod does not have the function yet.

| Check | People | Answers compared | Yes answers, summed | Lost | Gained |
|---|---|---|---|---|---|
| `on_site_can_touch_job(job)` against the body of `on_site_jobs()` | 94 | 89,770 | 11,306 | 0 | 0 |
| `helper_on_jobs()` on prod against its restated body | 94 | 94 sets | 1,478 jobs | 0 | 0 |
| `subcontractor_readable_jobs()` on prod against its restated body | 94 | 94 sets | 554 jobs | 0 | 0 |

The crew's two sets were compared as the database owner with each person's sign-in set, which is how a `SECURITY DEFINER` function with `row_security = off` runs them.

**The same wording.** On a local copy of the schema with every migration applied, exactly 12 of 7,597 policies differ after this file, and none after a second run. Each of the twelve is byte for byte what it was once `(x = ANY (( SELECT on_site_jobs() AS on_site_jobs)::uuid[]))` is read back as `on_site_can_touch_job(x)`. So a row passes its policy exactly when it passed before, given the same answer per job, which the first check shows.

**No job is shut on prod today.** `job_required_papers` holds no live row, so the live checks did not exercise a shut job. The bed does: a helper who owes a paper on a job is left out of all three sets for it.

**Time.** The body of `on_site_jobs()` under the real policies, as the first person of each role, two runs each:

| Role | Jobs in the set | The set, worked out once | `job_material_movements` today | `job_containers` today |
|---|---|---|---|---|
| Dev | 955 | 8.2, 4.1 ms | 567 ms | 203 ms |
| Office | 955 | 5.5, 5.1 ms | 605 ms | 216 ms |
| Helper | 90 | 13.4, 12.6 ms | 2,236 ms | 752 ms |
| Subcontractor | 40 | 9.2, 9.1 ms | 2,280 ms | 1,011 ms |
| Estimator | 3 | 5.9, 5.8 ms | 1,116 ms | 396 ms |

After the push a read of one of these tables is that set worked out once, then a plain scan. The scan was 0.1 ms with the policies off on the 26th. The helper's and the subcontractor's figures were taken with prod's current crew sets inside them. For a helper on eighty jobs those took 2.2 ms and 5.3 ms, and the restated body of the larger one ran in 0.6 ms, so their sets should come in under these figures. That part was reasoned from the pieces, not run whole, because the reads could not be timed under the new policies before the push. The reads after it are under Release order.

**Not checked:** `cost_agent` and `anon`. All twelve policies are for `authenticated` only, and neither role may execute `on_site_jobs()` or `on_site_can_touch_job`, so nothing changes for either. That is reasoned, not run.

## Tested

`npm run test:pg:on-site-reads-once` (`supabase/tests/on_site_reads_once/`, in `scripts/sql-beds.txt`): the whole schema applied, this file applied twice, then 39 assertions.

- No read policy on the twelve tables still calls the row function, all twelve ask the set inside a subquery, and four write policies checked by name still call the row function.
- `on_site_jobs()` runs as its caller, is stable, and `anon` cannot run it. The crew's two sets still run as their owner and neither asks job by job whether a job is shut.
- The office, a master, a dev, two helpers, a subcontractor, an estimator with a clock session, an archived helper and nobody signed in each read, on every one of the twelve tables, the rows on the jobs they may touch and no others. That includes a job shut for a paper, a sticker on a box, a sticker still in its run, and a run left with no job.
- For each of them the set names the jobs the row function says yes to, a job that does not exist and no job at all included.
- A helper adds a place on his job and is refused on a job he is not on and on the job shut to him.
- A read of every movement, and of every box, runs the set once and the row function never. A read of every sticker runs the set as often as a read of one run's two stickers. Working out a helper's crew sets never calls `job_shut_to_me`.

Run against the old wording and the old sets on a local copy, the 29 assertions about reads, sets and writes still pass and the 10 about wording and call counts fail. The first bed, `job-reads-once`, passes its 31 assertions against the restated sets. The 26 scenarios of the nine beds that read these tables (`on-site-guards`, `sticker-names`, `plan-sets-author`, `painted-maps`, `on-site-move`, `job-papers-lock`, `delivery-arrivals`, `combine-rows`, `bid-photos`) pass on the local copy with this file applied. All of that ran on a local Postgres 15 with stand-ins; the SQL beds workflow is the first run on the Supabase image.

## Release order

Merge the PR, then `bash scripts/db-push.sh` from a clean checkout of `main`. The client needs nothing: no name it calls is added, renamed or removed, so it is correct on either side of the push. `ALTER POLICY` takes a brief exclusive lock on each of the twelve tables, and `lock_timeout = '3s'` fails the push fast if one is held. It is then run again in a quieter moment.

After the push, this reads 12:

```sql
SELECT count(*) FROM pg_policies
WHERE schemaname = 'public' AND cmd = 'SELECT' AND qual ~ 'SELECT on_site_jobs\(\)';
```

**Pushed 2026-12-27, after the merge at 08:01 UTC.** The query read 12, no read policy calls the row function, the 14 write policies still do, and prod has 7,597 policies as before. The same reads under the real policies, as the first person of each role, before the push and after, the better of two runs:

| Table | Dev | Office | Helper | Subcontractor | Estimator |
|---|---|---|---|---|---|
| `job_material_movements` | 583 → 15.7 ms | 611 → 13.4 ms | 2,232 → 14.4 ms | 2,209 → 13.2 ms | 1,115 → 12.2 ms |
| `job_containers` | 202 → 11.2 ms | 216 → 12.3 ms | 748 → 13.8 ms | 781 → 12.5 ms | 395 → 12.2 ms |
| `job_box_photos` | 179 → 11.2 ms | 192 → 12.1 ms | 666 → 13.7 ms | 696 → 12.7 ms | 349 → 12.2 ms |
| `box_stickers` | 460 → 43 ms | 462 → 48 ms | 1,481 → 63 ms | 829 → 29 ms | 413 → 28 ms |
| `job_container_names` | 403 → 23 ms | 430 → 25 ms | 1,422 → 27 ms | 781 → 13 ms | 394 → 12 ms |
| `jobs_ledger` | 2.5 → 2.4 ms | 3.3 → 3.3 ms | 10.7 → 5.0 ms | 7.7 → 4.4 ms | 3.9 → 3.5 ms |

`job_places` and `sticker_runs` went from 13 to 41 ms to 10 to 14 ms. `plan_parts` is the one table that did not gain: 9.0, 9.3, 18.6, 16.3 and 11.9 ms before, 11.4, 12.5, 16.5, 15.3 and 14.2 ms after, so a dev, the office and an estimator read it 2 to 3 ms slower. Every read returned the rows it returned before the push, on all ten tables timed and for all five roles.

## Undo

A new migration that puts each of the twelve policies' wording back, each `x = ANY ((SELECT on_site_jobs())::uuid[])` as `on_site_can_touch_job(x)`, and restates the two crew sets with v2.9912's bodies from `20261227011500_job_reads_once.sql`. `on_site_jobs()` may stay: nothing else calls it.
