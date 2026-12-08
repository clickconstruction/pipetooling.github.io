-- A *removed from crew* Activity line carries the time of the removal (v2.9511, run 27's mend D1, migration
-- *_crew_removed_carries_its_time). The probe: a person added to a job's crew months ago leaves an *added to crew*
-- line dated the day of the add; taking them off writes a *removed from crew* line dated now, never the day of the
-- add; adding them again writes a second add at its own time; and deleting the whole job still writes no line and
-- raises nothing (the guard of 20260619120000). Fixtures are written as postgres; everything rolls back. Raises on
-- the first failed assertion; ends with "crew_removed_time PASSED".
-- See scripts/pgtest-crew-removed-time.sh. Never against prod. Every name is made up.
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000009511a1', 'mo@crewtime.test'),
  ('00000000-0000-0000-0000-0000009511a2', 'sam@crewtime.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin) VALUES
  ('00000000-0000-0000-0000-0000009511a1', 'mo@crewtime.test', 'Crew Mo', 'master_technician', false, false),
  ('00000000-0000-0000-0000-0000009511a2', 'sam@crewtime.test', 'Crew Sam', 'helpers', false, false)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;
INSERT INTO public.service_types (id, name) VALUES ('00000000-0000-0000-0000-0000009511b1', 'Crew Time Plumbing');
INSERT INTO public.customers (id, master_user_id, name) VALUES ('00000000-0000-0000-0000-0000009511c1', '00000000-0000-0000-0000-0000009511a1', 'ZZ Test Crew Time');
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, hcp_number, job_name, customer_name, customer_id, bill_to_party, revenue, payments_made, status) VALUES
  ('00000000-0000-0000-0000-0000009511f1', '00000000-0000-0000-0000-0000009511a1', '00000000-0000-0000-0000-0000009511b1', '951101', 'ZZ Test crew time', 'ZZ Test Crew Time', '00000000-0000-0000-0000-0000009511c1', 'customer', 0, 0, 'working');

CREATE SCHEMA ct;
CREATE FUNCTION ct.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION ct.lines(p_type text) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(e.summary || ' @ ' || (CASE WHEN e.occurred_at = now() THEN 'now' ELSE to_char(e.occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') END), ' | ' ORDER BY e.occurred_at), '(none)')
  FROM public.job_activity_events e
  WHERE e.job_id = '00000000-0000-0000-0000-0000009511f1' AND e.event_type = p_type
$$;

-- Sam joined the crew on June 1.
INSERT INTO public.jobs_ledger_team_members (id, job_id, user_id, created_at) VALUES
  ('00000000-0000-0000-0000-0000009511d1', '00000000-0000-0000-0000-0000009511f1', '00000000-0000-0000-0000-0000009511a2', TIMESTAMPTZ '2026-06-01 15:00:00+00');
SELECT ct.same('an add is dated the day of the add', ct.lines('crew_added'), 'Crew Sam added to crew @ 2026-06-01');
SELECT ct.same('no removal yet', ct.lines('crew_removed'), '(none)');

-- Taken off today. The line was dated June 1, beside the add.
DELETE FROM public.jobs_ledger_team_members WHERE id = '00000000-0000-0000-0000-0000009511d1';
SELECT ct.same('a removal is dated now, not the day of the add', ct.lines('crew_removed'), 'Crew Sam removed from crew @ now');
SELECT ct.same('the add keeps its own day', ct.lines('crew_added'), 'Crew Sam added to crew @ 2026-06-01');

-- Added again with no day given: the row's own created_at, which is now.
INSERT INTO public.jobs_ledger_team_members (id, job_id, user_id) VALUES
  ('00000000-0000-0000-0000-0000009511d2', '00000000-0000-0000-0000-0000009511f1', '00000000-0000-0000-0000-0000009511a2');
SELECT ct.same('a second add is its own line at its own time', ct.lines('crew_added'), 'Crew Sam added to crew @ 2026-06-01 | Crew Sam added to crew @ now');

-- Deleting the whole job cascades to the crew row: no line is written for a job that is gone, and nothing is raised.
DELETE FROM public.jobs_ledger WHERE id = '00000000-0000-0000-0000-0000009511f1';
SELECT ct.same('a deleted job leaves no line behind', (SELECT count(*)::text FROM public.job_activity_events WHERE job_id = '00000000-0000-0000-0000-0000009511f1'), '0');

DO $$ BEGIN RAISE NOTICE 'crew_removed_time PASSED'; END $$;
ROLLBACK;
