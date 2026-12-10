# 20261210062000_clock_in_away_answer.sql (2026-12-10, v2.9659)

What a clock in away from the job keeps ([v2.9659](../recent-features/v2.9659.md), punch list #504, PR 2a).

## Why

A clock in keeps the phone's place, and nothing measured it against the job. A clock in from the supply house read as on site. The owner's picks of 2026-12-08: a person who clocks in away from the job is asked one question with four answers, and the answer rides with the press. The person's yes of 2026-12-10 added that a place is held against the job only when it is sure enough, so the phone's own error is kept beside the place.

## What it adds

Three nullable columns on `clock_sessions`, and one check.

- **`clock_in_away_answer`** (`text`): what the person tapped when asked where they are. One of `supply_house`, `shop`, `on_my_way` and `elsewhere` (`clock_sessions_clock_in_away_answer_check`). Null on the lot, when the place was never measured, and when the question was closed with no answer.
- **`clock_in_accuracy_m`** (`numeric`): the phone's own error for the clock-in place, in meters. Null when the phone gave none, for a place guessed from the network, and for every press before this column.
- **`arrived_accuracy_m`** (`numeric`): the same for the **I'm here** place.

## What a reader should know

- **Safe for the client already live, both ways.** The columns are new and nullable, and the live client names none of them. The client that writes them (PR 2b, v2.9658) merged after this was pushed, and saves the place without the accuracy when the database does not know the column.
- **Applied.** Pushed 2026-12-10. The dev seat's ledger, read the same day, holds `20261210062000` among 1598 applied versions, against 1598 files on main, and the types after it are on main (#11255).
- **It keeps no new place.** Where a person was is in the columns the clock has always written. These three say what the person answered and how sure the place is. Nobody is followed between presses.
- **No policy changes.** A person writes these on their own session by the rule that already lets the clock patch the place after the press. Whoever reads the session reads them.
- **`clock_sessions` is busy.** A column with no default is added without a rewrite. The check is added `NOT VALID` and validated in a second statement, so the table is not scanned under the lock that adds it. With `lock_timeout` the file fails fast when a query holds the table, and is pushed again in a quieter moment.
- **Idempotent.** `ADD COLUMN IF NOT EXISTS`, and the check is added only when it is missing. Validating a check that is already valid does nothing.
- **Clock out has no accuracy column.** A clock out is never held against the job.

## Undo

```sql
SET lock_timeout = '3s';
ALTER TABLE public.clock_sessions
  DROP CONSTRAINT IF EXISTS clock_sessions_clock_in_away_answer_check,
  DROP COLUMN IF EXISTS clock_in_away_answer,
  DROP COLUMN IF EXISTS clock_in_accuracy_m,
  DROP COLUMN IF EXISTS arrived_accuracy_m;
```

Run it only after the client that reads them is off the page: a read that names a dropped column is refused.
