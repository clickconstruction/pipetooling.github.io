-- The job a bid became, for the Bid Board (20261129052954, punch list #306, PR 6): bid_board_job_doors answers
-- whoever reads the bid with its job's id, number, Drive folder link and photo count, and nobody else with anything.
-- Since 20261129155812 (findings 501 and 502) the number is two columns, the HCP number and the Click number.
-- Here, with made-up bids and jobs: an estimator and the office read each bid's newest job with its facts; a primary
-- reads the job of the bid they manage and no other; a primary on no bid, a subcontractor, a superintendent, a
-- helper and nobody signed in read none; a digital twin reads its own bid's job; for every one of them the doors
-- are exactly the bids they read that have a job; an estimator still reads no jobs_ledger row; the view read
-- straight answers the same; a condition a caller adds is never tried on a row past the gate; the signed-out role is
-- refused the view and the function; and the mutant, the gate opened inside a savepoint, where a subcontractor then
-- reads every job. Fixtures made as postgres; the reads run as signed-in users, inside one transaction that rolls
-- back. Raises on the first failed assertion; ends with "bid_board_job_doors PASSED".
-- See scripts/pgtest-bid-board-job-doors.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

-- Dee is a dev, Ann an assistant, Eve an estimator, Pat a primary who manages bid A, Quinn a primary on no bid,
-- Sam a subcontractor, Sue a superintendent, Hal a helper, Tom an estimator twin with bid T, Mo the master.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000306da001', 'dee@jobdoors.test'),
  ('00000000-0000-0000-0000-0000306da002', 'ann@jobdoors.test'),
  ('00000000-0000-0000-0000-0000306da003', 'eve@jobdoors.test'),
  ('00000000-0000-0000-0000-0000306da004', 'pat@jobdoors.test'),
  ('00000000-0000-0000-0000-0000306da005', 'quinn@jobdoors.test'),
  ('00000000-0000-0000-0000-0000306da006', 'sam@jobdoors.test'),
  ('00000000-0000-0000-0000-0000306da007', 'sue@jobdoors.test'),
  ('00000000-0000-0000-0000-0000306da008', 'hal@jobdoors.test'),
  ('00000000-0000-0000-0000-0000306da009', 'tom@jobdoors.test'),
  ('00000000-0000-0000-0000-0000306da010', 'mo@jobdoors.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin) VALUES
  ('00000000-0000-0000-0000-0000306da001', 'dee@jobdoors.test', 'Dee Dev', 'dev', false, false),
  ('00000000-0000-0000-0000-0000306da002', 'ann@jobdoors.test', 'Ann Assistant', 'assistant', false, false),
  ('00000000-0000-0000-0000-0000306da003', 'eve@jobdoors.test', 'Eve Estimator', 'estimator', false, false),
  ('00000000-0000-0000-0000-0000306da004', 'pat@jobdoors.test', 'Pat Primary', 'primary', false, false),
  ('00000000-0000-0000-0000-0000306da005', 'quinn@jobdoors.test', 'Quinn Primary', 'primary', false, false),
  ('00000000-0000-0000-0000-0000306da006', 'sam@jobdoors.test', 'Sam Sub', 'subcontractor', false, false),
  ('00000000-0000-0000-0000-0000306da007', 'sue@jobdoors.test', 'Sue Super', 'superintendent', false, false),
  ('00000000-0000-0000-0000-0000306da008', 'hal@jobdoors.test', 'Hal Helper', 'helpers', false, false),
  ('00000000-0000-0000-0000-0000306da009', 'tom@jobdoors.test', 'Tom Twin', 'estimator', false, true),
  ('00000000-0000-0000-0000-0000306da010', 'mo@jobdoors.test', 'Mo Master', 'master_technician', false, false)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;
INSERT INTO public.service_types (id, name) VALUES ('00000000-0000-0000-0000-0000306df001', 'Job Doors Bed Work');
-- Bid A: Eve made it, Pat manages it, and it opened two jobs. Bid B: Eve's alone, one job with no folder.
-- Bid C: Eve's, no job. Bid T: the twin's own, one job.
-- The numbers (20261129155812): A's jobs have an HCP number alone, B's has both, and T's, made in the app, has a
-- Click number and no HCP number.
INSERT INTO public.bids (id, created_by, account_manager_id, service_type_id, project_name) VALUES
  ('00000000-0000-0000-0000-0000306db00a', '00000000-0000-0000-0000-0000306da003', '00000000-0000-0000-0000-0000306da004', '00000000-0000-0000-0000-0000306df001', 'Job doors bed A'),
  ('00000000-0000-0000-0000-0000306db00b', '00000000-0000-0000-0000-0000306da003', NULL, '00000000-0000-0000-0000-0000306df001', 'Job doors bed B'),
  ('00000000-0000-0000-0000-0000306db00c', '00000000-0000-0000-0000-0000306da003', NULL, '00000000-0000-0000-0000-0000306df001', 'Job doors bed C'),
  ('00000000-0000-0000-0000-0000306db00d', '00000000-0000-0000-0000-0000306da009', NULL, '00000000-0000-0000-0000-0000306df001', 'Job doors bed T');
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, hcp_number, click_number, job_name, customer_name, bill_to_party, revenue, payments_made, status, bid_id, google_drive_link, created_at) VALUES
  ('00000000-0000-0000-0000-0000306dc0a1', '00000000-0000-0000-0000-0000306da010', '00000000-0000-0000-0000-0000306df001', '9101', '', 'Job doors A, the first', 'Quarry Road Storage', 'gc', 1000, 0, 'waiting', '00000000-0000-0000-0000-0000306db00a', 'https://drive.google.com/drive/folders/JobDoorsBedFolderA1', '2026-11-01 12:00+00'),
  ('00000000-0000-0000-0000-0000306dc0a2', '00000000-0000-0000-0000-0000306da010', '00000000-0000-0000-0000-0000306df001', '9102', '', 'Job doors A, the second', 'Quarry Road Storage', 'gc', 2000, 0, 'waiting', '00000000-0000-0000-0000-0000306db00a', 'https://drive.google.com/drive/folders/JobDoorsBedFolderA2', '2026-11-02 12:00+00'),
  ('00000000-0000-0000-0000-0000306dc0b1', '00000000-0000-0000-0000-0000306da010', '00000000-0000-0000-0000-0000306df001', '9201', '5201', 'Job doors B', 'Alder Lane Pump House', 'gc', 3000, 0, 'waiting', '00000000-0000-0000-0000-0000306db00b', NULL, '2026-11-03 12:00+00'),
  ('00000000-0000-0000-0000-0000306dc0d1', '00000000-0000-0000-0000-0000306da010', '00000000-0000-0000-0000-0000306df001', '', '5301', 'Job doors T', 'Cedar Bend Shop', 'gc', 4000, 0, 'waiting', '00000000-0000-0000-0000-0000306db00d', NULL, '2026-11-04 12:00+00'),
  ('00000000-0000-0000-0000-0000306dc0e1', '00000000-0000-0000-0000-0000306da010', '00000000-0000-0000-0000-0000306df001', '9401', '', 'Job doors, from no bid', 'Cedar Bend Shop', 'gc', 5000, 0, 'waiting', NULL, NULL, '2026-11-05 12:00+00');
-- Photos: two added and one not yet added on A's newest job, and one added on A's first job, which is not the door.
INSERT INTO public.job_photo_notes (id, job_id, by_user_id, by_name, added_at) VALUES
  ('00000000-0000-0000-0000-0000306de001', '00000000-0000-0000-0000-0000306dc0a2', '00000000-0000-0000-0000-0000306da002', 'Ann Assistant', now()),
  ('00000000-0000-0000-0000-0000306de002', '00000000-0000-0000-0000-0000306dc0a2', '00000000-0000-0000-0000-0000306da002', 'Ann Assistant', now()),
  ('00000000-0000-0000-0000-0000306de003', '00000000-0000-0000-0000-0000306dc0a2', '00000000-0000-0000-0000-0000306da002', 'Ann Assistant', NULL),
  ('00000000-0000-0000-0000-0000306de004', '00000000-0000-0000-0000-0000306dc0a1', '00000000-0000-0000-0000-0000306da002', 'Ann Assistant', now());

CREATE SCHEMA bjd;
CREATE FUNCTION bjd.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION bjd.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', CASE WHEN p_user IS NULL THEN '{}' ELSE json_build_object('sub', p_user, 'role', 'authenticated')::text END, true);
  PERFORM set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
-- How a statement is answered: its SQLSTATE when refused, else the rows it touched.
CREATE FUNCTION bjd.answer(stmt text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  n bigint;
BEGIN
  BEGIN
    EXECUTE stmt;
    GET DIAGNOSTICS n = ROW_COUNT;
  EXCEPTION WHEN OTHERS THEN
    RETURN SQLSTATE;
  END;
  RETURN 'allowed, ' || n || ' row(s)';
END $$;
-- The bed's bids, by their last letter.
CREATE FUNCTION bjd.bed_bids() RETURNS uuid[] LANGUAGE sql IMMUTABLE AS $$
  SELECT ARRAY['00000000-0000-0000-0000-0000306db00a', '00000000-0000-0000-0000-0000306db00b', '00000000-0000-0000-0000-0000306db00c', '00000000-0000-0000-0000-0000306db00d']::uuid[]
$$;
-- The doors as the signed-in person reads them through the board's function: "a 9102 FolderA2 2; b 9201 - 0", or "none".
CREATE FUNCTION bjd.doors() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce((
    SELECT string_agg(right(d.bid_id::text, 1) || ' ' || d.hcp_number || ' ' || coalesce(right(d.drive_link, 8), '-') || ' ' || d.photo_count, '; ' ORDER BY d.bid_id)
    FROM public.bid_board_job_doors(bjd.bed_bids()) d), 'none')
$$;
-- Each door's two numbers, HCP then Click, as the function answers them: "a 9102/; b 9201/5201; d /5301".
CREATE FUNCTION bjd.numbers() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce((
    SELECT string_agg(right(d.bid_id::text, 1) || ' ' || d.hcp_number || '/' || d.click_number, '; ' ORDER BY d.bid_id)
    FROM public.bid_board_job_doors(bjd.bed_bids()) d), 'none')
$$;
-- The bids the doors answer for, and the bed's bids with a job that the signed-in person reads: the two must match.
CREATE FUNCTION bjd.door_bids() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce((SELECT string_agg(right(d.bid_id::text, 1), '' ORDER BY d.bid_id) FROM public.bid_board_job_doors(bjd.bed_bids()) d), '')
$$;
CREATE FUNCTION bjd.read_bids_with_a_job() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce((
    SELECT string_agg(right(b.id::text, 1), '' ORDER BY b.id) FROM public.bids b
    WHERE b.id = ANY (bjd.bed_bids()) AND right(b.id::text, 1) IN ('a', 'b', 'd')), '')
$$;
-- A condition a caller might add, which counts each row it is shown.
CREATE SEQUENCE bjd.shown;
CREATE FUNCTION bjd.peek(t text) RETURNS boolean LANGUAGE plpgsql VOLATILE COST 0.0001 AS $$
BEGIN
  PERFORM nextval('bjd.shown');
  RETURN true;
END $$;
GRANT USAGE ON SCHEMA bjd TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA bjd TO anon, authenticated, service_role;
GRANT USAGE, SELECT ON SEQUENCE bjd.shown TO anon, authenticated, service_role;

SET LOCAL ROLE authenticated;

SELECT bjd.as_user('00000000-0000-0000-0000-0000306da003');
SELECT bjd.same('Eve, an estimator, reads the newest job of A with its folder and its two added photos, and B''s with no folder', (SELECT string_agg(x, '; ') FROM unnest(string_to_array(bjd.doors(), '; ')) x WHERE x LIKE 'a %' OR x LIKE 'b %'), 'a 9102 FolderA2 2; b 9201 - 0');
SELECT bjd.same('... each with its HCP number and its Click number, as the job has them', (SELECT string_agg(x, '; ') FROM unnest(string_to_array(bjd.numbers(), '; ')) x WHERE x LIKE 'a %' OR x LIKE 'b %'), 'a 9102/; b 9201/5201');
SELECT bjd.same('... a bid with no job has no door', (bjd.doors() LIKE '%c %')::text, 'false');
SELECT bjd.same('... her doors are the bids she reads that have a job', bjd.door_bids(), bjd.read_bids_with_a_job());
SELECT bjd.same('... and she still reads no jobs_ledger row', (SELECT count(*)::text FROM public.jobs_ledger WHERE bid_id = ANY (bjd.bed_bids())), '0');
SELECT bjd.same('... the view read straight answers the same bids', (SELECT coalesce(string_agg(right(d.bid_id::text, 1), '' ORDER BY d.bid_id), '') FROM public.bid_job_doors d WHERE d.bid_id = ANY (bjd.bed_bids())), bjd.door_bids());

SELECT bjd.as_user('00000000-0000-0000-0000-0000306da002');
SELECT bjd.same('Ann, the office, reads A and B', (SELECT string_agg(x, '; ') FROM unnest(string_to_array(bjd.doors(), '; ')) x WHERE x LIKE 'a %' OR x LIKE 'b %'), 'a 9102 FolderA2 2; b 9201 - 0');
SELECT bjd.same('... her doors are the bids she reads that have a job', bjd.door_bids(), bjd.read_bids_with_a_job());
SELECT bjd.as_user('00000000-0000-0000-0000-0000306da001');
SELECT bjd.same('Dee, a dev, reads every door of the bed', bjd.doors(), 'a 9102 FolderA2 2; b 9201 - 0; d  - 0');
SELECT bjd.same('... and a job made in the app, with no HCP number, is named by its Click number', bjd.numbers(), 'a 9102/; b 9201/5201; d /5301');
SELECT bjd.same('... the view read straight answers the same Click number', (SELECT d.click_number FROM public.bid_job_doors d WHERE d.bid_id = '00000000-0000-0000-0000-0000306db00d'), '5301');

SELECT bjd.as_user('00000000-0000-0000-0000-0000306da004');
SELECT bjd.same('Pat, a primary who manages A, reads A''s job and no other', bjd.doors(), 'a 9102 FolderA2 2');
SELECT bjd.as_user('00000000-0000-0000-0000-0000306da005');
SELECT bjd.same('Quinn, a primary on no bid, reads none', bjd.doors(), 'none');
SELECT bjd.as_user('00000000-0000-0000-0000-0000306da006');
SELECT bjd.same('Sam, a subcontractor, reads none', bjd.doors(), 'none');
SELECT bjd.same('... and none from the view read straight', (SELECT count(*)::text FROM public.bid_job_doors), '0');
SELECT bjd.same('... and a condition he adds is shown no row', (SELECT count(*)::text FROM public.bid_job_doors d WHERE bjd.peek(d.drive_link)), '0');
RESET ROLE;
SELECT bjd.same('... the condition was never tried on a row past the gate', (SELECT is_called::text FROM bjd.shown), 'false');
SET LOCAL ROLE authenticated;
SELECT bjd.as_user('00000000-0000-0000-0000-0000306da007');
SELECT bjd.same('Sue, a superintendent, reads none', bjd.doors(), 'none');
SELECT bjd.as_user('00000000-0000-0000-0000-0000306da008');
SELECT bjd.same('Hal, a helper, reads none', bjd.doors(), 'none');
SELECT bjd.as_user(NULL);
SELECT bjd.same('nobody signed in reads none', bjd.doors(), 'none');

SELECT bjd.as_user('00000000-0000-0000-0000-0000306da009');
SELECT bjd.same('Tom, a twin, reads his own bid''s job', (bjd.doors() LIKE '%d  - 0%')::text, 'true');
SELECT bjd.same('... by its Click number', (bjd.numbers() LIKE '%d /5301%')::text, 'true');
SELECT bjd.same('... his doors are the bids he reads that have a job', bjd.door_bids(), bjd.read_bids_with_a_job());

-- The signed-out role is given neither the view nor the function.
RESET ROLE;
SET LOCAL ROLE anon;
SELECT bjd.same('anon is refused the view', bjd.answer('SELECT 1 FROM public.bid_job_doors'), '42501');
SELECT bjd.same('anon is refused the function', bjd.answer('SELECT 1 FROM public.bid_board_job_doors(bjd.bed_bids())'), '42501');
RESET ROLE;

-- The mutant: with the gate opened, a subcontractor reads every job a bid became. So the gate is what holds.
SAVEPOINT gate_opened;
CREATE OR REPLACE FUNCTION public.caller_reads_bid(p_bid_id uuid) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = public AS $$
BEGIN
  RETURN true;
END $$;
SET LOCAL ROLE authenticated;
SELECT bjd.as_user('00000000-0000-0000-0000-0000306da006');
SELECT bjd.same('the mutant: with the gate opened, Sam reads every door', bjd.doors(), 'a 9102 FolderA2 2; b 9201 - 0; d  - 0');
RESET ROLE;
ROLLBACK TO SAVEPOINT gate_opened;
SET LOCAL ROLE authenticated;
SELECT bjd.as_user('00000000-0000-0000-0000-0000306da006');
SELECT bjd.same('... and with the gate back, none', bjd.doors(), 'none');

RESET ROLE;
DO $$ BEGIN RAISE NOTICE 'bid_board_job_doors PASSED'; END $$;
ROLLBACK;
