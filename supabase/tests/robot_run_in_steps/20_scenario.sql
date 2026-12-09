-- Robots, a run in steps (punch list #468, step 4, migration *_robot_run_in_steps): on a ZZ bid set Beside me the
-- robot's run stops after its fixtures and waits for her check. The wait reads four hours, or the settings' own
-- number, and a broken or out-of-range one reads as four. A bid set Blind and a sent bid are never stopped. On a bid
-- beside her the robot may not measure, price or seal before its fixtures are written, nor while it waits. The
-- first stop seals the fixtures and starts the wait, and a second changes nothing. When the wait runs out the robot
-- goes on from its own step and reads nothing of hers. When she finishes her check first it goes on from her
-- check: her answer on each of its rows and the row she says it missed, and no other fact of hers. The robot's own
-- rows read the same after her check as before it. The first answer that lets it go on stamps the run, and a
-- second changes nothing. A bid that goes out while the robot waits closes the run. Nobody signed in calls the
-- three doors, and robot_progress() carries the wait to the page. Everything rolls back. Raises on the first
-- failed assertion; ends with "robot_run_in_steps PASSED". See scripts/pgtest-robot-run-in-steps.sh. Never
-- against prod.
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000000e1', 'estimator@rs.test'),
  ('00000000-0000-0000-0000-0000000000d1', 'robot@rs.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin) VALUES
  ('00000000-0000-0000-0000-0000000000e1', 'estimator@rs.test', 'Bed Estimator', 'estimator', false, false),
  ('00000000-0000-0000-0000-0000000000d1', 'robot@rs.test', 'Robot Estimator', 'estimator', false, true)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;
INSERT INTO public.service_types (id, name) VALUES ('00000000-0000-0000-0000-00000000a001', 'Bed Plumbing');
INSERT INTO public.price_book_versions (id, name, service_type_id) VALUES ('00000000-0000-0000-0000-0000000009b1', 'Default 2026', '00000000-0000-0000-0000-00000000a001');
INSERT INTO public.bids (id, created_by, estimator_id, service_type_id, project_name, materials_model, plans_link, selected_price_book_version_id)
VALUES ('00000000-0000-0000-0000-00000000b1d1', '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-00000000a001', 'ZZ Test Brushy Creek Bed', 'rough', 'https://drive.google.com/drive/folders/bed', '00000000-0000-0000-0000-0000000009b1');
INSERT INTO public.bids (id, created_by, estimator_id, service_type_id, project_name, materials_model, twin_source_bid_id)
VALUES ('00000000-0000-0000-0000-00000000b1d2', '00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000a001', 'ZZ Shadow Brushy Creek Bed', 'rough', '00000000-0000-0000-0000-00000000b1d1');
INSERT INTO public.bid_versions (id, bid_id, name) VALUES ('00000000-0000-0000-0000-00000000ae01', '00000000-0000-0000-0000-00000000b1d1', 'Base');
-- Her own count, which the robot must never read: a number no row of the robot's holds.
INSERT INTO public.bids_count_rows (id, bid_id, bid_version_id, fixture, count, sequence_order, unit) VALUES
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-00000000b1d1', '00000000-0000-0000-0000-00000000ae01', 'Floor drain', 6161, 1, 'ea');
INSERT INTO public.twin_shadow_runs (id, shadow_bid_id, reference_bid_id, twin_user_id, status)
VALUES ('00000000-0000-0000-0000-00000000e001', '00000000-0000-0000-0000-00000000b1d2', '00000000-0000-0000-0000-00000000b1d1', '00000000-0000-0000-0000-0000000000d1', 'open');
DELETE FROM public.app_settings WHERE key = 'robots_beside_v1';

CREATE SCHEMA rs;
CREATE FUNCTION rs.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION rs.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
END $$;
CREATE FUNCTION rs.refused(label text, stmt text, piece text DEFAULT NULL) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
  EXCEPTION WHEN OTHERS THEN
    IF piece IS NOT NULL AND position(piece IN SQLERRM) = 0 THEN
      RAISE EXCEPTION '% was refused in other words: % (wanted: %)', label, SQLERRM, piece;
    END IF;
    RAISE NOTICE 'ok: % (refused: %)', label, SQLERRM;
    RETURN;
  END;
  RAISE EXCEPTION '% was not refused', label;
END $$;
-- The run's four stamps, as words.
CREATE FUNCTION rs.run_words() RETURNS text LANGUAGE sql AS $$
  SELECT (fixtures_sealed_at IS NOT NULL)::text || ' ' || (fixtures_wait_until IS NOT NULL)::text || ' ' || (went_on_at IS NOT NULL)::text || ' ' || COALESCE(went_on_kind, 'none')
    FROM public.twin_shadow_runs WHERE id = '00000000-0000-0000-0000-00000000e001'
$$;
-- The robot's own rows, as it wrote them.
CREATE FUNCTION rs.robot_rows() RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(tag || ':' || name || ':' || count::text || ':' || COALESCE(robot_unit_price::text, '-') || ':' || per_sheet::text, ' | ' ORDER BY sequence_order)
    FROM public.bid_fixture_pull_rows WHERE pull_id = '00000000-0000-0000-0000-00000000dd01'
$$;
CREATE FUNCTION rs.shell() RETURNS uuid LANGUAGE sql AS $$ SELECT '00000000-0000-0000-0000-00000000b1d2'::uuid $$;
GRANT USAGE ON SCHEMA rs TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA rs TO authenticated;

-- 1. The wait: four hours, or the settings' own number.
SELECT rs.same('the wait is four hours with no settings row', public.robot_check_wait()::text, '04:00:00');
INSERT INTO public.app_settings (key, value_text) VALUES ('robots_beside_v1', '{"checkWaitHours":2}');
SELECT rs.same('the settings name another wait', public.robot_check_wait()::text, '02:00:00');
UPDATE public.app_settings SET value_text = '{"checkWaitHours":0.5}' WHERE key = 'robots_beside_v1';
SELECT rs.same('half an hour is a wait', public.robot_check_wait()::text, '00:30:00');
UPDATE public.app_settings SET value_text = '{"checkWaitHours":0.1}' WHERE key = 'robots_beside_v1';
SELECT rs.same('six minutes is too short and reads as four hours', public.robot_check_wait()::text, '04:00:00');
UPDATE public.app_settings SET value_text = '{"checkWaitHours":"soon"}' WHERE key = 'robots_beside_v1';
SELECT rs.same('a word reads as four hours', public.robot_check_wait()::text, '04:00:00');
UPDATE public.app_settings SET value_text = 'not json' WHERE key = 'robots_beside_v1';
SELECT rs.same('a broken row reads as four hours', public.robot_check_wait()::text, '04:00:00');
DELETE FROM public.app_settings WHERE key = 'robots_beside_v1';

-- 2. A bid set Blind is never stopped, with fixtures or without.
SELECT rs.same('a blind bid holds nothing before its fixtures', COALESCE(public.robot_run_hold(rs.shell()), 'null'), 'null');
SELECT rs.same('a blind bid is not stopped', (SELECT (r->>'stop') || ' ' || (r->>'why') FROM (SELECT public.robot_fixtures_stop(rs.shell()) AS r) t), 'false not_beside');
SELECT rs.same('a run that never stopped has nothing to wait for', public.robot_fixtures_go_on(rs.shell())->>'state', 'none');
SELECT rs.same('and nothing is written on its run', rs.run_words(), 'false false false none');

-- 3. Beside her, the fixtures come first.
UPDATE public.bids SET robot_way = 'beside' WHERE id = '00000000-0000-0000-0000-00000000b1d1';
SELECT rs.same('beside her the robot writes its fixtures first', public.robot_run_hold(rs.shell()), 'fixtures_first');
SELECT rs.same('a stop with no fixtures written is no stop', (SELECT (r->>'stop') || ' ' || (r->>'why') FROM (SELECT public.robot_fixtures_stop(rs.shell()) AS r) t), 'false no_fixtures');
SELECT rs.same('and nothing is written on its run', rs.run_words(), 'false false false none');

-- What put_fixtures writes (the service role): one read, three rows.
INSERT INTO public.bid_fixture_pulls (id, bid_id, shell_bid_id, shadow_run_id, sheet_count, source, check_summary, robot_total, created_by)
VALUES ('00000000-0000-0000-0000-00000000dd01', '00000000-0000-0000-0000-00000000b1d1', '00000000-0000-0000-0000-00000000b1d2', '00000000-0000-0000-0000-00000000e001',
        31, 'robot', '{"agree": 3, "conflict": 0, "unverifiable": 0}', 4142, '00000000-0000-0000-0000-0000000000d1');
INSERT INTO public.bid_fixture_pull_rows (id, pull_id, bid_id, tag, name, count, unit, per_sheet, backing, confidence, agreement, robot_book_entry, robot_unit_price, sequence_order) VALUES
  ('00000000-0000-0000-0000-00000000ff01', '00000000-0000-0000-0000-00000000dd01', '00000000-0000-0000-0000-00000000b1d1', 'WC-1', 'Water closet', 5, 'ea', '[{"sheet": "P-201", "page": 14, "count": 5}]', '[]', 0.92, 'agree', 'Water closet', 412, 1),
  ('00000000-0000-0000-0000-00000000ff02', '00000000-0000-0000-0000-00000000dd01', '00000000-0000-0000-0000-00000000b1d1', 'FD-1', 'Floor drain', 8, 'ea', '[{"sheet": "P-201", "page": 14, "count": 8}]', '[]', 0.9, 'agree', 'Floor drain', 212, 2),
  ('00000000-0000-0000-0000-00000000ff03', '00000000-0000-0000-0000-00000000dd01', '00000000-0000-0000-0000-00000000b1d1', 'BFP-1', 'Backflow preventer', 1, 'ea', '[{"sheet": "P-101", "page": 3, "count": 1}]', '[]', 0.95, 'agree', 'Backflow preventer', 1940, 3);
CREATE TEMP TABLE rs_before ON COMMIT DROP AS SELECT rs.robot_rows() AS rows;

-- 4. The first stop seals the fixtures and starts the wait. A second changes nothing.
SELECT rs.same('fixtures written and no stop yet: the run goes on as it was', COALESCE(public.robot_run_hold(rs.shell()), 'null'), 'null');
SELECT rs.same('the first stop', (SELECT (r->>'stop') || ' ' || (r->>'first') FROM (SELECT public.robot_fixtures_stop(rs.shell()) AS r) t), 'true true');
SELECT rs.same('the run is sealed at its fixtures and waits', rs.run_words(), 'true true false none');
SELECT rs.same('the wait is four hours from the seal',
  (SELECT (fixtures_wait_until - fixtures_sealed_at)::text FROM public.twin_shadow_runs WHERE id = '00000000-0000-0000-0000-00000000e001'), '04:00:00');
SELECT rs.same('a second stop changes nothing',
  (SELECT (r->>'stop') || ' ' || (r->>'first') || ' ' || ((r->>'wait_until')::timestamptz = (SELECT fixtures_wait_until FROM public.twin_shadow_runs WHERE id = '00000000-0000-0000-0000-00000000e001'))::text
     FROM (SELECT public.robot_fixtures_stop(rs.shell()) AS r) t), 'true false true');
SELECT rs.same('while it waits the robot may not measure, price or seal', public.robot_run_hold(rs.shell()), 'waiting');
SELECT rs.same('and it is told to wait',
  (SELECT (r->>'state') || ' ' || (r->>'check_opened') || ' ' || ((r->>'wait_until') IS NOT NULL)::text FROM (SELECT public.robot_fixtures_go_on(rs.shell()) AS r) t), 'wait false true');
SELECT rs.same('being told to wait writes nothing', rs.run_words(), 'true true false none');

-- 5. The page reads the wait.
SELECT rs.as_user('00000000-0000-0000-0000-0000000000e1');
SELECT rs.same('robot_progress carries the wait to her page',
  (SELECT (p.fixtures_wait_until IS NOT NULL)::text || ' ' || (p.went_on_at IS NULL)::text || ' ' || COALESCE(p.went_on_kind, 'none') || ' ' || p.fixtures_found::text
     FROM public.robot_progress(ARRAY['00000000-0000-0000-0000-00000000b1d1'::uuid]) p), 'true true none 3');

-- 6. The wait runs out: the robot goes on from its own step and reads nothing of hers.
UPDATE public.twin_shadow_runs SET fixtures_wait_until = now() - interval '1 minute' WHERE id = '00000000-0000-0000-0000-00000000e001';
SELECT rs.same('past the wait it goes on unchecked, with no check to read',
  (SELECT (r->>'state') || ' ' || (r->>'kind') || ' ' || (r->>'first') || ' ' || COALESCE(r->>'check', 'null') FROM (SELECT public.robot_fixtures_go_on(rs.shell()) AS r) t), 'go_on unchecked true null');
SELECT rs.same('the run says so', rs.run_words(), 'true true true unchecked');
SELECT rs.same('a second ask changes nothing',
  (SELECT (r->>'state') || ' ' || (r->>'kind') || ' ' || (r->>'first') || ' ' || COALESCE(r->>'check', 'null') FROM (SELECT public.robot_fixtures_go_on(rs.shell()) AS r) t), 'go_on unchecked false null');
SELECT rs.same('once it has gone on nothing holds it', COALESCE(public.robot_run_hold(rs.shell()), 'null'), 'null');
SELECT rs.same('and a later stop is no stop', (SELECT (r->>'stop') || ' ' || (r->>'why') || ' ' || (r->>'kind') FROM (SELECT public.robot_fixtures_stop(rs.shell()) AS r) t), 'false gone_on unchecked');

-- 7. She finishes her check first: the robot goes on from it.
UPDATE public.twin_shadow_runs SET fixtures_sealed_at = NULL, fixtures_wait_until = NULL, went_on_at = NULL, went_on_kind = NULL WHERE id = '00000000-0000-0000-0000-00000000e001';
SELECT rs.same('the stop again, for the other road', (SELECT (r->>'stop') || ' ' || (r->>'first') FROM (SELECT public.robot_fixtures_stop(rs.shell()) AS r) t), 'true true');
SELECT rs.as_user('00000000-0000-0000-0000-0000000000e1');
SELECT rs.same('she opens her check on three rows', public.open_robot_fixtures_check('00000000-0000-0000-0000-00000000dd01')->>'rows', '3');
SELECT rs.same('the robot still waits, and knows her check is open',
  (SELECT (r->>'state') || ' ' || (r->>'check_opened') FROM (SELECT public.robot_fixtures_go_on(rs.shell()) AS r) t), 'wait true');
SELECT public.answer_robot_fixture('00000000-0000-0000-0000-00000000ff01', 'right');
SELECT public.answer_robot_fixture('00000000-0000-0000-0000-00000000ff02', 'wrong_count', 7);
SELECT rs.same('two of three answered is not a check', public.robot_fixtures_go_on(rs.shell())->>'state', 'wait');
SELECT public.add_robot_fixture_missed('00000000-0000-0000-0000-00000000dd01', 'Hose bibb, east wall', 2);
SELECT rs.same('her last answer finishes the check',
  (SELECT (r->>'answered') || ' of ' || (r->>'rows') || ' ' || (r->>'checked') FROM (SELECT public.answer_robot_fixture('00000000-0000-0000-0000-00000000ff03', 'set_aside', NULL, 'by_others') AS r) t), '3 of 3 true');
SELECT rs.same('the robot''s own rows read the same after her check as before it', rs.robot_rows(), (SELECT rows FROM rs_before));
CREATE TEMP TABLE rs_go ON COMMIT DROP AS SELECT public.robot_fixtures_go_on(rs.shell()) AS r;
SELECT rs.same('it goes on from her check', (SELECT (r->>'state') || ' ' || (r->>'kind') || ' ' || (r->>'first') FROM rs_go), 'go_on checked true');
SELECT rs.same('her answer on each of its rows',
  (SELECT string_agg((x->>'tag') || ' ' || (x->>'your_count') || ' ' || (x->>'answer') || ' ' || COALESCE(x->>'count', 'null') || ' ' || COALESCE(x->>'set_aside_reason', '-'), ' | ' ORDER BY ord)
     FROM rs_go, jsonb_array_elements(r->'check'->'rows') WITH ORDINALITY AS e(x, ord)),
  'WC-1 5.00 right 5.00 - | FD-1 8.00 wrong_count 7.00 - | BFP-1 1.00 set_aside null by_others');
SELECT rs.same('and the row she says it missed',
  (SELECT string_agg((x->>'name') || ' ' || (x->>'count'), ' | ') FROM rs_go, jsonb_array_elements(r->'check'->'missed') AS x), 'Hose bibb, east wall 2.00');
SELECT rs.same('a row of the check says six things and no more',
  (SELECT string_agg(k, ' ' ORDER BY k) FROM rs_go, jsonb_object_keys(r->'check'->'rows'->0) k), 'answer count name set_aside_reason tag your_count');
SELECT rs.same('the check says three things and no more',
  (SELECT string_agg(k, ' ' ORDER BY k) FROM rs_go, jsonb_object_keys(r->'check') k), 'checked_at missed rows');
SELECT rs.same('nothing of her own count is in it', (SELECT (position('6161' IN (r->'check'->'rows')::text || (r->'check'->'missed')::text) = 0)::text FROM rs_go), 'true');
SELECT rs.same('the run says it went on from her check', rs.run_words(), 'true true true checked');
SELECT rs.same('a second ask reads the same check and stamps nothing',
  (SELECT (g.r->>'first') || ' ' || ((g.r->'check') = (f.r->'check'))::text || ' ' || ((g.r->>'went_on_at') = (f.r->>'went_on_at'))::text
     FROM (SELECT public.robot_fixtures_go_on(rs.shell()) AS r) g, rs_go f), 'false true true');
SELECT rs.same('robot_progress says how it went on',
  (SELECT (p.went_on_at IS NOT NULL)::text || ' ' || p.went_on_kind FROM public.robot_progress(ARRAY['00000000-0000-0000-0000-00000000b1d1'::uuid]) p), 'true checked');

-- 8. A check she finishes after the wait ran out no longer steers: the run stays unchecked.
UPDATE public.twin_shadow_runs SET went_on_at = now() - interval '1 hour', went_on_kind = 'unchecked' WHERE id = '00000000-0000-0000-0000-00000000e001';
SELECT rs.same('a late check does not change how the run went on',
  (SELECT (r->>'kind') || ' ' || (r->>'first') || ' ' || COALESCE(r->>'check', 'null') FROM (SELECT public.robot_fixtures_go_on(rs.shell()) AS r) t), 'unchecked false null');

-- 9. The bid goes out while the robot waits: the run is closed, and a sent bid is never stopped.
UPDATE public.twin_shadow_runs SET went_on_at = NULL, went_on_kind = NULL WHERE id = '00000000-0000-0000-0000-00000000e001';
UPDATE public.bids SET bid_date_sent = current_date WHERE id = '00000000-0000-0000-0000-00000000b1d1';
SELECT rs.same('sent while it waited', (SELECT (r->>'state') || ' ' || (r->>'why') FROM (SELECT public.robot_fixtures_go_on(rs.shell()) AS r) t), 'closed sent');
SELECT rs.same('and nothing is stamped', rs.run_words(), 'true true false none');
UPDATE public.twin_shadow_runs SET fixtures_sealed_at = NULL, fixtures_wait_until = NULL WHERE id = '00000000-0000-0000-0000-00000000e001';
SELECT rs.same('a sent bid is not stopped', (SELECT (r->>'stop') || ' ' || (r->>'why') FROM (SELECT public.robot_fixtures_stop(rs.shell()) AS r) t), 'false sent');
SELECT rs.same('and holds nothing', COALESCE(public.robot_run_hold(rs.shell()), 'null'), 'null');
UPDATE public.bids SET bid_date_sent = NULL WHERE id = '00000000-0000-0000-0000-00000000b1d1';

-- 10. A sealed run is not an open one: no door acts on it.
UPDATE public.twin_shadow_runs SET status = 'locked', locked_total = 100000, locked_at = now() WHERE id = '00000000-0000-0000-0000-00000000e001';
SELECT rs.same('a sealed run is not stopped', (SELECT (r->>'stop') || ' ' || (r->>'why') FROM (SELECT public.robot_fixtures_stop(rs.shell()) AS r) t), 'false no_open_run');
SELECT rs.same('and has nothing to wait for', public.robot_fixtures_go_on(rs.shell())->>'state', 'none');
SELECT rs.same('and holds nothing', COALESCE(public.robot_run_hold(rs.shell()), 'null'), 'null');

-- 11. The doors are the robots' verbs' alone.
SELECT rs.same('nobody signed in calls the stop', has_function_privilege('authenticated', 'public.robot_fixtures_stop(uuid)', 'EXECUTE')::text, 'false');
SELECT rs.same('nor the going on', has_function_privilege('authenticated', 'public.robot_fixtures_go_on(uuid)', 'EXECUTE')::text, 'false');
SELECT rs.same('nor the hold', has_function_privilege('authenticated', 'public.robot_run_hold(uuid)', 'EXECUTE')::text, 'false');
SELECT rs.same('nor anyone signed out', has_function_privilege('anon', 'public.robot_fixtures_go_on(uuid)', 'EXECUTE')::text || ' ' || has_function_privilege('anon', 'public.robot_check_wait()', 'EXECUTE')::text, 'false false');
SELECT rs.same('the service role calls all three',
  (has_function_privilege('service_role', 'public.robot_fixtures_stop(uuid)', 'EXECUTE') AND has_function_privilege('service_role', 'public.robot_fixtures_go_on(uuid)', 'EXECUTE') AND has_function_privilege('service_role', 'public.robot_run_hold(uuid)', 'EXECUTE'))::text, 'true');
SET LOCAL ROLE authenticated;
SELECT rs.as_user('00000000-0000-0000-0000-0000000000e1');
SELECT rs.refused('an estimator cannot ask what the robot would read', $q$SELECT public.robot_fixtures_go_on('00000000-0000-0000-0000-00000000b1d2')$q$, 'permission denied');
RESET ROLE;

DO $$ BEGIN RAISE NOTICE 'robot_run_in_steps PASSED'; END $$;
ROLLBACK;
