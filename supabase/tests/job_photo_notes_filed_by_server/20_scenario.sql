-- A job photo's filing is the server's to write (migration *_job_photo_notes_filed_by_server). Sam is a helper on
-- J1's crew and takes the shots. Rosa is the assistant. The sweep is a call with the service role and no sign-in.
-- A signed-in person's new shot starts with no Drive file and no filed time, whatever the call carries, and waits in
-- the bucket at its own place or nowhere. The words, the stage and the Add press land as before. A signed-in
-- person's change keeps the Drive file, the filed time and the bucket place as they were. The sweep files the shot,
-- and files it again. The app's resend of a shot that is already filed keeps the filing. A row moved to another job
-- keeps its place. Everything rolls back. Raises on the first failed assertion; ends with
-- "job_photo_notes_filed_by_server PASSED". See scripts/pgtest-job-photo-notes-filed-by-server.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000005f1a03', 'rosa@filedbyserver.test'),
  ('00000000-0000-0000-0000-0000005f1a07', 'mo@filedbyserver.test'),
  ('00000000-0000-0000-0000-0000005f1a08', 'sam@filedbyserver.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin) VALUES
  ('00000000-0000-0000-0000-0000005f1a03', 'rosa@filedbyserver.test', 'Filing Rosa', 'assistant', false, false),
  ('00000000-0000-0000-0000-0000005f1a07', 'mo@filedbyserver.test', 'Filing Mo', 'master_technician', false, false),
  ('00000000-0000-0000-0000-0000005f1a08', 'sam@filedbyserver.test', 'Filing Sam', 'helpers', false, false)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;

INSERT INTO public.service_types (id, name) VALUES ('00000000-0000-0000-0000-0000005f1b01', 'Filing Plumbing');
INSERT INTO public.customers (id, master_user_id, name) VALUES ('00000000-0000-0000-0000-0000005f1c01', '00000000-0000-0000-0000-0000005f1a07', 'Dana Whitfield');
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, hcp_number, job_name, customer_name, customer_id, bill_to_party, revenue, payments_made, status) VALUES
  ('00000000-0000-0000-0000-0000005f1f01', '00000000-0000-0000-0000-0000005f1a07', '00000000-0000-0000-0000-0000005f1b01', '8201', 'Linda Lou vanity', 'Dana Whitfield', '00000000-0000-0000-0000-0000005f1c01', 'customer', 0, 0, 'working'),
  ('00000000-0000-0000-0000-0000005f1f02', '00000000-0000-0000-0000-0000005f1a07', '00000000-0000-0000-0000-0000005f1b01', '8202', 'Water heater removal', 'Dana Whitfield', '00000000-0000-0000-0000-0000005f1c01', 'customer', 0, 0, 'working');
INSERT INTO public.jobs_ledger_team_members (job_id, user_id) VALUES
  ('00000000-0000-0000-0000-0000005f1f01', '00000000-0000-0000-0000-0000005f1a08') ON CONFLICT DO NOTHING;
INSERT INTO public.clock_sessions (user_id, clocked_in_at, work_date, job_ledger_id) VALUES
  ('00000000-0000-0000-0000-0000005f1a08', now() - interval '1 day', current_date - 1, '00000000-0000-0000-0000-0000005f1f01');

