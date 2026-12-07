# 20261207061500_scoreboard_months.sql (2026-12-07, v2.9434)

The Scoreboard: our place by month, one row a month ([v2.9434](../recent-features/v2.9434.md), punch list #466, step 4, the table and its writer). One table added. No function, trigger, column or policy of another table changes.

## Why a record and not a count

The Scoreboard counts our place from a year of plumbing permits, about 27,000 of them, each time the page opens. Two things cannot be counted that way.

- **How our place has moved.** A count sees only as far back as the permits held. The owner's answer to the card's call 7 (2026-12-02): a place moves against the place a month ago, with one record a month kept.
- **Our place on the tab.** The tab is drawn on the Bridge, the Scoreboard and the Punch list. It cannot read a year of permits on each.

## The table, `scoreboard_months`

| Column | Type | What it holds |
|---|---|---|
| `month` | `date`, primary key | The first day of the calendar month, in the company's time zone. A day that is not a first is refused. |
| `as_of` | `date` | The day the count was made. It sits inside `month` (`scoreboard_months_day_in_month`). |
| `place` | `integer`, null allowed | Our place that morning. First is 1, and two plumbers with one count share a place. Null when no counted permit named us. |
| `plumbers` | `integer` | How many plumbers were on the list, our row among them when a permit named us. |
| `our_count` | `integer` | Our counted permits. A place goes with a count and no place with none (`scoreboard_months_place_has_count`). |
| `total` | `integer` | Every counted permit. |
| `places` | `jsonb` object | Every plumber's place that morning, as `{ key: place }`. The key is the one the page folds a name on (`plumberKey`), and ours is `::ours`. |
| `written_at` | `timestamptz` | When the row was last written. |

## What is counted

The count the page opens on and the tab carries, and no other: every plumbing permit, twelve months back from `as_of`, all five cities. A permit counts when it is a building's own plumbing permit, it does not carry the building permit's own applicant, and it names somebody. The rule lives in `supabase/functions/_shared/scoreboardMonth.ts`, over the answer of `scoreboard_permits` ([`20261204083200`](./20261204083200_scoreboard_permits.md)), the page's own read. `src/lib/scoreboard/scoreboardMonth.test.ts` holds it to the page's count.

## Who writes it

`permit-pull`, as the service role, after its feeds are read each morning. It writes the row of the month the day is in, over the row held. So the newest row is always the newest morning's count, and a finished month keeps the count of its last morning. Nothing else writes the table.

## Who reads it

The owner and a dev: one `SELECT` policy, `scoreboard_months_select_owner_or_dev`, on `is_master_or_dev()`, the database's side of the page's own gate (`canOpenScoreboard`). There is no `INSERT`, `UPDATE` or `DELETE` policy, and `authenticated` is granted `SELECT` alone. `anon` is granted nothing.

## What a reader should know

- **A month with no row is a month the pull did not run in,** or a month before the table. Nothing fills it.
- **`place` is null while nobody has added our name.** Settings → Company holds the names that are us. Until one is added there, each morning's row has `our_count` 0 and no place, and `places` still holds every other plumber.
- **A name added today changes the row tomorrow morning.** The row is the morning's count, with the names as they were then. An earlier month's row is not counted again.
- **`places` is about 1,400 keys a row** on the count of 2026-12-04. The tab's read does not ask for it.

## Safety

- `SET lock_timeout = '3s'` first. One `CREATE TABLE IF NOT EXISTS`, its comments, one policy dropped if it exists and made, the grants, and the four fence calls. The fences lock only the new table.
- Idempotent: a second run changes nothing.
- Nothing on `main` reads the table at the push, so the push changes no screen. `permit-pull` deployed ahead of the push says the table is missing in its answer and still pulls.

## Tested

- On a throwaway Postgres 15 on this Mac, with stand-ins for `is_master_or_dev` and the four fences: the file ran twice. The pull's write and its write over the same month passed. A day outside its month, a month that is not a first, a place with no count, a count with no place and a `places` that is no object were each refused. Another role read no row, the owner read both, and the owner's insert, update and delete were refused, as was `anon`'s read.
- The row's count: `src/lib/scoreboard/scoreboardMonth.test.ts`.

## Owed

- **The first row**, at the next morning's pull. Nothing else: the push and the deploy below are done.

**Applied 2026-12-07**, about 06:43 UTC, after the merge, with `bash scripts/db-push.sh` from the main clone. `npm run check:migration-drift` read 1,568 migrations here and 1,568 on prod. `permit-pull` was deployed right after with `bash scripts/deploy-functions.sh permit-pull`, and `npm run check:edge-drift` read every function current.
