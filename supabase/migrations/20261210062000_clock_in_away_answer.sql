SET lock_timeout = '3s';

-- Punch list #504, PR 2a: what a clock in away from the job keeps.
--
-- A clock in keeps the phone's place (clock_in_lat, clock_in_lng and where the place came from). Nothing measured
-- it against the job, so a clock in from the supply house read as on site. The owner's picks of 2026-12-08, and the
-- person's yes of 2026-12-10 to the eight calls found in the code: a person who clocks in away from the job is asked
-- one question with four answers, the answer rides with the press, and a place is held against the job only when it
-- is sure enough.
--
-- What this file makes, all on clock_sessions:
--   1. clock_in_away_answer: what the person said when asked where they are. One of four words, or null when the
--      press was on the lot, was never measured, or the person closed the question without an answer.
--   2. clock_in_accuracy_m and arrived_accuracy_m: the phone's own error for the place it gave at clock in and at
--      I'm here, in meters. A place whose error is wider than the lot's reach is not held against the job.
--
-- What it does not do. It keeps no new place: where a person was is in the columns the clock has always written.
-- Nobody is followed between presses. It changes no policy: a person writes these on their own session by the same
-- rule that lets the clock patch the place after the press, and whoever reads the session reads them.
--
-- Safe for the client already live, both ways: the three columns are new and nullable, and the live client names
-- none of them. A column with no default is added without a rewrite. The check is added NOT VALID and validated
-- after, so the table is not scanned under the lock that adds it. clock_sessions is busy: with lock_timeout this
-- file fails fast when a query holds the table, and is pushed again in a quieter moment.
-- Idempotent: IF NOT EXISTS, and the check is added only when it is missing.
-- Doc: docs/migrations/20261210062000_clock_in_away_answer.md.

ALTER TABLE public.clock_sessions
  ADD COLUMN IF NOT EXISTS clock_in_away_answer text,
  ADD COLUMN IF NOT EXISTS clock_in_accuracy_m numeric,
  ADD COLUMN IF NOT EXISTS arrived_accuracy_m numeric;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'clock_sessions_clock_in_away_answer_check' AND conrelid = 'public.clock_sessions'::regclass
  ) THEN
    ALTER TABLE public.clock_sessions
      ADD CONSTRAINT clock_sessions_clock_in_away_answer_check
      CHECK (clock_in_away_answer IS NULL OR clock_in_away_answer IN ('supply_house', 'shop', 'on_my_way', 'elsewhere'))
      NOT VALID;
  END IF;
END
$$;

ALTER TABLE public.clock_sessions VALIDATE CONSTRAINT clock_sessions_clock_in_away_answer_check;

COMMENT ON COLUMN public.clock_sessions.clock_in_away_answer IS
  'What the person said when a clock in away from the job asked where they are: supply_house | shop | on_my_way | elsewhere. Null on the lot, when the place was never measured, or when the question was closed unanswered.';
COMMENT ON COLUMN public.clock_sessions.clock_in_accuracy_m IS
  'The phone''s own error for the clock-in place, in meters. Null when the phone gave none, for a place guessed from the network, and for every press before this column.';
COMMENT ON COLUMN public.clock_sessions.arrived_accuracy_m IS
  'The phone''s own error for the I''m here place, in meters, like clock_in_accuracy_m.';
