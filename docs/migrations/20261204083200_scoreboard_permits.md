# 20261204083200_scoreboard_permits.sql (2026-12-04, v2.9309)

The Scoreboard: every plumbing permit of the cities asked for, in one read ([v2.9309](../recent-features/v2.9309.md), punch list #466, step 2, the migration alone). One function added. No table, column, index or policy changes, and no function replaced.

## What it adds

`scoreboard_permits(p_cities text[], p_since date)` returns one `jsonb` value with two lists.

| List | One entry | What it holds |
|---|---|---|
| `permits` | `[city, contact, permit_type, filed_on, applicant, n]` | Every permit of kind `plumbing` filed on or after `p_since` in the cities asked for. The day is the day it was issued, or the day it was applied for when it is not issued yet. Entries are grouped, so a name with three permits of one type on one day is one entry with `n` 3. |
| `jobs` | `[city, plumber, filed_on, builder_name, contact]` | Every commercial building permit filed on or after `p_since` that names a plumber. The plumber and the day are `research_permits`' own, so the count is the Market's. |

What each column of a `permits` entry means:

- **`contact`** is the name the city wrote, trimmed. A blank is null.
- **`permit_type`** is the city's own type, such as *Plumbing General Permit* or *Plumbing Irrigation Permit*. The browser decides what counts and can say how many it left out. The function leaves nothing out by type.
- **`applicant`** is true when a building permit on the same number carries the same name or the same company key. San Antonio writes a building's applicant on the plumbing row that rides its number, never the plumber. It is the opposite of `names_someone_else` in `research_permits` ([`20261119063000`](./20261119063000_permit_plumbing_ties.md)).

What each column of a `jobs` entry means:

- **`plumber`** is the name `research_permits` pairs with the building permit, by the rule of [`20261122230500`](./20261122230500_permit_building_plumbing_only.md). A building read back as history is not a job, as on the Market.
- **`builder_name`** is the name the office gave the builder on `builders`, or null.
- **`contact`** is the building permit's own applicant.

`LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public`. The caller's own row policies decide what is read: a role that reads no permit gets two empty lists. Closed to `PUBLIC` and `anon` by name, granted to `authenticated` and `service_role`.

## Why one value and not rows

A year of plumbing permits over the five cities is about 27,000 rows, read on prod on 2026-12-04. The API hands back 1,000 rows a request, and a function that returns rows runs whole for each page. One `jsonb` value is one request and one run. Grouped by name, type and day it is about 17,000 entries.

Timed on prod the same day, as a plain read with the same body: 410 ms for the year, both lists.

## What a reader should know

- **A city listed twice counts once.** An empty list, a null list and a null day answer `{"jobs": [], "permits": []}`.
- **The history counts in `permits` and not in `jobs`.** The plumbing permits read back as history are real permits, and a year's count needs them. A job is a building permit the office could have skimmed, as the Market counts it.
- **`applicant` looks only at the row's own number.** A plumbing permit on a number of its own is its puller's, whatever sits at the address.
- **Nothing is left out by type here.** Irrigation, gas and sewer permits are in the list with their type.

## Safety

- `SET lock_timeout = '3s'` first. One `CREATE OR REPLACE FUNCTION`, one comment, one revoke, one grant. No lock on a table.
- Idempotent: a second run changes nothing.
- Nothing on `main` called the function at the push, so the push changed no screen. Since v2.9310 the page at `/scoreboard` calls it, once on opening (`src/lib/scoreboard/scoreboardIo.ts`).

## Tested

`supabase/tests/permit_skim` (`npm run test:pg:permit-skim`, the SQL beds workflow), which runs the file a second time:

- San Antonio's plumbing permits, grouped: two permits of one name, type and day are one entry with 2, a permit with a blank name has no name, and each row on a building's number that carries the building's name or company reads as the applicant's.
- The jobs over five cities are the building permits `research_permits` names a plumber on, each with its builder, and the two counts agree.
- A city listed twice counts once. The day holds an old permit out. No city, a null list and a null day read nothing.
- An estimator reads the permits and a helper reads none. `anon` cannot run it.

## Applied

Pushed to prod on 2026-12-04 at 09:20 UTC, a minute after #10812's merge, with `bash scripts/db-push.sh` from a detached checkout of `origin/main`. The dry run named this one file. `npm run check:migration-drift` then read 1,556 local files against 1,556 remote versions, fully applied. Read back on prod: the function is there, it runs as its caller, and `authenticated` may run it where `anon` may not.
