SET lock_timeout = '3s';

-- Miles on a contractor's pay stub (punch list #500, to-dos/miles-on-a-pay-stub/README.md, PR 1): the week's report.
--
-- The site says the pay stub carries the miles reported. The app's stub has no miles line, and the person who can
-- report the miles is the one who drove them. This file is where a contractor's own answer for a pay week is kept:
-- the miles they drove for the company, or none.
--
--   contractor_mile_reports   one row a contractor a pay week: the miles reported and the day they were reported.
--                             Zero miles is the answer *No miles this week*. No row means nobody answered, and the
--                             stub then prints *No miles reported*.
--
-- It is a record only (the card's call 1). Nothing that pays a person reads this table, and it holds no rate and no
-- dollar worth (call 3).
--
-- Who writes it: no signed-in user. A contractor answers from the link to their own portal (call 500-7), and the
-- portal's function writes the row with the service role, for the person the link names. So the table has a read
-- policy and no write policy.
--
-- Order on prod: this file first, then the portal's card and the stub's line. Nothing on the live page reads or
-- writes the table, so the push changes nothing a person can see.

CREATE TABLE IF NOT EXISTS public.contractor_mile_reports (
  person_id uuid NOT NULL REFERENCES public.people(id) ON DELETE CASCADE,
  -- The pay week's first day, a Sunday, by the company's day.
  week_start date NOT NULL,
  -- Whole miles driven for the company in the week. Zero says none this week, which is an answer too.
  miles integer NOT NULL,
  none_this_week boolean GENERATED ALWAYS AS (miles = 0) STORED,
  -- The company's day the answer was given (public.app_today()), which the stub prints.
  reported_day date NOT NULL DEFAULT public.app_today(),
  reported_at timestamptz NOT NULL DEFAULT now(),
  -- The link the answer came through, and the address it came from: that the contractor reported it, and not the office.
  link_id uuid REFERENCES public.sub_portal_links(id) ON DELETE SET NULL,
  said_from text,
  CONSTRAINT contractor_mile_reports_week_starts_sunday CHECK (EXTRACT(DOW FROM week_start) = 0),
  CONSTRAINT contractor_mile_reports_miles_in_range CHECK (miles >= 0 AND miles <= 9999),
  PRIMARY KEY (person_id, week_start)
);

COMMENT ON TABLE public.contractor_mile_reports IS
  'Miles on a contractor''s pay stub (punch list #500): a contractor''s own answer for a pay week, the whole miles they drove for the company, where zero means none this week. One row a person a week (the week''s Sunday). A record only: nothing that pays a person reads it, and it holds no rate and no dollar worth. Written by the sub portal''s function with the service role, for the person the link names. Read by a dev and by pay access.';

ALTER TABLE public.contractor_mile_reports ENABLE ROW LEVEL SECURITY;

-- Pay is read by a dev and by pay access (the owner approved for pay, and the controller). An assistant reads no
-- pay, so no miles line either.
DROP POLICY IF EXISTS contractor_mile_reports_select ON public.contractor_mile_reports;
CREATE POLICY contractor_mile_reports_select ON public.contractor_mile_reports
  FOR SELECT TO authenticated
  USING ((SELECT public.is_dev()) OR (SELECT public.has_payroll_access()));

-- No write policy: a signed-in user writes no row. The portal's function writes with the service role.
REVOKE ALL ON TABLE public.contractor_mile_reports FROM anon, authenticated;
GRANT SELECT ON TABLE public.contractor_mile_reports TO authenticated;

-- The fences every new table takes: training mode, a twin's own bids, and a teammate who left.
SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
