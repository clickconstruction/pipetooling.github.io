-- A robot's own copy of a bid is closed while the estimator's bid has not gone out and no run of the copy is scored
-- (punch list #468, step 1, migrations *_robot_copy_seal and *_robot_copy_seal_opens_on_score). Three made-up bids: one not sent, with a robot's copy stamped to it; one sent, with a
-- copy; one not sent, whose copy carries no stamp and is paired by its run alone. Each copy holds a count row, a
-- price and a note. A person of every bid role reads none of the sealed copies' rows and all of the open copy's. A
-- dev reads every row. The robot reads its own copies and not another robot's. Each person's own bid reads as it
-- did, sealed copy or not. The copy opens the moment its bid is sent, and closes again if the date is taken off.
-- A person who reads nothing of a sealed copy can change and delete nothing of it. The array is worked out once a
-- statement, not once a row. Everything rolls back. Raises on the first failed assertion; ends with
-- "robot_copy_seal PASSED". See scripts/pgtest-robot-copy-seal.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA rcs;
CREATE FUNCTION rcs.id(p_tail text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-0000-0000-0000000c05' || p_tail)::uuid $$;
CREATE FUNCTION rcs.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION rcs.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', CASE WHEN p_user IS NULL THEN '{}' ELSE json_build_object('sub', p_user, 'role', 'authenticated')::text END, true);
  PERFORM set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
CREATE FUNCTION rcs.name(p_bid uuid) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p_bid
    WHEN rcs.id('d1') THEN 'hers-unsent' WHEN rcs.id('d2') THEN 'hers-sent' WHEN rcs.id('d3') THEN 'hers-unstamped'
    WHEN rcs.id('c1') THEN 'copy-sealed' WHEN rcs.id('c2') THEN 'copy-open' WHEN rcs.id('c3') THEN 'copy-by-run'
    WHEN rcs.id('c4') THEN 'copy-other-robot' ELSE 'other' END $$;
-- What the signed-in caller reads of the bed's bids, a table at a time: "copy-open, hers-sent, ..." or "none".
CREATE FUNCTION rcs.counts() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(rcs.name(r.bid_id), ', ' ORDER BY rcs.name(r.bid_id)), 'none') FROM public.bids_count_rows r WHERE rcs.name(r.bid_id) <> 'other' $$;
CREATE FUNCTION rcs.prices() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(rcs.name(r.bid_id), ', ' ORDER BY rcs.name(r.bid_id)), 'none') FROM public.bid_pricing_assignments r WHERE rcs.name(r.bid_id) <> 'other' $$;
CREATE FUNCTION rcs.notes() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(rcs.name(r.bid_id), ', ' ORDER BY rcs.name(r.bid_id)), 'none') FROM public.bids_submission_entries r WHERE rcs.name(r.bid_id) <> 'other' $$;
-- All three tables must agree, so one line says what a caller reads.
CREATE FUNCTION rcs.reads() RETURNS text LANGUAGE plpgsql AS $$
DECLARE c text := rcs.counts(); p text := rcs.prices(); n text := rcs.notes();
BEGIN
  IF c IS DISTINCT FROM p OR c IS DISTINCT FROM n THEN RAISE EXCEPTION E'the three tables disagree.\ncounts: %\nprices: %\nnotes: %', c, p, n; END IF;
  RETURN c;
END $$;
GRANT USAGE ON SCHEMA rcs TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA rcs TO authenticated;

