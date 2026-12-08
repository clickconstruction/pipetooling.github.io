-- Robot fixtures, the read rule (v2.9500, punch list #468, step 2, migration *_robot_fixtures_seal): the robot's
-- fixtures on a person's bid are closed to a signed-in caller until the window may open. While the robot is still
-- working an estimator and the office read no read and no row, a dev reads all of it, and the page still counts
-- the fixtures and finds the read through its functions. The read opens at the robot's seal, by the run that wrote
-- it, by a run on its shell, or by the bid's newest run, and closes again if the seal is taken off. It opens by
-- her check before the seal, by a row in her count or set aside, and by the send. A robot's read on its own shell
-- is left alone. The array is worked out once a statement, and nobody signed out runs the read. The setup is the
-- robot_fixtures bed's own. Everything rolls back. Raises on the first failed assertion; ends with
-- "robot_fixtures_seal PASSED". See scripts/pgtest-robot-fixtures-seal.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000000e1', 'estimator@rf.test'),
  ('00000000-0000-0000-0000-0000000000a1', 'assistant@rf.test'),
  ('00000000-0000-0000-0000-0000000000c1', 'super@rf.test'),
  ('00000000-0000-0000-0000-0000000000d1', 'robot@rf.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin) VALUES
  ('00000000-0000-0000-0000-0000000000e1', 'estimator@rf.test', 'Taunya', 'estimator', false, false),
  ('00000000-0000-0000-0000-0000000000a1', 'assistant@rf.test', 'Wendi', 'assistant', false, false),
  ('00000000-0000-0000-0000-0000000000c1', 'super@rf.test', 'Outside Super', 'superintendent', false, false),
  ('00000000-0000-0000-0000-0000000000d1', 'robot@rf.test', 'Robot Estimator', 'estimator', false, true)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;
INSERT INTO public.service_types (id, name) VALUES ('00000000-0000-0000-0000-00000000a001', 'Bed Plumbing');
INSERT INTO public.fixture_types (id, service_type_id, name) VALUES
  ('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-00000000a001', 'Water closet'),
  ('00000000-0000-0000-0000-00000000f002', '00000000-0000-0000-0000-00000000a001', 'Floor drain'),
  ('00000000-0000-0000-0000-00000000f003', '00000000-0000-0000-0000-00000000a001', 'Mop sink');
-- Her book knows a water closet and a floor drain; it has no mop sink.
INSERT INTO public.price_book_versions (id, name, service_type_id) VALUES ('00000000-0000-0000-0000-0000000009b1', 'Default 2026', '00000000-0000-0000-0000-00000000a001');
INSERT INTO public.price_book_entries (id, version_id, fixture_type_id, total_price) VALUES
  ('00000000-0000-0000-0000-0000000009c1', '00000000-0000-0000-0000-0000000009b1', '00000000-0000-0000-0000-00000000f001', 398),
  ('00000000-0000-0000-0000-0000000009c2', '00000000-0000-0000-0000-0000000009b1', '00000000-0000-0000-0000-00000000f002', 214);
INSERT INTO public.bids (id, created_by, estimator_id, service_type_id, project_name, materials_model, plans_link, selected_price_book_version_id)
VALUES ('00000000-0000-0000-0000-00000000b1d1', '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-00000000a001', 'Brushy Creek Bed', 'rough', 'https://drive.google.com/drive/folders/bed', '00000000-0000-0000-0000-0000000009b1');
INSERT INTO public.bids (id, created_by, estimator_id, service_type_id, project_name, materials_model, twin_source_bid_id, count_tooling_plans_link)
VALUES ('00000000-0000-0000-0000-00000000b1d2', '00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000a001', 'ZZ Twin Brushy Creek Bed (shadow)', 'rough', '00000000-0000-0000-0000-00000000b1d1', 'https://counttooling.com/app/?t=aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
INSERT INTO public.bid_versions (id, bid_id, name) VALUES ('00000000-0000-0000-0000-00000000ae01', '00000000-0000-0000-0000-00000000b1d1', 'Base');
INSERT INTO public.bids_count_rows (id, bid_id, bid_version_id, fixture, count, sequence_order, unit) VALUES
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-00000000b1d1', '00000000-0000-0000-0000-00000000ae01', 'Floor drain', 6, 1, 'ea'),
  ('00000000-0000-0000-0000-00000000c002', '00000000-0000-0000-0000-00000000b1d1', '00000000-0000-0000-0000-00000000ae01', 'Lav', 5, 2, 'ea');
INSERT INTO public.twin_shadow_runs (id, shadow_bid_id, reference_bid_id, twin_user_id, status, locked_total, locked_at)
VALUES ('00000000-0000-0000-0000-00000000e001', '00000000-0000-0000-0000-00000000b1d2', '00000000-0000-0000-0000-00000000b1d1', '00000000-0000-0000-0000-0000000000d1', 'locked', 100000, now());
-- What put_fixtures writes (the service role): one pull, five rows.
INSERT INTO public.bid_fixture_pulls (id, bid_id, shell_bid_id, shadow_run_id, plan_link, ct_link, sheet_count, source, check_summary, robot_total, created_by)
VALUES ('00000000-0000-0000-0000-00000000dd01', '00000000-0000-0000-0000-00000000b1d1', '00000000-0000-0000-0000-00000000b1d2', '00000000-0000-0000-0000-00000000e001',
        'https://drive.google.com/drive/folders/bed', 'https://counttooling.com/app/?t=aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', 31, 'robot', '{"agree": 4, "conflict": 1, "unverifiable": 0}', 6038, '00000000-0000-0000-0000-0000000000d1');
INSERT INTO public.bid_fixture_pull_rows (id, pull_id, bid_id, tag, name, count, unit, per_sheet, backing, scope_flag, confidence, agreement, remark, robot_book_entry, robot_unit_price, sequence_order) VALUES
  ('00000000-0000-0000-0000-00000000ff01', '00000000-0000-0000-0000-00000000dd01', '00000000-0000-0000-0000-00000000b1d1', 'WC-1', 'Water closet', 5, 'ea',
   '[{"sheet": "P-201", "page": 14, "count": 3, "pins": [{"x": 0.2, "y": 0.3}]}, {"sheet": "P-202", "page": 15, "count": 2}]',
   '[{"kind": "schedule", "sheet": "P-601", "page": 28, "text": "WC-1 WATER CLOSET, FLOOR MOUNTED", "flags": []}]', NULL, 0.92, 'agree', 'Five drawn, the riser shows five.', 'Water closet', 412, 1),
  ('00000000-0000-0000-0000-00000000ff02', '00000000-0000-0000-0000-00000000dd01', '00000000-0000-0000-0000-00000000b1d1', 'MS-1', 'Mop sink', 1, 'ea',
   '[{"sheet": "P-202", "page": 15, "count": 1}]', '[]', NULL, 0.88, 'agree', NULL, 'Mop sink', 386, 2),
  ('00000000-0000-0000-0000-00000000ff03', '00000000-0000-0000-0000-00000000dd01', '00000000-0000-0000-0000-00000000b1d1', 'FD-1', 'Floor drain', 8, 'ea',
   '[{"sheet": "P-201", "page": 14, "count": 5}, {"sheet": "P-202", "page": 15, "count": 3}]', '[]', NULL, 0.9, 'agree', NULL, 'Floor drain', 212, 3),
  ('00000000-0000-0000-0000-00000000ff04', '00000000-0000-0000-0000-00000000dd01', '00000000-0000-0000-0000-00000000b1d1', 'HB-2', 'Hose bibb', 0, 'ea',
   '[]', '[]', NULL, 0.4, 'conflict', 'On the schedule, none drawn.', 'Hose bibb', 164, 4),
  ('00000000-0000-0000-0000-00000000ff05', '00000000-0000-0000-0000-00000000dd01', '00000000-0000-0000-0000-00000000b1d1', 'BFP-1', 'Backflow preventer', 1, 'ea',
   '[{"sheet": "P-101", "page": 3, "count": 1}]', '[{"kind": "note", "sheet": "P-001", "page": 1, "text": "BACKFLOW PREVENTER BY SITE UTILITY CONTRACTOR", "flags": ["by_others"]}]', 'by_others', 0.95, 'agree', NULL, 'Backflow preventer', 1940, 5);


-- A dev, a second shell for a newer run, and the robot still working: the run is open.
INSERT INTO auth.users (id, email) VALUES ('00000000-0000-0000-0000-0000000000f1', 'dev@rf.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin) VALUES
  ('00000000-0000-0000-0000-0000000000f1', 'dev@rf.test', 'Dev', 'dev', false, false)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;
INSERT INTO public.bids (id, created_by, estimator_id, service_type_id, project_name, materials_model, twin_source_bid_id, count_tooling_plans_link)
VALUES ('00000000-0000-0000-0000-00000000b1d6', '00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000a001', 'ZZ Twin Brushy Creek Bed (shadow, again)', 'rough', '00000000-0000-0000-0000-00000000b1d1', 'https://counttooling.com/app/?t=aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
UPDATE public.twin_shadow_runs SET status = 'open', locked_total = NULL, locked_at = NULL WHERE id = '00000000-0000-0000-0000-00000000e001';
DELETE FROM public.app_settings WHERE key = 'robots_beside_v1';

CREATE SCHEMA rfs;
CREATE FUNCTION rfs.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION rfs.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
END $$;
-- What the caller reads of the bid's fixtures, straight from the two tables: reads, rows, and the sum of the robot's prices.
CREATE FUNCTION rfs.reads() RETURNS text LANGUAGE sql AS $$
  SELECT (SELECT count(*) FROM public.bid_fixture_pulls WHERE bid_id = '00000000-0000-0000-0000-00000000b1d1')::text || ' ' ||
         (SELECT count(*) FROM public.bid_fixture_pull_rows WHERE bid_id = '00000000-0000-0000-0000-00000000b1d1')::text || ' ' ||
         COALESCE((SELECT sum(robot_unit_price) FROM public.bid_fixture_pull_rows WHERE bid_id = '00000000-0000-0000-0000-00000000b1d1')::text, 'none') || ' ' ||
         COALESCE((SELECT max(robot_total) FROM public.bid_fixture_pulls WHERE bid_id = '00000000-0000-0000-0000-00000000b1d1')::text, 'none') $$;
-- The bed's own hand on the data, past every policy: what the robot, the send or her press would have written.
CREATE FUNCTION rfs.put(stmt text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN EXECUTE stmt; END $$;
GRANT USAGE ON SCHEMA rfs TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA rfs TO anon, authenticated, service_role;

-- 1. While the robot is still working, a person reads no read, no row, no price and no total.
SET LOCAL ROLE authenticated;
SELECT rfs.as_user('00000000-0000-0000-0000-0000000000e1');
SELECT rfs.same('the estimator reads nothing before the seal', rfs.reads(), '0 0 none none');
SELECT rfs.same('and the read names the one read as closed', public.sealed_robot_fixture_pull_ids()::text, '{00000000-0000-0000-0000-00000000dd01}');
SELECT rfs.as_user('00000000-0000-0000-0000-0000000000a1');
SELECT rfs.same('the office reads nothing before the seal', rfs.reads(), '0 0 none none');
SELECT rfs.as_user('00000000-0000-0000-0000-0000000000c1');
SELECT rfs.same('a superintendent outside the bid reads nothing, as before', rfs.reads(), '0 0 none none');
SELECT rfs.as_user('00000000-0000-0000-0000-0000000000f1');
SELECT rfs.same('a dev reads all of it', rfs.reads(), '1 5 3114.00 6038.00');
SELECT rfs.same('and nothing is closed to a dev', public.sealed_robot_fixture_pull_ids()::text, '{}');
RESET ROLE;
SELECT rfs.same('the service role reads all of it', rfs.reads(), '1 5 3114.00 6038.00');

-- 2. The page still counts the fixtures and finds the read, through its functions.
SET LOCAL ROLE authenticated;
SELECT rfs.as_user('00000000-0000-0000-0000-0000000000e1');
SELECT rfs.same('the progress read still says five were found',
  (SELECT fixtures_found::text || ' ' || (locked_at IS NULL)::text FROM public.robot_progress(ARRAY['00000000-0000-0000-0000-00000000b1d1'::uuid]) LIMIT 1), '5 true');
SELECT rfs.same('the check still finds its read', (public.robot_fixtures_check_pull('00000000-0000-0000-0000-00000000b1d1'))->>'id', '00000000-0000-0000-0000-00000000dd01');

-- 3. The robot's seal opens it, and taking the seal off closes it again.
SELECT rfs.put($q$UPDATE public.twin_shadow_runs SET status = 'locked', locked_total = 100000, locked_at = now() WHERE id = '00000000-0000-0000-0000-00000000e001'$q$);
SELECT rfs.same('the seal opens the read', rfs.reads(), '1 5 3114.00 6038.00');
SELECT rfs.as_user('00000000-0000-0000-0000-0000000000a1');
SELECT rfs.same('for the office too', rfs.reads(), '1 5 3114.00 6038.00');
SELECT rfs.as_user('00000000-0000-0000-0000-0000000000c1');
SELECT rfs.same('and still not for a superintendent outside the bid', rfs.reads(), '0 0 none none');
SELECT rfs.as_user('00000000-0000-0000-0000-0000000000e1');
SELECT rfs.put($q$UPDATE public.twin_shadow_runs SET status = 'open', locked_total = NULL, locked_at = NULL WHERE id = '00000000-0000-0000-0000-00000000e001'$q$);
SELECT rfs.same('a seal taken off closes it again', rfs.reads(), '0 0 none none');

-- 4. Each of the three ways a run seals a read, alone. A bid has one live run, so the run that wrote the read is
--    sealed and then set aside (void), and a newer run on a second shell is still open: open by its own run.
SELECT rfs.put($q$UPDATE public.twin_shadow_runs SET status = 'void', locked_total = 100000, locked_at = now() WHERE id = '00000000-0000-0000-0000-00000000e001'$q$);
SELECT rfs.put($q$INSERT INTO public.twin_shadow_runs (id, shadow_bid_id, reference_bid_id, twin_user_id, status, created_at)
  VALUES ('00000000-0000-0000-0000-00000000e002', '00000000-0000-0000-0000-00000000b1d6', '00000000-0000-0000-0000-00000000b1d1', '00000000-0000-0000-0000-0000000000d1', 'open', now() + interval '1 minute')$q$);
SELECT rfs.same('the run that wrote the read was sealed, a newer run is not: open', rfs.reads(), '1 5 3114.00 6038.00');
--    The read names no run, only its shell: open by the run on that shell.
SELECT rfs.put($q$UPDATE public.bid_fixture_pulls SET shadow_run_id = NULL WHERE id = '00000000-0000-0000-0000-00000000dd01'$q$);
SELECT rfs.same('a read that names only its shell opens by the run on that shell', rfs.reads(), '1 5 3114.00 6038.00');
--    The read names neither, and the newer run is open: closed. Seal the newer run: open, as the page reads it.
SELECT rfs.put($q$UPDATE public.bid_fixture_pulls SET shell_bid_id = NULL WHERE id = '00000000-0000-0000-0000-00000000dd01'$q$);
SELECT rfs.same('a read that names no run and no shell follows the newest run, which is open', rfs.reads(), '0 0 none none');
SELECT rfs.put($q$UPDATE public.twin_shadow_runs SET status = 'locked', locked_total = 90000, locked_at = now() WHERE id = '00000000-0000-0000-0000-00000000e002'$q$);
SELECT rfs.same('and opens when the newest run seals', rfs.reads(), '1 5 3114.00 6038.00');
--    Back to the robot still working, on one run.
SELECT rfs.put($q$DELETE FROM public.twin_shadow_runs WHERE id = '00000000-0000-0000-0000-00000000e002'$q$);
SELECT rfs.put($q$UPDATE public.twin_shadow_runs SET status = 'open', locked_total = NULL, locked_at = NULL WHERE id = '00000000-0000-0000-0000-00000000e001'$q$);
SELECT rfs.put($q$UPDATE public.bid_fixture_pulls SET shadow_run_id = '00000000-0000-0000-0000-00000000e001', shell_bid_id = '00000000-0000-0000-0000-00000000b1d2' WHERE id = '00000000-0000-0000-0000-00000000dd01'$q$);
SELECT rfs.same('closed again while the robot works', rfs.reads(), '0 0 none none');

-- 5. Her check opens it before the seal, on a ZZ bid set Beside me, through the check's own door.
SELECT rfs.put($q$UPDATE public.bids SET project_name = 'ZZ Test Brushy Creek Bed', robot_way = 'beside' WHERE id = '00000000-0000-0000-0000-00000000b1d1'$q$);
SELECT rfs.same('a bid set Beside me is closed until she presses', rfs.reads(), '0 0 none none');
SELECT rfs.same('her press opens the check on five rows',
  (SELECT (r->>'rows') || ' ' || (r->>'first') FROM (SELECT public.open_robot_fixtures_check('00000000-0000-0000-0000-00000000dd01') AS r) t), '5 true');
SELECT rfs.same('and the rows are hers to read, before the seal', rfs.reads(), '1 5 3114.00 6038.00');
SELECT rfs.put($q$UPDATE public.bid_fixture_pulls SET check_opened_at = NULL, check_opened_by = NULL WHERE id = '00000000-0000-0000-0000-00000000dd01'$q$);
SELECT rfs.put($q$UPDATE public.bids SET project_name = 'Brushy Creek Bed', robot_way = 'blind' WHERE id = '00000000-0000-0000-0000-00000000b1d1'$q$);
SELECT rfs.same('closed again with the stamp taken off', rfs.reads(), '0 0 none none');

-- 6. A row in her count or set aside keeps the read hers to see.
SELECT rfs.put($q$UPDATE public.bid_fixture_pull_rows SET set_aside_at = now(), set_aside_reason = 'by_others' WHERE id = '00000000-0000-0000-0000-00000000ff05'$q$);
SELECT rfs.same('a row set aside keeps the whole read open', rfs.reads(), '1 5 3114.00 6038.00');
SELECT rfs.put($q$UPDATE public.bid_fixture_pull_rows SET set_aside_at = NULL, set_aside_reason = NULL WHERE id = '00000000-0000-0000-0000-00000000ff05'$q$);
SELECT rfs.put($q$UPDATE public.bid_fixture_pull_rows SET taken_at = now() WHERE id = '00000000-0000-0000-0000-00000000ff01'$q$);
SELECT rfs.same('a row taken keeps the whole read open', rfs.reads(), '1 5 3114.00 6038.00');
SELECT rfs.put($q$UPDATE public.bid_fixture_pull_rows SET taken_at = NULL WHERE id = '00000000-0000-0000-0000-00000000ff01'$q$);
SELECT rfs.same('closed again with nothing of it used', rfs.reads(), '0 0 none none');

-- 7. The send opens it, whatever the robot did.
SELECT rfs.put($q$UPDATE public.bids SET bid_date_sent = current_date WHERE id = '00000000-0000-0000-0000-00000000b1d1'$q$);
SELECT rfs.same('a sent bid''s read is open', rfs.reads(), '1 5 3114.00 6038.00');
SELECT rfs.put($q$UPDATE public.bids SET bid_date_sent = NULL WHERE id = '00000000-0000-0000-0000-00000000b1d1'$q$);

-- 8. A robot's read on its own shell, a backtest, is not a person's bid: the read never names it.
SELECT rfs.put($q$INSERT INTO public.bid_fixture_pulls (id, bid_id, shell_bid_id, sheet_count) VALUES
  ('00000000-0000-0000-0000-00000000dd09', '00000000-0000-0000-0000-00000000b1d2', '00000000-0000-0000-0000-00000000b1d2', 4)$q$);
SELECT rfs.same('only the person''s bid''s read is closed', public.sealed_robot_fixture_pull_ids()::text, '{00000000-0000-0000-0000-00000000dd01}');

-- 9. The array is worked out once a statement. The plan names the read as the output of a node of its own (an
--    InitPlan), and no row filter calls it. Other fences have InitPlans too, so the word alone would prove nothing.
DO $$
DECLARE line text; plan text := ''; as_output boolean := false; in_filter boolean := false;
BEGIN
  FOR line IN EXECUTE 'EXPLAIN (VERBOSE, COSTS OFF) SELECT id FROM public.bid_fixture_pull_rows WHERE bid_id = ''00000000-0000-0000-0000-00000000b1d1''' LOOP
    plan := plan || line || E'\n';
    IF line ~ 'Output:.*sealed_robot_fixture_pull_ids' THEN as_output := true; END IF;
    IF line ~ 'Filter:.*sealed_robot_fixture_pull_ids' THEN in_filter := true; END IF;
  END LOOP;
  IF in_filter OR NOT as_output OR position('InitPlan' IN plan) = 0 THEN RAISE EXCEPTION E'the seal is not read once a statement:\n%', plan; END IF;
  RAISE NOTICE 'ok: the seal is read once a statement, in a node of its own';
END $$;

-- 10. Nobody signed out runs the read, and each table has its one policy.
RESET ROLE;
SELECT rfs.same('anon cannot run the read', has_function_privilege('anon', 'public.sealed_robot_fixture_pull_ids()', 'EXECUTE')::text, 'false');
SELECT rfs.same('a signed-in caller can', has_function_privilege('authenticated', 'public.sealed_robot_fixture_pull_ids()', 'EXECUTE')::text, 'true');
SELECT rfs.same('one policy on each of the two tables',
  (SELECT string_agg(c.relname, ', ' ORDER BY c.relname) FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid WHERE p.polname = 'robot_fixtures_seal' AND p.polcmd = 'r' AND NOT p.polpermissive),
  'bid_fixture_pull_rows, bid_fixture_pulls');

DO $$ BEGIN RAISE NOTICE 'robot_fixtures_seal PASSED'; END $$;
ROLLBACK;
