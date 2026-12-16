SET lock_timeout = '3s';

-- v2.9434 — The Scoreboard: our place by month, one row a month (punch list #466, step 4, the table and its
-- writer, before the screen that reads it).
--
-- The Scoreboard's place is counted from a year of plumbing permits, about 27,000 of them, read whole each time
-- the page opens. Two things need a record kept instead of a count made: how our place has moved, since a count
-- can only see as far back as the permits held, and our place on the tab, which is drawn on three other pages
-- and cannot read a year of permits each time. The owner's answer to the card's call 7 (2026-12-02): a place
-- moves against the place a month ago, with one record a month kept.
--
--   scoreboard_months: one row a calendar month, in the company's time zone. `permit-pull` writes the row of the
--   month it runs in each morning, after its feeds are read, so the row always holds the newest morning's count
--   and a finished month keeps the count of its last morning. The count is the one the page opens on and the tab
--   carries: every plumbing permit, twelve months back from the day, all five cities.
--
--     month      the first day of the month
--     as_of      the day the count was made
--     place      our place, first is 1, null when no counted permit named us that morning
--     plumbers   how many plumbers were on the list
--     our_count  our counted permits
--     total      every counted permit
--     places     every plumber's place that morning, by the key the page folds a name on, so the list can say
--                how many places each one moved. Ours is under '::ours'.
--
-- Who may do what. The owner and a dev read it, the people who open the page (is_master_or_dev, the database's
-- side of the page's own gate). Nobody writes it from the app: there is no INSERT, UPDATE or DELETE policy, so
-- every write is the morning pull's, under the service role.
--
-- One table is created, so the four fences close the file. Additive and idempotent. No function, no trigger and
-- no index beyond the key: the table grows by one row a month.

CREATE TABLE IF NOT EXISTS public.scoreboard_months (
  month date PRIMARY KEY CHECK (month = date_trunc('month', month)::date),
  as_of date NOT NULL,
  place integer CHECK (place IS NULL OR place >= 1),
  plumbers integer NOT NULL DEFAULT 0 CHECK (plumbers >= 0),
  our_count integer NOT NULL DEFAULT 0 CHECK (our_count >= 0),
  total integer NOT NULL DEFAULT 0 CHECK (total >= 0),
  places jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(places) = 'object'),
  written_at timestamptz NOT NULL DEFAULT now(),
  -- A row's day sits inside its month, and a place goes with a count of ours.
  CONSTRAINT scoreboard_months_day_in_month CHECK (date_trunc('month', as_of)::date = month),
  CONSTRAINT scoreboard_months_place_has_count CHECK ((place IS NULL) = (our_count = 0))
);

COMMENT ON TABLE public.scoreboard_months IS
  'The Scoreboard (v2.9434, punch list #466 step 4): our place among the plumbers the permits name, one row a calendar month. permit-pull writes the row of the month it runs in each morning, so a finished month keeps the count of its last morning. The count is every plumbing permit, twelve months back from as_of, all five cities, the count the page opens on. Read by the owner and a dev. Written only by permit-pull under the service role.';
COMMENT ON COLUMN public.scoreboard_months.month IS 'The first day of the calendar month, in the company''s time zone.';
COMMENT ON COLUMN public.scoreboard_months.as_of IS 'The day the count was made: the newest morning of the month the pull ran.';
COMMENT ON COLUMN public.scoreboard_months.place IS 'Our place that morning, first is 1. Two plumbers with one count share a place. Null when no counted permit named us.';
COMMENT ON COLUMN public.scoreboard_months.plumbers IS 'How many plumbers were on the list, our row among them when a permit named us.';
COMMENT ON COLUMN public.scoreboard_months.our_count IS 'Our counted permits in the twelve months back from as_of.';
COMMENT ON COLUMN public.scoreboard_months.total IS 'Every counted permit in the twelve months back from as_of.';
COMMENT ON COLUMN public.scoreboard_months.places IS 'Every plumber''s place that morning, as { key: place }. The key is the one the page folds a name on (plumberKey), and ours is ::ours.';

ALTER TABLE public.scoreboard_months ENABLE ROW LEVEL SECURITY;

-- The people who open the page read its record: the owner and a dev.
DROP POLICY IF EXISTS scoreboard_months_select_owner_or_dev ON public.scoreboard_months;
CREATE POLICY scoreboard_months_select_owner_or_dev
  ON public.scoreboard_months FOR SELECT TO authenticated
  USING ((SELECT public.is_master_or_dev()));

REVOKE ALL ON TABLE public.scoreboard_months FROM anon;
REVOKE ALL ON TABLE public.scoreboard_months FROM authenticated;
GRANT SELECT ON TABLE public.scoreboard_months TO authenticated;
GRANT ALL ON TABLE public.scoreboard_months TO service_role;

SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
