# 20261202123544_bid_day_entries_seen.sql (2026-12-02, v2.9160)

Where in the day each bid was seen, kept with the list a person leaves at clock out (punch list #469, `to-dos/bids-on-my-time/README.md`, step 2a). People → Hours is to draw a bar of the day under a session, a block a bid, and to show on each of a day's sessions the bids seen inside its own hours. The kept list held a bid's rough seconds, its tabs and its count of changes, and no times.

## What it changes

Every statement is safe to run twice. It makes no table, so it ends with no fence call.

- **`bid_day_entries.seen`**: a new `jsonb` column, nullable, no default. A JSON list of pairs `[start, seconds]`: the start of a five-minute stretch as seconds since 1970, and the seconds the bid was seen in it, 1 to 300. `NULL` on a row kept before this file, or by a page loaded before it. `[]` when the app saw nothing of the bid, as on one the person added by hand.
- **`bid_day_entries_seen_is_a_short_list`**: a check. The column is `NULL`, or an array of at most 288 pairs, which is a whole day of five minutes.
- **`save_my_bid_day(p_work_date, p_entries)`**: the same function as `20261125223610`, with one more key read from each entry. Everything it refused it still refuses. It is still `SECURITY INVOKER`.

## What the save keeps of `seen`

| Given | Kept |
|---|---|
| No `seen` key on the entry | `NULL`, and on a row already kept the stretches it has stay as they are |
| A pair that is not two numbers | Left out |
| A start outside the company's day being kept | Left out |
| Seconds under 1 | Left out |
| Seconds over 300 | 300 |
| More than 288 pairs | The first 288 by start |

The pairs are kept in order of start.

## Who reads it

Whoever reads the row, which this file does not change: the person, a dev, payroll access and the office. A lead reads none.

On 2026-11-25 the owner picked that the office reads the kept list and not the trace (`user_bid_activity`). A column of times on the kept list is a slice of that trace, for the bids the person kept and no others, handed in by the person at clock out. So he was asked first: asked on 2026-12-02 whether the office may read when in the day each kept bid was in front, and shown the pick *Yes: the times of the kept bids ride with the kept list* beside his answer of 2026-11-25, the owner typed "h3 its pick" in the managing session. That narrows the earlier pick for kept bids alone. The trace itself is read by nobody new.

## The lock

`ADD COLUMN` with no default changes the catalog only and rewrites nothing. The check is added on a small table, and every existing row passes it, since every existing row is `NULL`. The file opens with `SET lock_timeout = '3s'`.

## The order with the client

Either order is safe. The function before this file ignores a key it does not know, so a page that sends `seen` early loses nothing but the stretches. A page loaded before this file sends no `seen`, and the function keeps `NULL` and leaves any stretches already kept.

## Test

`npm run test:pg:bid-day` (`supabase/tests/bid_day/20_scenario.sql`, section 3b): `NULL` before, pairs kept in order, an old page's save does not wipe them, `[]` kept as none, and the check's refusal.

**Applied** to prod by 2026-12-07: `npm run check:migration-drift` read 1,573 local files against 1,573 remote versions, fully applied, this version among them (run in the docs pass after #11028).
