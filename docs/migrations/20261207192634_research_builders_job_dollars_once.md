# 20261207192634_research_builders_job_dollars_once.sql (2026-12-07, v2.9495)

Permits, Builders: one job's dollars count once ([v2.9495](../recent-features/v2.9495.md), punch list #465, finding 896, the owner's answer of 2026-12-07). Two functions replaced in place. No table, column, index or policy changes, and no function added.

## Why

A city can write one job's value on each of its permits. The walk of 2026-12-05 found the first row by dollars on Builders holding four permits of one job: the same address, the same day and the same value, added four times. A name's dollars, its share and its rank read high wherever a city files a job in pieces. Market's box of who holds the work read the same sum.

## What it changes

`research_builders_v2(p_cities text[])` and `research_builder_contacts(p_cities text[])`, each as [`20261203033600`](./20261203033600_research_builders_v2.md) and [`20261204095200`](./20261204095200_research_builder_contacts.md) left it, with one change made the same way in both.

| Change | What it does |
|---|---|
| `carries` in `mine` | Each permit says whether it carries its value. Of the permits of one key, in one city, at one `address_key`, that declare the same value, the newest by its day carries. The lowest id breaks a tie. A blank and a zero carry nothing. |
| `declared` | The sum of `declared_value` over the permits that carry, where it was the sum over every permit. |

## What stays

- **The names, the arguments and the shapes.** The client on `main` reads the new sums with no change, and the types need no regen.
- **`permits`, `open`, `last_permit_on`, the plumber, our bids and the mark**, column for column.
- **`declared_permits`** still counts every permit that declares some. A name whose permits declare nothing still reads 0, and the client still says *none declared* in place of a share.
- **A permit with no `address_key` stands alone.** Two such permits at one value are two sums: nothing says they are one job.
- **Two values at one address are two sums.** A job whose value was raised between its application and its permit adds both, as before.
- **One address in two cities is two jobs.** The group holds the city.

## What a reader should know

- **The lines of a key still add up to its row.** Both functions take the rule word for word, so the dollars sit on the line the carrying permit was filed under.
- **A line can hold a count and no dollars.** A person whose one permit does not carry reads `declared` null beside `declared_permits` 1. The People side draws no dollars for a null.
- **A change to one function's `mine` is a change to the other's.** The bed fails when the two stop adding up.
- **A name's dollars can only fall.** Its share can rise or fall, since every other name's dollars fall too.
- **Since [`20261208043200`](./20261208043200_research_builders_site_dollars_once.md) the carriers of this rule fold once more**, across a site's buildings and units filed on one day.

## Safety

- `SET lock_timeout = '3s'` first. Two `CREATE OR REPLACE FUNCTION`, two comments, and each function's revoke and grant said again. No lock on a table.
- Idempotent: a second run changes nothing.
- Both stay `LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public`. The caller's own row policies still decide what is counted.
- One window function more over the permits `mine` already reads. No new join and no new index.
- No client change rides with it. Until the push, Builders reads the old sums. After it, the same screens read the new ones on their next load.

## Tested

`supabase/tests/permit_skim` (`npm run test:pg:permit-skim`, the SQL beds workflow). The bed applies the two older files a second time and then this one twice, so the probe reads the functions prod runs.

- One job filed in three permits at one value counts once. A fourth permit at the address with another value counts. So do a job next door at the same value and two permits with no address.
- All seven still count as permits that declare some.
- The dollars sit on the line of the newest of the three, and on the lower id of two filed the same day. A line whose one permit does not carry holds no dollars.
- The lines add up to the row, in dollars and in the count.
- Asked for with every other city of the bed, the job still counts once.
- Every sum the bed held before is unchanged: no earlier fixture has two permits of one name at one address and one value.

## Applied

Pushed on 2026-12-07 at 20:36 UTC with `bash scripts/db-push.sh` from the main clone at `312abc1dc0`, after #11042 merged at 20:36 UTC. The push carried this file and no other.

Read back: `npm run check:migration-drift` read 1572 local files and 1572 remote versions, fully applied. The two reads keep their shapes, so the generated types did not change.

Not read back: a figure on the live list. That look is the walker's, and the fragment for v2.9495 says how to make it.
