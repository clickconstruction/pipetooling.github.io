# 20261209234500_takeoff_tool_beat.sql (2026-12-09, v2.9633)

The takeoff tool's time as seen time ([v2.9633](../recent-features/v2.9633.md), punch list #475, `to-dos/bid-hours-split.md`, the owner's ask of 2026-12-09, pick 6). The app sees a bid only while it is open on its own Bids page. Time in the takeoff tool, CountTooling, was quiet time here. This is the database half of the door that takes that time in.

**Not applied yet.** It owes prod one `supabase db push` after its PR merges, the function `takeoff-beat` one deploy, and `dev-mcp` one deploy for its catalog.

## What it changes

One new function. No table changes and no row is written, so no fence is added.

- **`bump_takeoff_tool_activity(p_ct_user uuid, p_tokens text[], p_seconds integer DEFAULT 60) RETURNS text`**: adds up to 60 seconds to a person's five-minute bucket in `user_bid_activity`, under the tab `counttooling`.
  - The person is the one whose `users.counttooling_user_id` is `p_ct_user`.
  - The bid is the one that holds one of `p_tokens`: `bid_count_sources.token`, the `t=<uuid>` of a view link, and after that the older link on the bid itself (`bids.count_tooling_plans_link`, `bids.count_tooling_link`).
  - A project on two bids counts for the bid whose counts were copied last.
  - It answers `counted`, or why not in a word: `no person linked`, `no bid holds this project`, `this person is not counted`, `nothing to count`, `these five minutes are full`, `not counted`.
  - It never raises.

## What a reader should know

- **Only the service role may call it.** `PUBLIC`, `anon` and `authenticated` hold no grant. The edge function `takeoff-beat` calls it after it has checked the bridge secret. No signed-in person writes time through it, their own or another's.
- **The same people are left out as on the Bids page**: a digital twin, a person in training mode and an archived person.
- **A day gains no more than the time that passed in it.** A call adds 60 seconds at most, always to the bucket of now. A person's seen time in one bucket stops at 300 seconds over every bid and every tab, so a beat that does not fit is cut and the next answers `these five minutes are full`.
- **No past day is written.** The function takes no time of its own choosing.
- **Two beats for one person wait their turn** (an advisory lock for the transaction), so two at once cannot both read the same room.
- **Only a token shaped like a uuid is read**, and at most twenty of them.
- **Time before a bid holds the project's link is not counted.** The first copy of the counts into a bid is what ties the project to it.
- **Nothing calls it until the takeoff tool sends its beat.** That half lives in the other repository.

## Tests

`supabase/tests/bid_day/20_scenario.sql`, section 1b, through `scripts/pgtest-bid-day.sh` (`npm run test:pg:bid-day`).