INSERT INTO auth.users (id, email) VALUES
  (rcs.id('01'), 'dana@rcs.test'), (rcs.id('02'), 'rosa@rcs.test'), (rcs.id('03'), 'mo@rcs.test'), (rcs.id('04'), 'cora@rcs.test'),
  (rcs.id('05'), 'dee@rcs.test'), (rcs.id('06'), 'pat@rcs.test'), (rcs.id('07'), 'robo@rcs.test'), (rcs.id('08'), 'rex@rcs.test'), (rcs.id('09'), 'hal@rcs.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin) VALUES
  (rcs.id('01'), 'dana@rcs.test', 'Dana Rcs', 'estimator', false, false),
  (rcs.id('02'), 'rosa@rcs.test', 'Rosa Rcs', 'assistant', false, false),
  (rcs.id('03'), 'mo@rcs.test', 'Mo Rcs', 'master_technician', false, false),
  (rcs.id('04'), 'cora@rcs.test', 'Cora Rcs', 'controller', false, false),
  (rcs.id('05'), 'dee@rcs.test', 'Dee Rcs', 'dev', false, false),
  (rcs.id('06'), 'pat@rcs.test', 'Pat Rcs', 'primary', false, false),
  (rcs.id('07'), 'robo@rcs.test', 'Robo Rcs', 'estimator', false, true),
  (rcs.id('08'), 'rex@rcs.test', 'Rex Rcs', 'estimator', false, true),
  (rcs.id('09'), 'hal@rcs.test', 'Hal Rcs', 'helpers', false, false)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;

INSERT INTO public.service_types (id, name) VALUES (rcs.id('31'), 'Rcs Plumbing');
INSERT INTO public.fixture_types (id, service_type_id, name) VALUES (rcs.id('f1'), rcs.id('31'), 'Rcs WC');
INSERT INTO public.price_book_versions (id, name, service_type_id) VALUES (rcs.id('b0'), 'Rcs book', rcs.id('31'));
INSERT INTO public.price_book_entries (id, version_id, fixture_type_id, total_price) VALUES (rcs.id('e0'), rcs.id('b0'), rcs.id('f1'), 900);

-- Her three bids. The primary is the account manager of each, so the primary's own scope lets them in.
INSERT INTO public.bids (id, created_by, estimator_id, account_manager_id, service_type_id, project_name, bid_number, bid_date_sent) VALUES
  (rcs.id('d1'), rcs.id('02'), rcs.id('01'), rcs.id('06'), rcs.id('31'), 'Ridgeway Clinic Rcs', 'R1', NULL),
  (rcs.id('d2'), rcs.id('02'), rcs.id('01'), rcs.id('06'), rcs.id('31'), 'Harbor Lofts Rcs', 'R2', public.app_today() - 3),
  (rcs.id('d3'), rcs.id('02'), rcs.id('01'), rcs.id('06'), rcs.id('31'), 'Mill Street Rcs', 'R3', NULL);
-- The robots' copies. The third carries no stamp: its run alone names the bid it was made from. The fourth is
-- another robot's copy of the first bid's twin, stamped to the unsent bid as well.
INSERT INTO public.bids (id, created_by, estimator_id, account_manager_id, service_type_id, project_name, bid_number, twin_source_bid_id) VALUES
  (rcs.id('c1'), rcs.id('07'), rcs.id('07'), rcs.id('06'), rcs.id('31'), 'ZZ Shadow Ridgeway Clinic Rcs', 'RZ1', rcs.id('d1')),
  (rcs.id('c2'), rcs.id('07'), rcs.id('07'), rcs.id('06'), rcs.id('31'), 'ZZ Shadow Harbor Lofts Rcs', 'RZ2', rcs.id('d2')),
  (rcs.id('c3'), rcs.id('07'), rcs.id('07'), rcs.id('06'), rcs.id('31'), 'ZZ Shadow Mill Street Rcs', 'RZ3', NULL),
  (rcs.id('c4'), rcs.id('08'), rcs.id('08'), rcs.id('06'), rcs.id('31'), 'ZZ Shadow Ridgeway Clinic Rcs 2', 'RZ4', rcs.id('d1'));
INSERT INTO public.twin_shadow_runs (shadow_bid_id, reference_bid_id, twin_user_id, status, locked_total, locked_at) VALUES
  (rcs.id('c1'), rcs.id('d1'), rcs.id('07'), 'locked', 41000, now()),
  (rcs.id('c3'), rcs.id('d3'), rcs.id('07'), 'locked', 52000, now());

-- A count row, a price and a note on every one of the seven.
DO $$
DECLARE b uuid; r uuid;
BEGIN
  FOREACH b IN ARRAY ARRAY[rcs.id('d1'), rcs.id('d2'), rcs.id('d3'), rcs.id('c1'), rcs.id('c2'), rcs.id('c3'), rcs.id('c4')] LOOP
    INSERT INTO public.bids_count_rows (bid_id, fixture, count, sequence_order) VALUES (b, 'WC-1', 3, 1) RETURNING id INTO r;
    INSERT INTO public.bid_pricing_assignments (bid_id, count_row_id, price_book_entry_id, price_book_version_id) VALUES (b, r, rcs.id('e0'), rcs.id('b0'));
    INSERT INTO public.bids_submission_entries (bid_id, notes) VALUES (b, 'lock note Rcs: the number is in here');
  END LOOP;
END $$;

SET LOCAL ROLE authenticated;

-- 1. Every bid role reads her three bids and the open copy, and none of the three sealed copies.
SELECT rcs.as_user(rcs.id('01'));
SELECT rcs.same('an estimator reads her bids and the open copy only', rcs.reads(), 'copy-open, hers-sent, hers-unsent, hers-unstamped');
SELECT rcs.same('the array names the three sealed copies for her', (SELECT string_agg(rcs.name(x), ', ' ORDER BY rcs.name(x)) FROM unnest(public.sealed_robot_copy_ids()) AS x WHERE rcs.name(x) <> 'other'), 'copy-by-run, copy-other-robot, copy-sealed');
SELECT rcs.as_user(rcs.id('02'));
SELECT rcs.same('an assistant reads the same', rcs.reads(), 'copy-open, hers-sent, hers-unsent, hers-unstamped');
SELECT rcs.as_user(rcs.id('03'));
SELECT rcs.same('a master technician reads the same', rcs.reads(), 'copy-open, hers-sent, hers-unsent, hers-unstamped');
SELECT rcs.as_user(rcs.id('04'));
SELECT rcs.same('a controller reads the same', rcs.reads(), 'copy-open, hers-sent, hers-unsent, hers-unstamped');
SELECT rcs.as_user(rcs.id('06'));
SELECT rcs.same('a primary reads the same, inside their own scope', rcs.reads(), 'copy-open, hers-sent, hers-unsent, hers-unstamped');

-- 2. A dev reads every row.
SELECT rcs.as_user(rcs.id('05'));
SELECT rcs.same('a dev reads every copy', rcs.reads(), 'copy-by-run, copy-open, copy-other-robot, copy-sealed, hers-sent, hers-unsent, hers-unstamped');
SELECT rcs.same('the array is empty for a dev', coalesce(array_length(public.sealed_robot_copy_ids(), 1), 0)::text, '0');

-- 3. A robot reads its own copies, sealed or not, and not another robot's sealed copy. What it reads of her bids
--    is as it was: this migration closes nothing of hers.
SELECT rcs.as_user(rcs.id('07'));
SELECT rcs.same('a robot reads its own copies and not another robot''s', rcs.reads(), 'copy-by-run, copy-open, copy-sealed, hers-sent, hers-unsent, hers-unstamped');
SELECT rcs.as_user(rcs.id('08'));
SELECT rcs.same('the other robot reads its own and not the first robot''s sealed copies', rcs.reads(), 'copy-open, copy-other-robot, hers-sent, hers-unsent, hers-unstamped');

-- 4. A role that reads no bid reads none, as before.
SELECT rcs.as_user(rcs.id('09'));
SELECT rcs.same('a helper reads no count row and no price', rcs.counts() || ' / ' || rcs.prices(), 'none / none');

-- 5. A person who reads nothing of a sealed copy can change and delete nothing of it.
SELECT rcs.as_user(rcs.id('01'));
DO $$
DECLARE n integer;
BEGIN
  UPDATE public.bids_count_rows SET count = 9 WHERE bid_id = rcs.id('c1');
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM rcs.same('an estimator''s update of a sealed copy''s count row touches no row', n::text, '0');
  DELETE FROM public.bids_submission_entries WHERE bid_id = rcs.id('c1');
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM rcs.same('an estimator''s delete of a sealed copy''s note touches no row', n::text, '0');
  UPDATE public.bids_count_rows SET count = 4 WHERE bid_id = rcs.id('d1');
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM rcs.same('her own bid''s count row still takes her change', n::text, '1');
END $$;

-- 6. The copy opens the moment her bid is sent, and closes again if the date is taken off.
RESET ROLE;
UPDATE public.bids SET bid_date_sent = public.app_today() WHERE id = rcs.id('d1');
SET LOCAL ROLE authenticated;
SELECT rcs.as_user(rcs.id('01'));
SELECT rcs.same('her bid sent: both copies of it open', rcs.reads(), 'copy-open, copy-other-robot, copy-sealed, hers-sent, hers-unsent, hers-unstamped');
RESET ROLE;
UPDATE public.bids SET bid_date_sent = NULL WHERE id = rcs.id('d1');
UPDATE public.bids SET bid_date_sent = public.app_today() WHERE id = rcs.id('d3');
SET LOCAL ROLE authenticated;
SELECT rcs.as_user(rcs.id('01'));
SELECT rcs.same('the date taken off closes them, and the run''s bid sent opens the copy with no stamp', rcs.reads(), 'copy-by-run, copy-open, hers-sent, hers-unsent, hers-unstamped');

-- 6b. A scored run opens its copy while her bid is still not sent (migration *_robot_copy_seal_opens_on_score). A
--     best effort scores a run before the send, and the robot's envelope then reads the copy's rows. Another
--     robot's copy of the same bid has no scored run of its own and stays closed. A void run opens nothing, and a
--     run put back to locked closes the copy again.
RESET ROLE;
UPDATE public.twin_shadow_runs SET status = 'scored' WHERE shadow_bid_id = rcs.id('c1');
SET LOCAL ROLE authenticated;
SELECT rcs.as_user(rcs.id('01'));
SELECT rcs.same('a scored run opens its copy before the send, and not another robot''s copy of that bid', rcs.reads(), 'copy-by-run, copy-open, copy-sealed, hers-sent, hers-unsent, hers-unstamped');
SELECT rcs.same('the array then names the other robot''s copy alone', (SELECT string_agg(rcs.name(x), ', ' ORDER BY rcs.name(x)) FROM unnest(public.sealed_robot_copy_ids()) AS x WHERE rcs.name(x) <> 'other'), 'copy-other-robot');
SELECT rcs.as_user(rcs.id('02'));
SELECT rcs.same('an assistant reads the scored copy too', rcs.reads(), 'copy-by-run, copy-open, copy-sealed, hers-sent, hers-unsent, hers-unstamped');
SELECT rcs.as_user(rcs.id('08'));
SELECT rcs.same('the other robot reads the scored copy as it reads an open one', rcs.reads(), 'copy-by-run, copy-open, copy-other-robot, copy-sealed, hers-sent, hers-unsent, hers-unstamped');
RESET ROLE;
UPDATE public.twin_shadow_runs SET status = 'void' WHERE shadow_bid_id = rcs.id('c1');
SET LOCAL ROLE authenticated;
SELECT rcs.as_user(rcs.id('01'));
SELECT rcs.same('a void run opens nothing', rcs.reads(), 'copy-by-run, copy-open, hers-sent, hers-unsent, hers-unstamped');
RESET ROLE;
UPDATE public.twin_shadow_runs SET status = 'locked' WHERE shadow_bid_id = rcs.id('c1');
SET LOCAL ROLE authenticated;
SELECT rcs.as_user(rcs.id('01'));
SELECT rcs.same('a run put back to locked closes its copy again', rcs.reads(), 'copy-by-run, copy-open, hers-sent, hers-unsent, hers-unstamped');

-- 7. The array is worked out once a statement. The plan names the read as the output of a node of its own (an
--    InitPlan), and no row filter calls it. Other fences have InitPlans too, so the word alone would prove nothing.
DO $$
DECLARE line text; plan text := ''; as_output boolean := false; in_filter boolean := false;
BEGIN
  FOR line IN EXECUTE 'EXPLAIN (VERBOSE, COSTS OFF) SELECT id FROM public.bids_count_rows WHERE bid_id = ' || quote_literal(rcs.id('c1')) LOOP
    plan := plan || line || E'\n';
    IF line ~ 'Output:.*sealed_robot_copy_ids' THEN as_output := true; END IF;
    IF line ~ 'Filter:.*sealed_robot_copy_ids' THEN in_filter := true; END IF;
  END LOOP;
  IF in_filter OR NOT as_output OR position('InitPlan' IN plan) = 0 THEN RAISE EXCEPTION E'the seal is not read once a statement:\n%', plan; END IF;
  RAISE NOTICE 'ok: the seal is read once a statement, in a node of its own';
END $$;

-- 8. Nobody signed out runs the read.
RESET ROLE;
SELECT rcs.same('anon cannot run the read', has_function_privilege('anon', 'public.sealed_robot_copy_ids()', 'EXECUTE')::text, 'false');
SELECT rcs.same('a signed-in caller can', has_function_privilege('authenticated', 'public.sealed_robot_copy_ids()', 'EXECUTE')::text, 'true');
SELECT rcs.same('one policy on each of the three tables',
  (SELECT string_agg(c.relname, ', ' ORDER BY c.relname) FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid WHERE p.polname = 'robot_copy_seal' AND p.polcmd = 'r' AND NOT p.polpermissive),
  'bid_pricing_assignments, bids_count_rows, bids_submission_entries');

DO $$ BEGIN RAISE NOTICE 'robot_copy_seal PASSED'; END $$;
ROLLBACK;
