# 20261207064514_permit_research_notes.sql (2026-12-07, v2.9442)

The tables behind the research note on Permits, and its timer (punch list #464, step 4). It ships with the function that writes them, `permit-research`. No client reads them yet.

## What it does

**`permit_research_notes`**, one row a permit a robot has read:

- **`permit_id`**: the permit, and the primary key. A later run replaces the row. A permit that is deleted takes its note with it.
- **`builder_key`**: the name the note is about, with an index on `(builder_key, read_at DESC)` where it is set, so a company's profile can read the newest note of any of its permits.
- **`band`**: `want` or `acceptable`, the band the permit sat in when it was read. The last band is never read, and the check refuses it.
- **`facts`**: a JSON list of `{ key, words, source }`. The words carry the app's own marks around each value.
- **`could_not_find`**: a JSON list of short sentences.
- **`line`**: the one line a band's card says.
- **`read_at`**: when the run read it.

**`permit_research_runs`**, one row a run: `ran_at`, how many permits each band held (`want`, `acceptable`, `not_fit`), how many of the first two a note was written for (`want_read`, `acceptable_read`), `ms`, and `error`, which is null for a run that finished.

**Three grants.** `permit-research` reads the skim's own reads as the service role. `research_permits`, `research_permits_v2` and `research_contact_history` named only `authenticated` in their grants, so the service role is named on each.

**The timer.** pg_cron job `permit-research`, `45 11 * * *`, a quarter hour after `permit-pull`. It posts to the function with the cron secret from the vault, as the pull's job does.

## Who may do what

- **Read**: `user_can_research_permits()`, the people who read permits: a dev, the owner, an assistant, the controller and every estimator. The policy names it inside a scalar subquery, so it runs once a statement.
- **Insert, update, delete**: nobody but the service role. `authenticated` holds `SELECT` alone, and `anon` holds nothing.

The migration ends with the four fence calls, since it creates tables.

## Locks

Two new tables. The note's foreign key takes a brief lock on `permits`, which the morning pull writes at 11:30 UTC. `SET lock_timeout = '3s'` makes a busy moment fail fast.

## To switch the timer off

`SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'permit-research';`

The function still answers a signed-in researcher. The tables stand as the last run left them.

## Release order

Push after the PR merges, then deploy `permit-research`. Between the two the timer would post to a function that is not there, which answers 404 and writes nothing.

**Applied 2026-12-07**, about 08:10 UTC, after the merge, with `bash scripts/db-push.sh` from the main clone. `npm run check:migration-drift` read 1,569 migrations here and 1,569 on prod. `permit-research` was deployed right after with `bash scripts/deploy-functions.sh permit-research`. A dry run as a signed-in dev answered 5 of 5 in *We want it* and 454 of 454 in *Acceptable* and wrote nothing. The first run, at 08:12 UTC, wrote 459 notes and one row of the count in nine seconds.
