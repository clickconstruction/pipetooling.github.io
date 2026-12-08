# 20261208043200_research_builders_site_dollars_once.sql (2026-12-08, v2.9521)

Permits, Builders: one job's dollars count once across a site's buildings and units ([v2.9521](../recent-features/v2.9521.md), punch list #465, finding 1030, the narrow fold the owner answered for on 2026-12-07). Two functions replaced in place. No table, column, index or policy changes, and no function added.

## Why

[`20261207192634`](./20261207192634_research_builders_job_dollars_once.md) counts one value once at one `address_key`. The walk of 2026-12-07 found the row finding 896 was written on still holding four sums of one value. The city filed the job at its street address and again at that address with a unit after it, three times over.

## What it changes

`research_builders_v2(p_cities text[])` and `research_builder_contacts(p_cities text[])`, each as `20261207192634` left it, with one change made the same way in both.

| Change | What it does |
|---|---|
| `filed` | The old `mine`, under a new name. Its flag is now `carries_at_address`: the first rule, unchanged. |
| `mine` | Reads `filed` and adds `carries`. Of the permits that carry at their address, the ones of one key, in one city, with one value, filed on one day at one street address carry once. The lowest id carries. |
| The street address | `regexp_replace(address_key, '(\s+(unit\|bldg)\s+\S+)+$', '')`: every trailing ` unit X` and ` bldg X` taken off. A permit with no `address_key` still stands alone. |

## What stays

- **The names, the arguments and the shapes.** The client on `main` reads the new sums with no change, and the types need no regen.
- **`permits`, `open`, `last_permit_on`, the plumber, our bids, the mark and `declared_permits`**, column for column.
- **The first rule.** No permit it left out starts to carry.
- **Another street number is another site.** Tract homes and a job next door each count.
- **Another day at another address of the site is another sum.**
- **A suite, a floor or any other tail is not taken off.** Only ` unit X` and ` bldg X` are, the two tails the feeds write today.

## What a reader should know

- **The fold does not ask for the same description.** The pick as first worded did. The row's main permit and its unit permits carry different descriptions, so with the description asked for the row would still count twice. To put the first wording back, add the description to the second step's group in both functions.
- **The lines of a key still add up to its row.** Both functions take the rule word for word.
- **A name's dollars can only fall.**
- **A new tail a feed starts to write does not fold** until it is added to the pattern in both functions.

## Read on prod before the build, counts only

Through a read-only query on 2026-12-08: of 1,758 names in the window, 10 read lower, and 84 permits stop carrying. No permit starts to carry. The row of finding 896 goes from four carriers of its value to one.

## Safety

- `SET lock_timeout = '3s'` first. Two `CREATE OR REPLACE FUNCTION`, two comments, and each function's revoke and grant said again. No lock on a table.
- Idempotent: a second run changes nothing.
- Both stay `LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public`.
- One window function more over the permits `mine` already reads. No new join and no new index.
- No client change rides with it. Until the push, Builders reads the old sums.

## Tested

`supabase/tests/permit_skim` (the SQL beds workflow). The bed applies `20261207192634` twice and then this file twice.

- One job filed twice at a plain address, at two units and at a building with a unit, all on one day at one value, counts once.
- A unit filed on another day, a unit at another street number, a suite and another value each count.
- An older permit at one of the units is folded by the first rule.
- The lines add up to the row, in dollars and in the count.
- The first rule's own city reads as it did.

## Applied

**Applied 2026-12-08 at 17:28 UTC**, by `bash scripts/db-push.sh` after #11076 merged at 17:27 UTC, on the owner's answer of that day to the pick *as built*. The ledger read before the push showed 1,577 applied with this one file pending. Read back after it: 1,578 applied, newest `20261208043200`; the push script's drift check read 1,578 of 1,578; `research_builders_v2` and `research_builder_contacts` on prod each hold the second step. The generated types and the dev-mcp catalog came back unchanged, so no types PR followed.
