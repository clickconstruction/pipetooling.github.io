-- State roll finds (punch list #454): the table, the check, do not contact and the dev seat's loader, through RLS,
-- inside one transaction that rolls back. Raises on the first failed assertion; ends with
-- "license_roll_finds finds PASSED". See scripts/pgtest-license-roll-finds.sh. Never against prod.
-- Every name, number, company and link is made up.
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000005a1', 'holder@bed.test'),
  ('00000000-0000-0000-0000-0000000005a2', 'master@bed.test'),
  ('00000000-0000-0000-0000-0000000005a3', 'noswitch@bed.test'),
  ('00000000-0000-0000-0000-0000000005a4', 'trainee@bed.test'),
  ('00000000-0000-0000-0000-0000000005a6', 'dev@bed.test');
INSERT INTO public.users (id, email, name, role) VALUES
  ('00000000-0000-0000-0000-0000000005a1', 'holder@bed.test', 'Bed Holder', 'assistant'),
  ('00000000-0000-0000-0000-0000000005a2', 'master@bed.test', 'Bed Master', 'master_technician'),
  ('00000000-0000-0000-0000-0000000005a3', 'noswitch@bed.test', 'Bed No Switch', 'assistant'),
  ('00000000-0000-0000-0000-0000000005a4', 'trainee@bed.test', 'Bed Trainee', 'assistant'),
  ('00000000-0000-0000-0000-0000000005a6', 'dev@bed.test', 'Bed Dev', 'dev')
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name;
UPDATE public.users SET team_prospects_access = true
  WHERE id IN ('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-0000000005a2', '00000000-0000-0000-0000-0000000005a4', '00000000-0000-0000-0000-0000000005a6');
UPDATE public.users SET read_only = true WHERE id = '00000000-0000-0000-0000-0000000005a4';

-- Four made-up licenses: one person at two ranks (same name and ZIP), one of our own, and one more.
INSERT INTO public.license_roll (id, source, trade, license_class, license_number, status, licensed_on, expires_on, last_name, first_name, name_key, zip, county, ours, first_seen_on, last_seen_on) VALUES
  ('00000000-0000-0000-0000-00000005e001', 'tsbpe', 'plumbing', 'journeyman', 'J-90001', 'current', '2014-04-09', '2027-03-31', 'Sample', 'Pat', 'sample|pat||78000', '78000', 'BEXAR', false, '2026-11-21', '2026-11-23'),
  ('00000000-0000-0000-0000-00000005e002', 'tsbpe', 'plumbing', 'master', 'M-90002', 'current', '2026-11-05', '2027-11-05', 'Sample', 'Pat', 'sample|pat||78000', '78000', 'BEXAR', false, '2026-11-21', '2026-11-23'),
  ('00000000-0000-0000-0000-00000005e003', 'tsbpe', 'plumbing', 'journeyman', 'J-90003', 'current', '2019-01-01', '2027-01-31', 'Madeup', 'Lee', 'madeup|lee||78001', '78001', 'HAYS', true, '2026-11-21', '2026-11-23'),
  ('00000000-0000-0000-0000-00000005e004', 'tsbpe', 'plumbing', 'tradesman', 'T-90004', 'current', '2021-06-01', '2027-06-30', 'Invented', 'Sam', 'invented|sam||78002', '78002', 'COMAL', false, '2026-11-21', '2026-11-23');

CREATE SCHEMA bedt;
CREATE FUNCTION bedt.ok(label text, pass boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF pass IS NOT TRUE THEN RAISE EXCEPTION 'FAILED: %', label; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION bedt.as_user(p_id text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', p_id), true);
  PERFORM set_config('request.jwt.claim.sub', p_id, true);
END $$;
-- The list every load in this bed sends. Eight rows, one of each thing the loader does.
CREATE FUNCTION bedt.rows() RETURNS jsonb LANGUAGE sql AS $$
  SELECT '[
    {"license_class":"journeyman","license_number":"J-90001","kind":"phone","value":"(210) 555-0142","owner_kind":"employer","source_url":"permit:00000000-0000-0000-0000-0000000005f1","source_kind":"permit","match_basis":"city_employer","found_on":"2026-11-29","found_by":"Bed search"},
    {"license_class":"journeyman","license_number":"J-90001","kind":"phone","value":"1-210-555-0142","owner_kind":"employer","source_url":"https://staterecords.example/r/1","source_kind":"state_record","match_basis":"license_number","found_on":"2026-11-29","found_by":"Bed search"},
    {"license_class":"tradesman","license_number":"T-90004","kind":"employer","value":"Cedar Fork Plumbing","source_url":"https://listings.example/l/1","source_kind":"listing","match_basis":"name_only","found_on":"2026-11-29","found_by":"Bed search"},
    {"license_class":"journeyman","license_number":"J-99999","kind":"employer","value":"Cedar Fork Plumbing","source_url":"https://cedarfork.example/team","source_kind":"company_site","match_basis":"city_employer","found_on":"2026-11-29","found_by":"Bed search"},
    {"license_class":"journeyman","license_number":"J-90003","kind":"employer","value":"Cedar Fork Plumbing","source_url":"https://cedarfork.example/team","source_kind":"company_site","match_basis":"city_employer","found_on":"2026-11-29","found_by":"Bed search"},
    {"license_class":"tradesman","license_number":"T-90004","kind":"phone","value":"(830) 555-0177","source_url":"https://listings.example/l/2","source_kind":"listing","match_basis":"city_employer","found_on":"2026-11-29","found_by":"Bed search"},
    {"roll_id":"00000000-0000-0000-0000-00000005e002","kind":"employer","value":"Cedar Fork Plumbing","source_url":"https://cedarfork.example/team","source_kind":"company_site","match_basis":"same_person_across_classes","found_on":"2026-11-29","found_by":"Bed search"},
    {"license_class":"tradesman","license_number":"T-90004","kind":"place","value":"New Braunfels","source_url":"https://staterecords.example/r/2","source_kind":"state_record","match_basis":"license_number","found_on":"2026-02-30","found_by":"Bed search"}
  ]'::jsonb;
$$;
GRANT USAGE ON SCHEMA bedt TO authenticated, anon;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA bedt TO authenticated, anon;

-- 0 · the key folds a value as the kernel does.
SELECT bedt.ok('a phone folds to ten digits', public.license_roll_find_key('phone', '(210) 555-0142') = '2105550142');
SELECT bedt.ok('a leading 1 is dropped', public.license_roll_find_key('phone', '1-210-555-0142') = '2105550142');
SELECT bedt.ok('an extension does not move the ten digits', public.license_roll_find_key('phone', '210-555-0142 x12') = '2105550142');
SELECT bedt.ok('an email folds to lower case', public.license_roll_find_key('email', '  Office@CedarFork.Example ') = 'office@cedarfork.example');
SELECT bedt.ok('a name folds to letters, digits and single spaces', public.license_roll_find_key('employer', ' Cedar  Fork Plumbing, L.L.C. ') = 'cedar fork plumbing l l c');

-- 1 · a dev's dry run counts everything and writes nothing.
SELECT bedt.as_user('00000000-0000-0000-0000-0000000005a6');
SET LOCAL ROLE authenticated;
SELECT bedt.ok('the dry run reads eight rows', (SELECT (public.dev_roll_finds_load(jsonb_build_object('rows', bedt.rows()), true) ->> 'read')::int = 8));
SELECT bedt.ok('two are ready, for two licenses', (SELECT (r ->> 'ready')::int = 2 AND (r ->> 'people')::int = 2 AND (r -> 'by_kind' ->> 'phone')::int = 1 AND (r -> 'by_kind' ->> 'employer')::int = 1
  FROM (SELECT public.dev_roll_finds_load(jsonb_build_object('rows', bedt.rows()), true) AS r) x));
SELECT bedt.ok('it holds a second source, a name-only match, a license off the roll and one of our own',
  (SELECT (r -> 'held' ->> 'second_source')::int = 1 AND (r -> 'held' ->> 'doubtful')::int = 1 AND (r -> 'held' ->> 'not_on_roll')::int = 1
      AND (r -> 'held' ->> 'ours')::int = 1 AND (r -> 'held' ->> 'no_contact')::int = 0 AND (r -> 'held' ->> 'already_there')::int = 0
   FROM (SELECT public.dev_roll_finds_load(jsonb_build_object('rows', bedt.rows()), true) AS r) x));
SELECT bedt.ok('it refuses a phone with no owner and a day that is not one, by their place in the list',
  (SELECT (r -> 'held' ->> 'refused')::int = 2 AND r -> 'refusals' -> 0 ->> 'row' = '6' AND r -> 'refusals' -> 1 ->> 'row' = '8'
      AND r -> 'refusals' -> 1 ->> 'why' = 'found_on is not a day, YYYY-MM-DD' AND r -> 'not_on_roll_rows' = '[4]'::jsonb
   FROM (SELECT public.dev_roll_finds_load(jsonb_build_object('rows', bedt.rows()), true) AS r) x));
SELECT bedt.ok('the dry run says so and names no landed count', (SELECT r ->> 'dry_run' = 'true' AND NOT (r ? 'landed')
  FROM (SELECT public.dev_roll_finds_load(jsonb_build_object('rows', bedt.rows()), true) AS r) x));
RESET ROLE;
SELECT bedt.ok('the dry run wrote nothing', (SELECT count(*) = 0 FROM public.license_roll_finds));

-- 2 · the write lands what the dry run named, the strongest source of two.
SELECT bedt.as_user('00000000-0000-0000-0000-0000000005a6');
SET LOCAL ROLE authenticated;
SELECT bedt.ok('the write lands two', (SELECT (r ->> 'landed')::int = 2 AND r ->> 'dry_run' = 'false'
  FROM (SELECT public.dev_roll_finds_load(jsonb_build_object('rows', bedt.rows()), false) AS r) x));
RESET ROLE;
SELECT bedt.ok('two finds are kept', (SELECT count(*) = 2 FROM public.license_roll_finds));
SELECT bedt.ok('the phone kept is the state record''s, keyed by its ten digits, loaded by the dev',
  (SELECT count(*) = 1 FROM public.license_roll_finds
   WHERE roll_id = '00000000-0000-0000-0000-00000005e001' AND kind = 'phone' AND source_kind = 'state_record' AND value_key = '2105550142'
     AND owner_kind = 'employer' AND verdict IS NULL AND checked_at IS NULL AND loaded_by = '00000000-0000-0000-0000-0000000005a6'));

-- 3 · the same list again lands nothing: all three clean rows are already there.
SELECT bedt.as_user('00000000-0000-0000-0000-0000000005a6');
SET LOCAL ROLE authenticated;
SELECT bedt.ok('a second load finds them already there', (SELECT (r ->> 'ready')::int = 0 AND (r -> 'held' ->> 'already_there')::int = 3 AND (r ->> 'landed')::int = 0
  FROM (SELECT public.dev_roll_finds_load(jsonb_build_object('rows', bedt.rows()), false) AS r) x));
DO $$
BEGIN
  BEGIN
    PERFORM public.dev_roll_finds_load('{"rows":[]}'::jsonb, true);
    RAISE EXCEPTION 'FAILED: an empty list was taken';
  EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'ok: an empty list is refused';
  END;
END $$;
DO $$
BEGIN
  BEGIN
    PERFORM public.dev_roll_finds_load(bedt.rows(), true);
    RAISE EXCEPTION 'FAILED: a bare list was taken';
  EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'ok: a bare list, with no rows key, is refused';
  END;
END $$;
RESET ROLE;
SELECT bedt.ok('still two finds', (SELECT count(*) = 2 FROM public.license_roll_finds));

-- 4 · a holder reads the finds and checks one. Who and when are the server's. Nothing else can be written.
SELECT bedt.as_user('00000000-0000-0000-0000-0000000005a1');
SET LOCAL ROLE authenticated;
SELECT bedt.ok('a holder reads both finds', (SELECT count(*) = 2 FROM public.license_roll_finds));
DO $$
BEGIN
  BEGIN
    PERFORM public.dev_roll_finds_load(jsonb_build_object('rows', bedt.rows()), true);
    RAISE EXCEPTION 'FAILED: a holder who is no dev ran the loader';
  EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok: only a dev runs the loader';
  END;
END $$;
UPDATE public.license_roll_finds SET verdict = 'right' WHERE kind = 'phone';
SELECT bedt.ok('the check is stamped with the caller and now', (SELECT verdict = 'right' AND checked_by = '00000000-0000-0000-0000-0000000005a1'
  AND checked_by_name = 'Bed Holder' AND checked_at > now() - interval '1 hour' FROM public.license_roll_finds WHERE kind = 'phone'));
UPDATE public.license_roll_finds SET verdict = NULL WHERE kind = 'phone';
SELECT bedt.ok('a check taken back clears who and when', (SELECT verdict IS NULL AND checked_by IS NULL AND checked_by_name = '' AND checked_at IS NULL
  FROM public.license_roll_finds WHERE kind = 'phone'));
UPDATE public.license_roll_finds SET verdict = 'wrong' WHERE kind = 'employer';
SELECT bedt.ok('a find can be set aside as wrong', (SELECT verdict = 'wrong' AND checked_at IS NOT NULL FROM public.license_roll_finds WHERE kind = 'employer'));
DO $$
BEGIN
  BEGIN
    UPDATE public.license_roll_finds SET value = '(210) 555-0199' WHERE kind = 'phone';
    RAISE EXCEPTION 'FAILED: a holder changed a find''s value';
  EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok: a holder cannot change a find''s value';
  END;
END $$;
DO $$
BEGIN
  BEGIN
    UPDATE public.license_roll_finds SET checked_by_name = 'Someone Else' WHERE kind = 'employer';
    RAISE EXCEPTION 'FAILED: a holder wrote who checked';
  EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok: a holder cannot write who checked';
  END;
END $$;
DO $$
BEGIN
  BEGIN
    INSERT INTO public.license_roll_finds (roll_id, kind, value, source_url, source_kind, match_basis, found_on)
    VALUES ('00000000-0000-0000-0000-00000005e004', 'place', 'Seguin', 'https://staterecords.example/r/3', 'state_record', 'license_number', '2026-11-29');
    RAISE EXCEPTION 'FAILED: a holder inserted a find';
  EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok: a holder cannot insert a find';
  END;
END $$;
DO $$
BEGIN
  BEGIN
    DELETE FROM public.license_roll_finds;
    RAISE EXCEPTION 'FAILED: a holder deleted a find';
  EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok: a holder cannot delete a find';
  END;
END $$;
RESET ROLE;

-- 5 · the table itself refuses a match by name alone, a line with no owner and a source that is neither a page nor a
-- permit we hold, whoever writes.
DO $$
BEGIN
  BEGIN
    INSERT INTO public.license_roll_finds (roll_id, kind, value, source_url, source_kind, match_basis, found_on)
    VALUES ('00000000-0000-0000-0000-00000005e004', 'place', 'Seguin', 'roll:license_roll.company', 'state_record', 'license_number', '2026-11-29');
    RAISE EXCEPTION 'FAILED: a source that is not a page was kept';
  EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok: the table refuses a source that is neither a page nor permit:<id>';
  END;
END $$;
DO $$
BEGIN
  BEGIN
    INSERT INTO public.license_roll_finds (roll_id, kind, value, source_url, source_kind, match_basis, found_on)
    VALUES ('00000000-0000-0000-0000-00000005e004', 'employer', 'Cedar Fork Plumbing', 'https://listings.example/l/1', 'listing', 'name_only', '2026-11-29');
    RAISE EXCEPTION 'FAILED: a match by name alone was kept';
  EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok: the table refuses a match by name alone';
  END;
END $$;
DO $$
BEGIN
  BEGIN
    INSERT INTO public.license_roll_finds (roll_id, kind, value, source_url, source_kind, match_basis, found_on)
    VALUES ('00000000-0000-0000-0000-00000005e004', 'phone', '(830) 555-0177', 'https://listings.example/l/2', 'listing', 'city_employer', '2026-11-29');
    RAISE EXCEPTION 'FAILED: a phone with no owner was kept';
  EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok: the table refuses a phone that does not say whose line it is';
  END;
END $$;
DO $$
BEGIN
  BEGIN
    INSERT INTO public.license_roll_finds (roll_id, kind, value, owner_kind, source_url, source_kind, match_basis, found_on)
    VALUES ('00000000-0000-0000-0000-00000005e004', 'phone', '(830) 555-0177', 'person', 'https://listings.example/l/2', 'listing', 'city_employer', '2026-11-29');
    RAISE EXCEPTION 'FAILED: a person''s own line was kept';
  EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok: the table has no place for a person''s own line';
  END;
END $$;

-- 6 · a person without the switch reads nothing and checks nothing. A training account reads and checks nothing.
SELECT bedt.as_user('00000000-0000-0000-0000-0000000005a3');
SET LOCAL ROLE authenticated;
SELECT bedt.ok('no switch reads no find', (SELECT count(*) = 0 FROM public.license_roll_finds));
UPDATE public.license_roll_finds SET verdict = 'right';
SELECT bedt.ok('no switch reads no mark', (SELECT count(*) = 0 FROM public.license_roll_no_contact));
RESET ROLE;
SELECT bedt.ok('no switch checked nothing', (SELECT count(*) = 0 FROM public.license_roll_finds WHERE verdict = 'right'));
SELECT bedt.as_user('00000000-0000-0000-0000-0000000005a4');
SET LOCAL ROLE authenticated;
SELECT bedt.ok('the trainee reads the finds', (SELECT count(*) = 2 FROM public.license_roll_finds));
DO $$
BEGIN
  BEGIN
    UPDATE public.license_roll_finds SET verdict = 'right' WHERE kind = 'phone';
  EXCEPTION WHEN insufficient_privilege OR raise_exception THEN NULL;
  END;
END $$;
RESET ROLE;
SELECT bedt.ok('a training account checked nothing', (SELECT count(*) = 0 FROM public.license_roll_finds WHERE verdict = 'right'));

-- 7 · do not contact: a holder sets it with a note, the loader then holds the person's finds by number and by name
-- and ZIP, a holder who is no master cannot lift it, and a master can.
SELECT bedt.as_user('00000000-0000-0000-0000-0000000005a1');
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  BEGIN
    INSERT INTO public.license_roll_no_contact (source, license_class, license_number, name_key, note) VALUES ('tsbpe', 'journeyman', 'J-90001', 'sample|pat||78000', '   ');
    RAISE EXCEPTION 'FAILED: a mark with no note was kept';
  EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok: a mark needs a note';
  END;
END $$;
INSERT INTO public.license_roll_no_contact (source, license_class, license_number, name_key, shown_as, note, noted_by, noted_by_name, noted_at)
VALUES ('tsbpe', 'journeyman', 'J-90001', 'sample|pat||78000', 'Pat Sample, journeyman J-90001', '  Asked by phone.  ', '00000000-0000-0000-0000-0000000005a2', 'Someone Else', '2001-01-01');
SELECT bedt.ok('the mark is stamped with the caller, and trimmed', (SELECT noted_by = '00000000-0000-0000-0000-0000000005a1' AND noted_by_name = 'Bed Holder'
  AND noted_at > now() - interval '1 hour' AND note = 'Asked by phone.' FROM public.license_roll_no_contact));
DELETE FROM public.license_roll_no_contact;
SELECT bedt.ok('a holder who is no master lifts nothing', (SELECT count(*) = 1 FROM public.license_roll_no_contact));
RESET ROLE;
SELECT bedt.as_user('00000000-0000-0000-0000-0000000005a6');
SET LOCAL ROLE authenticated;
SELECT bedt.ok('the loader holds a new find for the person, on their other license too',
  (SELECT (r ->> 'ready')::int = 0 AND (r -> 'held' ->> 'no_contact')::int = 2
   FROM (SELECT public.dev_roll_finds_load('{"rows":[
     {"license_class":"journeyman","license_number":"J-90001","kind":"place","value":"Seguin","source_url":"https://staterecords.example/r/4","source_kind":"state_record","match_basis":"license_number","found_on":"2026-11-29"},
     {"license_class":"master","license_number":"M-90002","kind":"place","value":"Seguin","source_url":"https://staterecords.example/r/4","source_kind":"state_record","match_basis":"license_number","found_on":"2026-11-29"}
   ]}'::jsonb, true) AS r) x));
RESET ROLE;
SELECT bedt.as_user('00000000-0000-0000-0000-0000000005a2');
SET LOCAL ROLE authenticated;
DELETE FROM public.license_roll_no_contact WHERE license_number = 'J-90001';
SELECT bedt.ok('a master lifts the mark', (SELECT count(*) = 0 FROM public.license_roll_no_contact));
RESET ROLE;

-- 8 · Leave off takes the person's finds with their rows.
SELECT bedt.as_user('00000000-0000-0000-0000-0000000005a1');
SET LOCAL ROLE authenticated;
SELECT bedt.ok('Leave off takes both rows', (SELECT (public.license_roll_leave_off('00000000-0000-0000-0000-00000005e001', 'Asked by phone.') ->> 'taken_off')::int = 2));
RESET ROLE;
SELECT bedt.ok('their finds went with the rows', (SELECT count(*) = 0 FROM public.license_roll_finds));

-- 9 · nobody signed out reads a find or runs the loader.
SET LOCAL ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM public.dev_roll_finds_load('{"rows":[{"kind":"place"}]}'::jsonb, true);
    RAISE EXCEPTION 'FAILED: anon ran the loader';
  EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok: anon cannot run the loader';
  END;
END $$;
DO $$
BEGIN
  BEGIN
    PERFORM count(*) FROM public.license_roll_finds;
    RAISE EXCEPTION 'FAILED: anon read the finds';
  EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok: anon cannot read the finds';
  END;
END $$;
RESET ROLE;

SELECT 'license_roll_finds finds PASSED';
ROLLBACK;
