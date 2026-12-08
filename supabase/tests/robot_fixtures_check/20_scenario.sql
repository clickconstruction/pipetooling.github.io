-- Robot fixtures, the check (v2.9491, punch list #468, step 2, migration *_robot_fixtures_check): on a ZZ bid set
-- Beside me the estimator sees the robot's fixtures by checking them, before the robot's seal. The rule of who may
-- check reads in words: a bid set Blind, a bid left to a person, a live bid while live bids are off, a person
-- switched off and a robot are each refused, and a broken settings row reads as its defaults. The first press opens
-- the check, stamps the run assisted and leaves one line; a second press changes nothing. Every row gets an answer:
-- Right, Wrong count with the right one, Set aside with its reason. The last answer stamps the read checked and
-- writes the step's line once. The robot's count is never written. Take lands her right count on a row she fixed,
-- as a row added and as a row of hers updated, and Undo does not keep that row as edited. A missed row is a fact
-- about the read and writes nothing on her count. Nobody writes an answer or a missed row directly, nobody outside
-- the bid reads or adds one, and no door opens on a sent bid. The setup is the robot_fixtures bed's own.
-- Everything rolls back. Raises on the first failed assertion; ends with "robot_fixtures_check PASSED". See
-- scripts/pgtest-robot-fixtures-check.sh. Never against prod.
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

-- The bid is a ZZ test bid set Beside me, and the robot has not sealed: the check is the way to its fixtures.
UPDATE public.bids SET project_name = 'ZZ Test Brushy Creek Bed', robot_way = 'beside' WHERE id = '00000000-0000-0000-0000-00000000b1d1';
UPDATE public.twin_shadow_runs SET status = 'open', locked_total = NULL, locked_at = NULL WHERE id = '00000000-0000-0000-0000-00000000e001';
DELETE FROM public.app_settings WHERE key = 'robots_beside_v1';

CREATE SCHEMA rfc;
CREATE FUNCTION rfc.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION rfc.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
END $$;
-- The statement must be refused, and its words must hold the given piece (NULL: any refusal).
CREATE FUNCTION rfc.refused(label text, stmt text, piece text DEFAULT NULL) RETURNS void LANGUAGE plpgsql AS $$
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
CREATE FUNCTION rfc.run_words() RETURNS text LANGUAGE sql SECURITY DEFINER AS $$
  SELECT COALESCE((assisted_at IS NOT NULL)::text, 'null') || ' ' || COALESCE(assist_kind, 'none') || ' ' || status
    FROM public.twin_shadow_runs WHERE id = '00000000-0000-0000-0000-00000000e001' $$;
CREATE FUNCTION rfc.ledger(p_like text) RETURNS text LANGUAGE sql SECURITY DEFINER AS $$
  SELECT count(*)::text FROM public.bids_submission_entries WHERE bid_id = '00000000-0000-0000-0000-00000000b1d1' AND notes LIKE p_like $$;
CREATE FUNCTION rfc.rule(p_user uuid) RETURNS text LANGUAGE sql SECURITY DEFINER AS $$
  SELECT COALESCE(public.robots_beside_refusal('00000000-0000-0000-0000-00000000b1d1', p_user), 'allowed') $$;
GRANT USAGE ON SCHEMA rfc TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA rfc TO anon, authenticated, service_role;

-- 1. The rule of who may check, in words.
SELECT rfc.same('an estimator on a ZZ bid set Beside me may check', rfc.rule('00000000-0000-0000-0000-0000000000e1'), 'allowed');
SELECT rfc.same('a robot may not', rfc.rule('00000000-0000-0000-0000-0000000000d1'), 'A robot does not check a robot.');
UPDATE public.bids SET robot_way = 'blind' WHERE id = '00000000-0000-0000-0000-00000000b1d1';
SELECT rfc.same('a bid set Blind is refused', rfc.rule('00000000-0000-0000-0000-0000000000e1'), 'This bid is set Blind. Set it Beside me to check the robot''s fixtures.');
UPDATE public.bids SET robot_way = 'beside', robot_opt_out = true WHERE id = '00000000-0000-0000-0000-00000000b1d1';
SELECT rfc.same('a bid left to a person is refused', rfc.rule('00000000-0000-0000-0000-0000000000e1'), 'This bid is left to you, so no robot is on it.');
UPDATE public.bids SET robot_opt_out = false, project_name = 'Brushy Creek Bed' WHERE id = '00000000-0000-0000-0000-00000000b1d1';
SELECT rfc.same('a live bid is refused while live bids are off', rfc.rule('00000000-0000-0000-0000-0000000000e1'), 'Beside me is for ZZ test bids only, for now.');
UPDATE public.bids SET project_name = 'ZZZ Corp Bed' WHERE id = '00000000-0000-0000-0000-00000000b1d1';
SELECT rfc.same('a name that only starts with the letters is not a ZZ bid', rfc.rule('00000000-0000-0000-0000-0000000000e1'), 'Beside me is for ZZ test bids only, for now.');
INSERT INTO public.app_settings (key, value_text) VALUES ('robots_beside_v1', '{"liveBids":true,"off":[]}');
SELECT rfc.same('live bids on lets a live bid through', rfc.rule('00000000-0000-0000-0000-0000000000e1'), 'allowed');
UPDATE public.app_settings SET value_text = '{"liveBids":true,"off":["00000000-0000-0000-0000-0000000000e1"]}' WHERE key = 'robots_beside_v1';
SELECT rfc.same('a person switched off is refused', rfc.rule('00000000-0000-0000-0000-0000000000e1'), 'Beside me is switched off for you.');
SELECT rfc.same('and nobody else is', rfc.rule('00000000-0000-0000-0000-0000000000a1'), 'allowed');
UPDATE public.app_settings SET value_text = 'not json' WHERE key = 'robots_beside_v1';
SELECT rfc.same('a broken row reads as live bids off', rfc.rule('00000000-0000-0000-0000-0000000000e1'), 'Beside me is for ZZ test bids only, for now.');
UPDATE public.bids SET project_name = '  zz test Brushy Creek Bed' WHERE id = '00000000-0000-0000-0000-00000000b1d1';
SELECT rfc.same('and as on for everyone, on a ZZ bid in any case', rfc.rule('00000000-0000-0000-0000-0000000000e1'), 'allowed');
DELETE FROM public.app_settings WHERE key = 'robots_beside_v1';
UPDATE public.bids SET project_name = 'ZZ Test Brushy Creek Bed' WHERE id = '00000000-0000-0000-0000-00000000b1d1';

-- 2. Nothing is answered before the check is opened, and nobody outside the bid opens it.
SET LOCAL ROLE authenticated;
SELECT rfc.as_user('00000000-0000-0000-0000-0000000000e1');
SELECT rfc.refused('no answer before the check is opened', $q$SELECT public.answer_robot_fixture('00000000-0000-0000-0000-00000000ff01', 'right')$q$, 'Check the robot');
SELECT rfc.refused('no missed row before the check is opened', $q$SELECT public.add_robot_fixture_missed('00000000-0000-0000-0000-00000000dd01', 'Hose bibb', 1)$q$, 'Check the robot');
SELECT rfc.as_user('00000000-0000-0000-0000-0000000000c1');
SELECT rfc.refused('a superintendent outside the bid cannot open the check', $q$SELECT public.open_robot_fixtures_check('00000000-0000-0000-0000-00000000dd01')$q$, 'cannot price');
SELECT rfc.same('and reads nothing of its read', COALESCE(public.robot_fixtures_check_pull('00000000-0000-0000-0000-00000000b1d1')::text, 'null'), 'null');
SELECT rfc.as_user('00000000-0000-0000-0000-0000000000e1');
SELECT rfc.same('she finds the read before the check, with no stamp on it',
  (SELECT (r->>'id') || ' ' || COALESCE(r->>'check_opened_at', 'null') || ' ' || COALESCE(r->>'checked_at', 'null') FROM (SELECT public.robot_fixtures_check_pull('00000000-0000-0000-0000-00000000b1d1') AS r) t),
  '00000000-0000-0000-0000-00000000dd01 null null');
SELECT rfc.same('and the read says the id and three stamps, and nothing else',
  (SELECT string_agg(k, ' ' ORDER BY k) FROM jsonb_object_keys(public.robot_fixtures_check_pull('00000000-0000-0000-0000-00000000b1d1')) k),
  'check_opened_at checked_at id read_at');
SELECT rfc.same('and the run is not assisted yet', rfc.run_words(), 'false none open');

-- 3. The first press opens the check and stamps the run. A second press changes nothing.
SELECT rfc.as_user('00000000-0000-0000-0000-0000000000e1');
SELECT rfc.same('the first press opens the check on five rows',
  (SELECT (r->>'rows') || ' ' || (r->>'first') FROM (SELECT public.open_robot_fixtures_check('00000000-0000-0000-0000-00000000dd01') AS r) t), '5 true');
SELECT rfc.same('the run reads assisted before its seal', rfc.run_words(), 'true fixtures open');
SELECT rfc.same('a second press changes nothing',
  (SELECT (r->>'rows') || ' ' || (r->>'first') FROM (SELECT public.open_robot_fixtures_check('00000000-0000-0000-0000-00000000dd01') AS r) t), '5 false');
SELECT rfc.same('one ledger line for the open', rfc.ledger('[robot fixtures] check opened on 5 %'), '1');
SELECT rfc.same('the read under the check says it is open',
  (SELECT ((r->>'check_opened_at') IS NOT NULL)::text || ' ' || ((r->>'checked_at') IS NULL)::text FROM (SELECT public.robot_fixtures_check_pull('00000000-0000-0000-0000-00000000b1d1') AS r) t), 'true true');
SELECT rfc.same('the read says who opened it',
  (SELECT (check_opened_at IS NOT NULL)::text || ' ' || check_opened_by::text || ' ' || (checked_at IS NULL)::text FROM public.bid_fixture_pulls WHERE id = '00000000-0000-0000-0000-00000000dd01'),
  'true 00000000-0000-0000-0000-0000000000e1 true');

-- 4. Every row gets an answer.
SELECT rfc.same('Right on the water closet',
  (SELECT (r->>'answered') || ' of ' || (r->>'rows') || ' ' || (r->>'checked') FROM (SELECT public.answer_robot_fixture('00000000-0000-0000-0000-00000000ff01', 'right') AS r) t), '1 of 5 false');
SELECT rfc.refused('the robot''s own count is not a wrong count', $q$SELECT public.answer_robot_fixture('00000000-0000-0000-0000-00000000ff03', 'wrong_count', 8)$q$, 'Press Right');
SELECT rfc.refused('a wrong count needs the right one', $q$SELECT public.answer_robot_fixture('00000000-0000-0000-0000-00000000ff03', 'wrong_count')$q$, 'Type the right count');
SELECT rfc.refused('an answer off the list', $q$SELECT public.answer_robot_fixture('00000000-0000-0000-0000-00000000ff03', 'maybe')$q$, 'right, wrong_count or set_aside');
SELECT public.answer_robot_fixture('00000000-0000-0000-0000-00000000ff03', 'wrong_count', 6);
SELECT rfc.refused('set aside needs its reason', $q$SELECT public.answer_robot_fixture('00000000-0000-0000-0000-00000000ff05', 'set_aside')$q$, 'Pick the reason');
SELECT rfc.refused('wrong count is an answer here, not a reason', $q$SELECT public.answer_robot_fixture('00000000-0000-0000-0000-00000000ff05', 'set_aside', NULL, 'wrong_count')$q$, 'Pick the reason');
SELECT public.answer_robot_fixture('00000000-0000-0000-0000-00000000ff05', 'set_aside', NULL, 'by_others');
SELECT public.answer_robot_fixture('00000000-0000-0000-0000-00000000ff04', 'set_aside', NULL, 'not_sure');
SELECT rfc.same('four of five answered: the read is not checked',
  (SELECT (checked_at IS NULL)::text FROM public.bid_fixture_pulls WHERE id = '00000000-0000-0000-0000-00000000dd01'), 'true');
SELECT rfc.same('the last answer checks the read',
  (SELECT (r->>'right') || ' ' || (r->>'fixed') || ' ' || (r->>'set_aside') || ' ' || (r->>'checked') FROM (SELECT public.answer_robot_fixture('00000000-0000-0000-0000-00000000ff02', 'right') AS r) t), '2 1 2 true');
SELECT rfc.same('the read is stamped checked',
  (SELECT (checked_at IS NOT NULL)::text FROM public.bid_fixture_pulls WHERE id = '00000000-0000-0000-0000-00000000dd01'), 'true');
SELECT rfc.same('the robot''s count stands on the row she fixed',
  (SELECT count::text || ' ' || check_count::text || ' ' || check_answer FROM public.bid_fixture_pull_rows WHERE id = '00000000-0000-0000-0000-00000000ff03'), '8.00 6.00 wrong_count');
SELECT rfc.same('a set-aside answer sets the row aside with its reason',
  (SELECT string_agg(tag || ':' || set_aside_reason, ' ' ORDER BY sequence_order) FROM public.bid_fixture_pull_rows WHERE pull_id = '00000000-0000-0000-0000-00000000dd01' AND set_aside_at IS NOT NULL),
  'HB-2:not_sure BFP-1:by_others');
SELECT rfc.same('the step''s line says what the robot had right', rfc.ledger('[robot fixtures] checked 5: 2 right, 1 fixed, 2 set aside. The robot had 40% right as sealed%'), '1');

-- 5. An answer may change until the fixture is in her count. The checked line is written once.
SELECT public.answer_robot_fixture('00000000-0000-0000-0000-00000000ff04', 'right');
SELECT rfc.same('a changed answer lifts the set-aside',
  (SELECT (set_aside_at IS NULL)::text || ' ' || check_answer FROM public.bid_fixture_pull_rows WHERE id = '00000000-0000-0000-0000-00000000ff04'), 'true right');
SELECT public.answer_robot_fixture('00000000-0000-0000-0000-00000000ff04', 'set_aside', NULL, 'not_sure');
SELECT rfc.same('the checked line is written once', rfc.ledger('[robot fixtures] checked %'), '1');

-- 6. Take lands her right count on the row she fixed, and the robot's on the row she called right.
SELECT rfc.same('take adds the two',
  (SELECT (r->>'added') || ' ' || (r->>'updated') FROM (SELECT public.take_robot_fixtures(ARRAY['00000000-0000-0000-0000-00000000ff01', '00000000-0000-0000-0000-00000000ff03']::uuid[], '00000000-0000-0000-0000-00000000ae01', '[]'::jsonb) AS r) t), '2 0');
SELECT rfc.same('her right count landed, not the robot''s',
  (SELECT string_agg(fixture || ':' || count::text, ' ' ORDER BY sequence_order) FROM public.bids_count_rows WHERE bid_id = '00000000-0000-0000-0000-00000000b1d1' AND plan_tag IS NOT NULL),
  'Water closet:5.00 Floor drain:6.00');
SELECT rfc.refused('an answer on a fixture in her count stands', $q$SELECT public.answer_robot_fixture('00000000-0000-0000-0000-00000000ff01', 'wrong_count', 4)$q$, 'in your count already');
SELECT rfc.same('undo takes back the row landed at her count, not kept as edited',
  (SELECT (r->>'removed') || ' ' || (r->>'kept') FROM (SELECT public.untake_robot_fixture_rows('00000000-0000-0000-0000-00000000dd01', ARRAY['00000000-0000-0000-0000-00000000ff03']::uuid[]) AS r) t), '1 0');
-- Her own row was updated to the robot's count: a row she fixed lands her count there too.
SELECT rfc.same('take updates her floor drain to her right count',
  (SELECT (r->>'added') || ' ' || (r->>'updated') FROM (SELECT public.take_robot_fixtures(ARRAY[]::uuid[], '00000000-0000-0000-0000-00000000ae01',
     '[{"row_id": "00000000-0000-0000-0000-00000000ff03", "count_row_id": "00000000-0000-0000-0000-00000000c001"}]'::jsonb) AS r) t), '0 1');
SELECT rfc.same('her floor drain reads her right count',
  (SELECT count::text || ' ' || plan_tag FROM public.bids_count_rows WHERE id = '00000000-0000-0000-0000-00000000c001'), '6.00 FD-1');

-- 7. A row the robot missed is a fact about the read. It writes nothing on her count, and nobody writes one directly.
SELECT rfc.refused('a missed row needs a name', $q$SELECT public.add_robot_fixture_missed('00000000-0000-0000-0000-00000000dd01', '   ', 1)$q$, 'Name the fixture');
SELECT rfc.refused('and a count', $q$SELECT public.add_robot_fixture_missed('00000000-0000-0000-0000-00000000dd01', 'Hose bibb', -1)$q$, 'how many');
SELECT rfc.same('a missed row is written', (SELECT (public.add_robot_fixture_missed('00000000-0000-0000-0000-00000000dd01', '  Hose bibb, east wall ', 1) IS NOT NULL)::text), 'true');
SELECT rfc.same('she reads it, trimmed',
  (SELECT name || ' x ' || count::text FROM public.bid_fixture_missed_rows WHERE pull_id = '00000000-0000-0000-0000-00000000dd01'), 'Hose bibb, east wall x 1.00');
SELECT rfc.same('it writes nothing on her count',
  (SELECT count(*)::text FROM public.bids_count_rows WHERE bid_id = '00000000-0000-0000-0000-00000000b1d1' AND fixture ILIKE 'Hose bibb%'), '0');
SELECT rfc.refused('nobody writes a missed row directly',
  $q$INSERT INTO public.bid_fixture_missed_rows (pull_id, bid_id, name) VALUES ('00000000-0000-0000-0000-00000000dd01', '00000000-0000-0000-0000-00000000b1d1', 'By hand')$q$);
SELECT rfc.refused('nobody writes an answer directly', $q$UPDATE public.bid_fixture_pull_rows SET check_answer = 'right' WHERE id = '00000000-0000-0000-0000-00000000ff02'$q$);
SELECT rfc.as_user('00000000-0000-0000-0000-0000000000c1');
SELECT rfc.same('a superintendent outside the bid reads no missed row',
  (SELECT count(*)::text FROM public.bid_fixture_missed_rows WHERE pull_id = '00000000-0000-0000-0000-00000000dd01'), '0');
SELECT rfc.refused('and adds none', $q$SELECT public.add_robot_fixture_missed('00000000-0000-0000-0000-00000000dd01', 'Hose bibb', 1)$q$, 'cannot price');
SELECT rfc.as_user('00000000-0000-0000-0000-0000000000e1');
SELECT public.remove_robot_fixture_missed((SELECT id FROM public.bid_fixture_missed_rows WHERE pull_id = '00000000-0000-0000-0000-00000000dd01'));
SELECT rfc.same('she takes a missed row back',
  (SELECT count(*)::text FROM public.bid_fixture_missed_rows WHERE pull_id = '00000000-0000-0000-0000-00000000dd01'), '0');

-- 8. A person switched off after the check was opened answers no more.
RESET ROLE;
INSERT INTO public.app_settings (key, value_text) VALUES ('robots_beside_v1', '{"liveBids":false,"off":["00000000-0000-0000-0000-0000000000e1"]}');
SET LOCAL ROLE authenticated;
SELECT rfc.as_user('00000000-0000-0000-0000-0000000000e1');
SELECT rfc.refused('a person switched off answers no more', $q$SELECT public.answer_robot_fixture('00000000-0000-0000-0000-00000000ff02', 'right')$q$, 'switched off for you');
RESET ROLE;
DELETE FROM public.app_settings WHERE key = 'robots_beside_v1';

-- 9. A sent bid's count is the record: no door opens.
UPDATE public.bids SET bid_date_sent = current_date, bid_value = 110000 WHERE id = '00000000-0000-0000-0000-00000000b1d1';
SET LOCAL ROLE authenticated;
SELECT rfc.as_user('00000000-0000-0000-0000-0000000000e1');
SELECT rfc.refused('no answer on a sent bid', $q$SELECT public.answer_robot_fixture('00000000-0000-0000-0000-00000000ff02', 'right')$q$, 'The bid is sent');
SELECT rfc.refused('no missed row on a sent bid', $q$SELECT public.add_robot_fixture_missed('00000000-0000-0000-0000-00000000dd01', 'Hose bibb', 1)$q$, 'The bid is sent');

-- 10. Who may run what.
RESET ROLE;
SELECT rfc.same('nobody signed out runs a door',
  (SELECT string_agg(has_function_privilege('anon', p, 'EXECUTE')::text, ' ') FROM unnest(ARRAY['public.open_robot_fixtures_check(uuid)',
     'public.answer_robot_fixture(uuid, text, numeric, text)', 'public.add_robot_fixture_missed(uuid, text, numeric)', 'public.remove_robot_fixture_missed(uuid)']) p),
  'false false false false');
SELECT rfc.same('a signed-in caller runs all four',
  (SELECT string_agg(has_function_privilege('authenticated', p, 'EXECUTE')::text, ' ') FROM unnest(ARRAY['public.open_robot_fixtures_check(uuid)',
     'public.answer_robot_fixture(uuid, text, numeric, text)', 'public.add_robot_fixture_missed(uuid, text, numeric)', 'public.remove_robot_fixture_missed(uuid)']) p),
  'true true true true');
SELECT rfc.same('the read under the check is a signed-in caller''s alone',
  has_function_privilege('authenticated', 'public.robot_fixtures_check_pull(uuid)', 'EXECUTE')::text || ' ' || has_function_privilege('anon', 'public.robot_fixtures_check_pull(uuid)', 'EXECUTE')::text, 'true false');
SELECT rfc.same('the rule in words is not a door of its own',
  has_function_privilege('authenticated', 'public.robots_beside_refusal(uuid, uuid)', 'EXECUTE')::text, 'false');
SELECT rfc.same('the missed rows are closed by policy', (SELECT relrowsecurity::text FROM pg_class WHERE oid = 'public.bid_fixture_missed_rows'::regclass), 'true');

DO $$ BEGIN RAISE NOTICE 'robot_fixtures_check PASSED'; END $$;
ROLLBACK;