CREATE SCHEMA fbs;
CREATE FUNCTION fbs.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION fbs.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
-- A call with a key and no person: the service role's, or the public key's.
CREATE FUNCTION fbs.as_key(p_role text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('role', p_role)::text, true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', p_role, true);
END $$;
-- No call at all: a migration, a cron job.
CREATE FUNCTION fbs.as_nobody() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
END $$;
-- A write in a few words: "ok", "no row" when the policy hid the row, "refused" by a policy, "held" by the table's own rule.
CREATE FUNCTION fbs.try(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN
  BEGIN
    EXECUTE p_sql; GET DIAGNOSTICS n = ROW_COUNT;
  EXCEPTION
    WHEN insufficient_privilege THEN RETURN 'refused';
    WHEN check_violation THEN RETURN 'held';
  END;
  RETURN CASE WHEN n = 0 THEN 'no row' ELSE 'ok' END;
END $$;
-- What a shot's row holds about where its bytes are, with its words. Definer: the bed reads past the policies.
CREATE FUNCTION fbs.shot(p_id uuid) RETURNS text LANGUAGE sql SECURITY DEFINER AS $$
  SELECT coalesce((SELECT 'job ' || right(job_id::text, 2) || ' · words ' || coalesce(nullif(description, ''), 'none') || ' · added ' || (added_at IS NOT NULL)::text
      || ' · drive ' || coalesce(drive_file_id, 'none') || ' · filed ' || (filed_at IS NOT NULL)::text || ' · bucket ' || coalesce(right(storage_path, 13), 'none')
    FROM public.job_photo_notes WHERE id = p_id), 'no such shot')
$$;
GRANT USAGE ON SCHEMA fbs TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA fbs TO anon, authenticated, service_role;

SET LOCAL ROLE authenticated;

-- 1 · Sam's new shot, as the app sends it and with a Drive file and a filed time the app never sends: it starts with neither.
SELECT fbs.as_user('00000000-0000-0000-0000-0000005f1a08');
SELECT fbs.same('Sam sends a shot that names a Drive file and a filed time', fbs.try($$INSERT INTO public.job_photo_notes (id, job_id, by_user_id, by_name, storage_path, drive_file_id, filed_at)
  VALUES ('00000000-0000-0000-0000-0000005f1e01', '00000000-0000-0000-0000-0000005f1f01', auth.uid(), 'Filing Sam', '00000000-0000-0000-0000-0000005f1f01/00000000-0000-0000-0000-0000005f1e01.jpg', 'not-the-sweeps-file', now())$$), 'ok');
SELECT fbs.same('the shot starts with no Drive file and no filed time, at its own place', fbs.shot('00000000-0000-0000-0000-0000005f1e01'), 'job 01 · words none · added false · drive none · filed false · bucket 0005f1e01.jpg');
SELECT fbs.same('a shot with no bucket place yet is taken', fbs.try($$INSERT INTO public.job_photo_notes (id, job_id, by_user_id, by_name) VALUES ('00000000-0000-0000-0000-0000005f1e02', '00000000-0000-0000-0000-0000005f1f01', auth.uid(), 'Filing Sam')$$), 'ok');
SELECT fbs.same('a shot that names another job''s place is held', fbs.try($$INSERT INTO public.job_photo_notes (id, job_id, by_user_id, by_name, storage_path)
  VALUES ('00000000-0000-0000-0000-0000005f1e03', '00000000-0000-0000-0000-0000005f1f01', auth.uid(), 'Filing Sam', '00000000-0000-0000-0000-0000005f1f02/00000000-0000-0000-0000-0000005f1e03.jpg')$$), 'held');
SELECT fbs.same('a shot that names another shot''s place is held', fbs.try($$INSERT INTO public.job_photo_notes (id, job_id, by_user_id, by_name, storage_path)
  VALUES ('00000000-0000-0000-0000-0000005f1e03', '00000000-0000-0000-0000-0000005f1f01', auth.uid(), 'Filing Sam', '00000000-0000-0000-0000-0000005f1f01/00000000-0000-0000-0000-0000005f1e01.jpg')$$), 'held');
SELECT fbs.same('a shot that names a place past its own is held', fbs.try($$INSERT INTO public.job_photo_notes (id, job_id, by_user_id, by_name, storage_path)
  VALUES ('00000000-0000-0000-0000-0000005f1e03', '00000000-0000-0000-0000-0000005f1f01', auth.uid(), 'Filing Sam', '00000000-0000-0000-0000-0000005f1f01/00000000-0000-0000-0000-0000005f1e03.jpg/x')$$), 'held');

-- 2 · The Add press lands as before, and a change that names a Drive file, a filed time or another place keeps all three.
SELECT fbs.same('Sam presses Add with his words', fbs.try($$UPDATE public.job_photo_notes SET description = 'under the sink', caption = 'under the sink', stage_name = 'Rough in', added_at = now() WHERE id = '00000000-0000-0000-0000-0000005f1e01'$$), 'ok');
SELECT fbs.same('the words and the Add landed', fbs.shot('00000000-0000-0000-0000-0000005f1e01'), 'job 01 · words under the sink · added true · drive none · filed false · bucket 0005f1e01.jpg');
SELECT fbs.same('Sam''s change names a Drive file, a filed time and another place', fbs.try($$UPDATE public.job_photo_notes SET description = 'by the heater', drive_file_id = 'not-the-sweeps-file', filed_at = now(), storage_path = '00000000-0000-0000-0000-0000005f1f02/other.jpg' WHERE id = '00000000-0000-0000-0000-0000005f1e01'$$), 'ok');
SELECT fbs.same('his words landed and the filing is as it was', fbs.shot('00000000-0000-0000-0000-0000005f1e01'), 'job 01 · words by the heater · added true · drive none · filed false · bucket 0005f1e01.jpg');

-- 3 · The sweep, with the service role and no sign-in, files the shot.
SELECT fbs.as_key('service_role');
SET LOCAL ROLE service_role;
SELECT fbs.same('the sweep files the shot', fbs.try($$UPDATE public.job_photo_notes SET drive_file_id = 'the-sweeps-file', filed_at = now(), fail_why = NULL WHERE id = '00000000-0000-0000-0000-0000005f1e01'$$), 'ok');
SELECT fbs.same('the shot is filed', fbs.shot('00000000-0000-0000-0000-0000005f1e01'), 'job 01 · words by the heater · added true · drive the-sweeps-file · filed true · bucket 0005f1e01.jpg');

-- 4 · A filed shot keeps its filing through the taker's change, the office's change and the app's resend.
SET LOCAL ROLE authenticated;
SELECT fbs.as_user('00000000-0000-0000-0000-0000005f1a08');
SELECT fbs.same('Sam edits the words of a filed shot and names another file', fbs.try($$UPDATE public.job_photo_notes SET description = 'by the water heater', drive_file_id = 'another-file', filed_at = NULL, storage_path = NULL WHERE id = '00000000-0000-0000-0000-0000005f1e01'$$), 'ok');
SELECT fbs.same('the words landed and the filing held', fbs.shot('00000000-0000-0000-0000-0000005f1e01'), 'job 01 · words by the water heater · added true · drive the-sweeps-file · filed true · bucket 0005f1e01.jpg');
SELECT fbs.same('the app''s resend of the shot lands on its own row', fbs.try($$INSERT INTO public.job_photo_notes (id, job_id, by_user_id, by_name, bytes, storage_path)
  VALUES ('00000000-0000-0000-0000-0000005f1e01', '00000000-0000-0000-0000-0000005f1f01', auth.uid(), 'Filing Sam', 4096, '00000000-0000-0000-0000-0000005f1f01/00000000-0000-0000-0000-0000005f1e01.jpg')
  ON CONFLICT (id) DO UPDATE SET job_id = EXCLUDED.job_id, by_user_id = EXCLUDED.by_user_id, by_name = EXCLUDED.by_name, bytes = EXCLUDED.bytes, storage_path = EXCLUDED.storage_path$$), 'ok');
SELECT fbs.same('the resend kept the filing', fbs.shot('00000000-0000-0000-0000-0000005f1e01'), 'job 01 · words by the water heater · added true · drive the-sweeps-file · filed true · bucket 0005f1e01.jpg');
SELECT fbs.as_user('00000000-0000-0000-0000-0000005f1a03');
SELECT fbs.same('Rosa edits the words and names another file', fbs.try($$UPDATE public.job_photo_notes SET description = 'water heater, before', drive_file_id = 'another-file', filed_at = NULL WHERE id = '00000000-0000-0000-0000-0000005f1e01'$$), 'ok');
SELECT fbs.same('the office''s words landed and the filing held', fbs.shot('00000000-0000-0000-0000-0000005f1e01'), 'job 01 · words water heater, before · added true · drive the-sweeps-file · filed true · bucket 0005f1e01.jpg');

-- 5 · A row moved to another job, as a combine moves it for the person who pressed, keeps its file and its place.
SELECT fbs.same('Rosa moves the shot to the other job', fbs.try($$UPDATE public.job_photo_notes SET job_id = '00000000-0000-0000-0000-0000005f1f02' WHERE id = '00000000-0000-0000-0000-0000005f1e01'$$), 'ok');
SELECT fbs.same('the shot is on the other job with its file and its first place', fbs.shot('00000000-0000-0000-0000-0000005f1e01'), 'job 02 · words water heater, before · added true · drive the-sweeps-file · filed true · bucket 0005f1e01.jpg');

-- 6 · The public key with no person is not the server. Read past the policies, which give that key no row at all.
RESET ROLE;
SELECT fbs.as_key('anon');
SELECT fbs.same('a call with the public key names another file', fbs.try($$UPDATE public.job_photo_notes SET drive_file_id = 'another-file' WHERE id = '00000000-0000-0000-0000-0000005f1e01'$$), 'ok');
SELECT fbs.same('the filing held', fbs.shot('00000000-0000-0000-0000-0000005f1e01'), 'job 02 · words water heater, before · added true · drive the-sweeps-file · filed true · bucket 0005f1e01.jpg');

-- 7 · The sweep files again after a move (a rename, a refile), and a call with no key at all writes freely.
SELECT fbs.as_key('service_role');
SELECT fbs.same('the sweep files the shot again', fbs.try($$UPDATE public.job_photo_notes SET drive_file_id = 'the-sweeps-second-file' WHERE id = '00000000-0000-0000-0000-0000005f1e01'$$), 'ok');
SELECT fbs.same('the second filing landed', fbs.shot('00000000-0000-0000-0000-0000005f1e01'), 'job 02 · words water heater, before · added true · drive the-sweeps-second-file · filed true · bucket 0005f1e01.jpg');
SELECT fbs.as_nobody();
SELECT fbs.same('a migration writes a row whole', fbs.try($$INSERT INTO public.job_photo_notes (id, job_id, by_name, storage_path, drive_file_id, filed_at)
  VALUES ('00000000-0000-0000-0000-0000005f1e09', '00000000-0000-0000-0000-0000005f1f01', 'Filing Sam', '00000000-0000-0000-0000-0000005f1f01/n9.jpg', 'a-kept-file', now())$$), 'ok');
SELECT fbs.same('the row is as it was written', fbs.shot('00000000-0000-0000-0000-0000005f1e09'), 'job 01 · words none · added false · drive a-kept-file · filed true · bucket 5f1f01/n9.jpg');

-- 8 · A marked copy names the photo it was drawn on (migration *_job_photo_notes_marked_of, punch list #497). Sam
-- takes a shot on J1 and keeps a marked copy of it. A photo is never its own original. The photo as taken cannot be
-- deleted from under its copy, and the two go together in one statement, as the app lets go of an unadded pair.
CREATE FUNCTION fbs.try_tied(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN foreign_key_violation THEN RETURN 'tied';
  END;
  RETURN 'ok';
END $$;
GRANT EXECUTE ON FUNCTION fbs.try_tied(text) TO authenticated;
SET LOCAL ROLE authenticated;
SELECT fbs.as_user('00000000-0000-0000-0000-0000005f1a08');
SELECT fbs.same('Sam takes a shot', fbs.try($$INSERT INTO public.job_photo_notes (id, job_id, by_user_id, by_name, bytes)
  VALUES ('00000000-0000-0000-0000-0000005f1e11', '00000000-0000-0000-0000-0000005f1f01', auth.uid(), 'Filing Sam', 4096)$$), 'ok');
SELECT fbs.same('Sam keeps a marked copy of it', fbs.try($$INSERT INTO public.job_photo_notes (id, job_id, by_user_id, by_name, bytes, marked_of)
  VALUES ('00000000-0000-0000-0000-0000005f1e12', '00000000-0000-0000-0000-0000005f1f01', auth.uid(), 'Filing Sam', 5120, '00000000-0000-0000-0000-0000005f1e11')$$), 'ok');
SELECT fbs.same('the copy names its photo and the photo names none', (SELECT string_agg(right(id::text, 2) || ' of ' || coalesce(right(marked_of::text, 2), 'none'), ' · ' ORDER BY id)
  FROM public.job_photo_notes WHERE id IN ('00000000-0000-0000-0000-0000005f1e11', '00000000-0000-0000-0000-0000005f1e12')), '11 of none · 12 of 11');
SELECT fbs.same('a photo is not its own marked copy', fbs.try($$UPDATE public.job_photo_notes SET marked_of = id WHERE id = '00000000-0000-0000-0000-0000005f1e11'$$), 'held');
SELECT fbs.same('a copy of a photo that is not there is refused', fbs.try_tied($$INSERT INTO public.job_photo_notes (id, job_id, by_user_id, by_name, bytes, marked_of)
  VALUES ('00000000-0000-0000-0000-0000005f1e13', '00000000-0000-0000-0000-0000005f1f01', auth.uid(), 'Filing Sam', 5120, '00000000-0000-0000-0000-0000005f1eff')$$), 'tied');
SELECT fbs.same('the photo as taken stays while its marked copy stands', fbs.try_tied($$DELETE FROM public.job_photo_notes WHERE id = '00000000-0000-0000-0000-0000005f1e11'$$), 'tied');
SELECT fbs.same('the photo and its copy go together', fbs.try($$DELETE FROM public.job_photo_notes WHERE id IN ('00000000-0000-0000-0000-0000005f1e11', '00000000-0000-0000-0000-0000005f1e12')$$), 'ok');
RESET ROLE;
SELECT fbs.as_nobody();
SELECT fbs.same('both rows are gone', (SELECT count(*)::text FROM public.job_photo_notes WHERE id IN ('00000000-0000-0000-0000-0000005f1e11', '00000000-0000-0000-0000-0000005f1e12')), '0');

DO $$ BEGIN RAISE NOTICE 'job_photo_notes_filed_by_server PASSED'; END $$;
ROLLBACK;
