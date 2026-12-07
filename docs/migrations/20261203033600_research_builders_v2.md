# 20261203033600_research_builders_v2.sql (2026-12-02, v2.9261)

Permits, Builders: the dollars a name declared, and every city in one read ([v2.9261](../recent-features/v2.9261.md), punch list #465, step 1). One function added. No table, column, index or policy changes, and no function replaced.

## What it adds

`research_builders_v2(p_cities text[])`. Its body is `research_builders(p_city)` as [`20261122230500`](./20261122230500_permit_building_plumbing_only.md) left it, with three changes.

| Change | What it does |
|---|---|
| `p_cities text[]` in place of `p_city text` | One call reads one city or several. `mine` takes the permits whose city is `= ANY (p_cities)`, so each city is still read on `permits_city_kind_filed_idx`. Every later step already joined a plumbing permit to a building permit of its own city, so nothing else in the body knows how many cities were asked for. A name is one row over all of them. An empty list and a null read no rows. |
| `declared numeric`, `declared_permits integer` | The sum of `permits.declared_value` over the name's commercial building permits in the window, and how many of them declare a value. Only a value over zero counts: a blank and a zero are no number. A name whose permits declare nothing reads `declared` null and `declared_permits` 0. Since [`20261207192634`](./20261207192634_research_builders_job_dollars_once.md) one job's value written on several permits adds once. |
| `cities text[]` | The cities the name's permits are in, each once, in order. |

The sixteen columns `research_builders` returns come first, in its order, and the three new ones after. The order of the rows is the old one: most permits first, then the newest permit, then the key.

`LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public`, as the old function. The caller's own row policies decide which permits, bids, marks and names are read. Closed to `PUBLIC` and `anon` by name, granted to `authenticated` and `service_role`.

## Why a new name

A function's return type cannot change with `CREATE OR REPLACE`, and the client on `main` calls `research_builders(text)` until step 1's client PR merges. So the old function stays exactly as it is, and the two live side by side. A later migration drops the old one once no client, bed or script reads it.

## What a reader should know

- **One city of the new read is the old read.** `research_builders_v2(ARRAY['X'])`, cut to the old columns, is `research_builders('X')` row for row. The bed holds the two together.
- **A name's row over several cities is not the sum of its rows a city at a time in every column.** Its permits, its open permits, its dollars and its bids are. Its plumber is the one it used on the most jobs over all the cities asked for.
- **An application and the permit issued from it are two rows of `permits`.** Both are counted, as they always were, and both add their dollars when both declare some.
- **No value floor.** The floor is the skim's and is kept in the browser. This read counts every commercial building permit, as Builders always has.

## Safety

- `SET lock_timeout = '3s'` first. One `CREATE OR REPLACE FUNCTION`, one comment, one revoke, one grant. No lock on a table.
- Idempotent: a second run changes nothing.
- Nothing on `main` calls the function, so the push changes no screen.

## Tested

`supabase/tests/permit_skim` (`npm run test:pg:permit-skim`, the SQL beds workflow), which runs the file a second time:

- One city of the new read against the old read, both ways with `EXCEPT`, in the bed's four cities and in a city with no permit: no row differs.
- Three cities in one read. A name with jobs in two cities is one row, with both cities, its permits and its dollars added. A name with a zero on one permit counts the permit and not the zero. A name that declares nothing reads no dollars and 0.
- A city not asked for adds nothing. An empty list and a null read no rows.
- `anon` cannot run it.

## Applied

Pushed to prod on 2026-12-03 at 04:21 UTC with `supabase db push`, from a clean checkout of `origin/main`. The dry run named this migration alone. `npm run check:migration-drift` then read 1,548 local files and 1,548 remote versions, fully applied.
