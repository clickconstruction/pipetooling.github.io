# 20261129052954_bid_board_job_doors.sql (2026-11-29, v2.8863)

The job a bid became, for the Bid Board. Punch list #306, PR 6. The owner's calls of 2026-11-10: keep the bid's pair and the job's pair apart, lettered B and J, and let estimators see the job's photos. Call 11 was answered on 2026-11-25: both pairs lettered. Those answers cover the build. **The push waits on the person's own word, given in the run that pushes it.**

**Applied** to prod on 2026-11-29 at 11:05 UTC with `bash scripts/db-push.sh`, after #10248 merged, the plain push asking for `--include-all`, as the database lane's record of that day has it; `npm run check:migration-drift` read 1,531 versions applied against 1,531 files on `origin/main` at 15:41 UTC that day, this version among them (read in the docs pass after #10223).

## Why

The board will draw a J camera and a J folder beside the bid's own pair once the bid has a job. For that it needs four facts of the job: its id, its number, its Drive folder link and how many photos it holds.

An estimator and a primary read the board and read no `jobs_ledger` row. The board's own job index reads `jobs_ledger` and so works for a dev, a leader, an assistant and a controller alone. `list_bid_jobs_opened` ([`20261020090000`](./20261020090000_job_draft.md)) answers an estimator by a list of roles, with no folder link and no photo count, and answers a primary nothing.

## What it adds

No table. Two functions and one view.

| Piece | What it is |
|---|---|
| `caller_reads_bid(p_bid_id uuid)` | Whether the caller reads that bid. `SECURITY INVOKER`, plpgsql. Its read of `bids` runs as the caller, under `bids`' own policies. |
| `bid_job_doors` | A view over `jobs_ledger`: `bid_id`, `job_id`, `hcp_number`, `drive_link`, `photo_count`. One row a bid, the newest job, as the board's own index picks it. It runs with its owner's rights and keeps only bids the caller reads, through `caller_reads_bid`. `security_barrier`. |
| `bid_board_job_doors(p_bid_ids uuid[])` | The board's read: the view for a list of bids. `SECURITY INVOKER`. |

**Who is answered.** Whoever reads the bid, as `bids`' policies say it for that caller: the office, an estimator, a primary on a bid they estimate, manage or made, and a digital twin on its own bid. A helper, a subcontractor, a superintendent, an archived account and nobody signed in read no bid and are answered nothing. No list of roles is written here, so a later change to who reads a bid is followed without a second file.

**Why a view and not a definer's function.** A definer's function reads `bids` as its owner, past every policy, so it would have to write the bid's gate out again by hand. A view that runs with its owner's rights reads `jobs_ledger` past the caller's policies, and a function called inside it still runs as the caller. So the gate is `bids`' own.

**Why plpgsql for the gate.** A one-line SQL function can be folded into the query that calls it. Folded into this view it could be read with the view owner's rights. A plpgsql function is never folded.

**Why `security_barrier`.** Without it a condition a caller adds could be tried on a job's row before the gate. With it nothing a caller writes sees a row the gate did not pass.

**The photo count** is the photos the app holds for the job from its four own sources, each counted as the `uploaded_photos` view counts it: a saved report's photos, a box's photos, a checklist answer's own photo, and an added job photo. A picture that came by text is not counted, since its job is worked out through its conversation. The count sets the J camera's colour and number. The Job photos window reads the photos themselves.

## What stays

- **Every policy on `jobs_ledger`.** An estimator and a primary still open no job. Nothing of the job but the four facts leaves: no money, no customer, no name.
- **`list_bid_jobs_opened`** and the won bid's Job block that reads it.
- **The board's own index** for the job's green chip, which keeps its gate since it opens the Jobs page.

## Grants

- `caller_reads_bid` and `bid_board_job_doors`: `EXECUTE` to `authenticated` and `service_role`, revoked from `PUBLIC` and `anon`.
- `bid_job_doors`: `SELECT` to `authenticated` and `service_role`, everything else revoked, `anon` included.

## Locks

None on a table. `CREATE OR REPLACE` of two functions and a view.

## Proved, and not

`supabase/tests/bid_board_job_doors/20_scenario.sql`, run by `npm run test:pg:bid-board-job-doors` and by CI's SQL beds on the PR. It holds, with made-up bids and jobs:

- an estimator and the office read each bid's newest job with its number, folder link and photo count;
- a primary reads the job of the bid they manage and no other;
- a primary on no bid, a subcontractor, a superintendent, a helper and nobody signed in read none;
- a twin reads its own bid's job;
- for each of them the doors are exactly the bids they read that have a job;
- an estimator still reads no `jobs_ledger` row;
- a condition a caller adds is never tried on a row past the gate;
- `anon` is refused the view and the function;
- the mutant: with the gate opened inside a savepoint, a subcontractor reads every job.

**The bed was not run on the Mac that wrote it**: Docker was not running there. CI's bed leg on the PR is its first run. The file was not read against prod.

## After the push

1. `npm run gen-types:linked`, shipped as one `chore(types)` PR with the edge kernel copy.
2. The client PR: the board's J camera and J folder, which call `bid_board_job_doors`.
