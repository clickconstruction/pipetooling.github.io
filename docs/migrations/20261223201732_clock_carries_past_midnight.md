# 20261223201732_clock_carries_past_midnight.sql (2026-12-23, v2.9869)

The clock carries past midnight for the people the office says work across it, and the nightly close is the scheduler's alone.

## Why

Every night at 11:59 PM Central the pg_cron job `auto-clock-out-eod` runs `auto_clock_out_eod_if_due()`, which calls `auto_clock_out_open_sessions_eod()`. That closes every open clock session on the last microsecond of its work date. It is right for a clock someone forgot. It is wrong for a person still at work: their page keeps showing the clock running, a **Clock out** after midnight is refused with *The office closed that session at 11:59 PM*, and the minutes until they clock in again are on no session. In the 90 days before this file, ten sessions were closed that way, and in most of them the person clocked in again within the hour.

A session that stays open across midnight was not an answer. Hours are counted on the session's work date and the pay week is read from it, the Hours grid draws a session open on an earlier day as *left open* with no time, and the Team board and Who's where stop a session at the end of its day. So a session still never crosses midnight. The close is left as it is, and a second step opens a new session at 12:00 AM.

## What it adds

- **`users.clock_carries_past_midnight`** (`boolean NOT NULL DEFAULT false`): the switch. Off for everyone.
- **`clock_sessions.carried_from_session_id`** (`uuid`, null on every session a person punched or typed): on a session the carry opened, the session it follows. A foreign key to `clock_sessions(id)` with `ON DELETE SET NULL`, and a unique partial index (`idx_clock_sessions_carried_from`), so a session is carried once at most.
- **`carry_clock_sessions_past_midnight()`** (definer, returns the count it opened): for each person whose switch is on and who is not archived, it finds the session of yesterday whose `clocked_out_at` is the closer's own stamp and opens a session at 12:00 AM today with the same job or bid and the same note, origin `user_punch`, marked with the session it follows.
- **`auto_clock_out_eod_if_due()`** now also calls the carry in the five minutes after midnight. The close at 23:59 is word for word what it was.
- **`users_guard_privileged_columns()`** learns the switch: a dev, a master, an assistant or a controller changes it, never on their own row but a dev. The trigger's column list names the new column.

## What a reader should know

- **What is not carried.** A session that was itself carried, so a forgotten clock out costs one more day and never runs on. A person who is on the clock again or has clocked in since midnight. A session clocked out by hand at any time, 11:59 PM included: the closer's stamp is the last microsecond of the day, which no press makes. A salary schedule session, a quick add, a rejected or revoked session, an archived person.
- **A second run makes nothing.** The carry runs on up to five ticks a night, so a tick the scheduler skips does not lose the night. Each run skips a session that already has its carry, and the unique index holds the same rule.
- **One refusal does not stop the rest.** Each session is opened in its own block. A session the database refuses, on a job that takes no hours any more for one, is left closed at 11:59 PM as it is today, with a warning in the log.
- **The close and the carry are no longer callable by a signed-in person.** The baseline left `EXECUTE` on `auto_clock_out_open_sessions_eod()` and `auto_clock_out_eod_if_due()` with `authenticated`. Only the scheduler has a reason to run them. This file revokes `EXECUTE` from `PUBLIC`, `anon` and `authenticated` on all three and grants it to `service_role`. pg_cron runs as `postgres` and needs no grant. The client calls none of them.
- **Safe for the client already live.** The columns are new, the switch is off for everyone, and with it off the night runs as before. The client that reads them answers a database without the columns by drawing no switch and no chip.
- **Locks.** `users` takes a column with a constant default, which rewrites nothing, and its guard trigger is dropped and made again. `clock_sessions` takes a nullable column, a foreign key added `NOT VALID` and validated in a second statement, and a partial index over rows that do not exist yet. With `lock_timeout` the file fails fast when a query holds a table, and is pushed again in a quieter moment.
- **Idempotent.** `ADD COLUMN IF NOT EXISTS`, the constraint added only when missing, `CREATE UNIQUE INDEX IF NOT EXISTS`, `CREATE OR REPLACE`, `DROP TRIGGER IF EXISTS`. The bed applies it twice.
- **Tested by** `npm run test:pg:clock-carry` (`supabase/tests/clock_carry/`).
- **Turning it on for a person** is a press on their desk, **Hours & approvals** → **Past midnight**, not a migration.

## Undo

```sql
SET lock_timeout = '3s';
-- The night as it was. The grants are left revoked: nobody signed in should run the close.
CREATE OR REPLACE FUNCTION public.auto_clock_out_eod_if_due()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_hour integer;
  v_minute integer;
BEGIN
  v_hour := EXTRACT(HOUR FROM (clock_timestamp() AT TIME ZONE 'America/Chicago'))::integer;
  v_minute := EXTRACT(MINUTE FROM (clock_timestamp() AT TIME ZONE 'America/Chicago'))::integer;
  IF v_hour = 23 AND v_minute = 59 THEN
    PERFORM public.auto_clock_out_open_sessions_eod();
  END IF;
END;
$$;
DROP FUNCTION IF EXISTS public.carry_clock_sessions_past_midnight();
```

That stops the carry and keeps every session it opened. Turning the switch off for each person does the same with no SQL. The two columns stay: a read that names a dropped column is refused, and the sessions the carry opened keep their mark.

**Applied** to prod by 2026-12-26: `npm run check:migration-drift` read 1,635 local files against 1,635 remote versions, fully applied, this version among them (run in the docs pass after #11485); types regenerated in #11502.
