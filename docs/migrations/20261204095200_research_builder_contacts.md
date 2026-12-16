# 20261204095200_research_builder_contacts.sql (2026-12-04, v2.9320)

Builders, the People side: the lines a company's permits were filed under, in one read ([v2.9320](../recent-features/v2.9320.md), punch list #465, step 4, the migration alone). One function added. No table, column, index or policy changes, and no function replaced.

## What it adds

`research_builder_contacts(p_cities text[])` returns one `jsonb` value, `{"lines": [...]}`. A line is one company's key with one line the city wrote on a permit, such as *Ada Brook, Brookline Build*.

| Field | What it holds |
|---|---|
| `key` | The company's key, `permits.builder_key`, as `research_builders_v2` groups by. |
| `contact` | The line as the city wrote it, trimmed. |
| `permits` | How many of the key's commercial building permits of twelve months carry this line. |
| `open` | How many of those no building's plumbing permit has closed. |
| `last_permit_on` | The newest of them: the day it was issued, or the day it was applied for when it is not issued yet. |
| `declared` | The dollars declared on them. Null when none declares any. Since [`20261207192634`](./20261207192634_research_builders_job_dollars_once.md) one job's value written on several permits adds once, on the line of the permit that carries it. |
| `declared_permits` | How many of them declare some. A blank and a zero are no number. |
| `cities` | The cities they are in, in order. |

The lines come with the most permits first, then by key, then by line.

`LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public`. The caller's own row policies decide what is counted: a role that reads no permit gets `{"lines": []}`. Closed to `PUBLIC` and `anon` by name, granted to `authenticated` and `service_role`.

## Why the line is not split here

A person's page needs the permits counted by the person on the line. The split of a line into its person and its company is `contactParts` in `supabase/functions/_shared/permitLookup.ts`. It has no twin in SQL, and `permit-pull` keys every permit with it. A second copy in SQL would drift from the first.

So the function counts by the key and the whole line, and the browser splits each line with the one `contactParts`. The count stays the database's, and the rule stays in one place.

## Why one value and not rows

Read on prod on 2026-12-04, the five cities hold 1,789 lines over 4,668 permits. The API hands back 1,000 rows a request, and a function that returns rows runs whole for each page. One `jsonb` value is one request and one run, as [`scoreboard_permits`](./20261204083200_scoreboard_permits.md) answers. A later fact on a line needs no new function name.

Timed on prod the same day, as a plain read with the same body: 186 ms for the five cities.

## What a reader should know

- **The lines of a key add up to its row in `research_builders_v2`.** The permits are that function's own: `mine`, the pairing and the test for *open* are copied word for word from [`20261203033600`](./20261203033600_research_builders_v2.md). The group is the key and the line, where that function's is the key.
- **A change to that function's permits is a change here too.** The bed fails when the two stop adding up.
- **A city listed twice counts once.** An empty list and a null list answer `{"lines": []}`.
- **Two lines that differ only by spaces at the ends are one line.** Lines that differ by case or by spaces inside stay apart, and the browser folds them when it splits them.
- **No bids, marks or plumbers.** Those are a company's, and `research_builders_v2` already gives them by key.

## Safety

- `SET lock_timeout = '3s'` first. One `CREATE OR REPLACE FUNCTION`, one comment, one revoke, one grant. No lock on a table.
- Idempotent: a second run changes nothing.
- Nothing on `main` called the function at the push, so the push changed no screen. Since v2.9322 Builders' People side calls it through `loadBuilderContacts` (`src/lib/research/permitResearchIo.ts`), and since v2.9323 the header's search does, once a session (`personSearchIo.ts`).

## Tested

`supabase/tests/permit_skim` (`npm run test:pg:permit-skim`, the SQL beds workflow), which runs the file a second time:

- A company with two people on its permits reads as two lines, each with its permits, its open jobs, its dollars, its newest day and its cities, the most permits first.
- The lines of every company add up to its row in `research_builders_v2`, in each city of the bed and in all five at once.
- A city not asked for adds nothing. A city listed twice counts once. No city and a null list read nothing.
- An estimator reads the lines and a helper reads none. `anon` cannot run it.

## Applied

Pushed on 2026-12-04 at 10:13 UTC with `bash scripts/db-push.sh` from a checkout at `origin/main`, after a dry run that named this one file. `npm run check:migration-drift` read 1,557 of 1,557, fully applied.

Read back on prod the same minute: the function is there, runs as its caller, and `authenticated` may run it where `anon` may not. Its answer agrees with `research_builders_v2` over the five cities: 1,789 lines under 1,726 keys beside 1,726 builders, with 4,668 permits, 2,444 open and the same dollars on both.
