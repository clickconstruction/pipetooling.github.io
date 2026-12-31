-- Bid photos (punch list #306 PRs 1, 2 and 9, migrations *_bid_photos, *_photo_save_bid_photos and
-- *_uploaded_photos_bid_branch, with the view's *_uploaded_photos_message_job_join): the table's gate is the bid's own, read through bids
-- under the caller's RLS. Whoever reads a bid reads its photos and adds one as themselves; a primary only on a bid
-- they estimate, manage or made; a subcontractor, a superintendent and a primary on no bid read nothing and add
-- nothing. The adder and the office change a photo; an estimator does not change another's. Only an un-added shot of
-- one's own is deleted. A training account writes nothing; a twin writes only on a bid of its own. One Drive file makes
-- one row. The view uploaded_photos lists a bid's photo that stands under that same gate and no wider: the office and
-- an estimator read it, a primary only on a bid of their own, and a subcontractor, a superintendent and a primary on
-- no bid read none; a picture a text already carries is listed once for every reader. The bucket's objects follow the same gate from the path's first folder, and a path that is not a bid's is
-- refused as a row-level violation, never a cast error. Fixtures are written as postgres; the tries run as each account
-- under RLS; everything rolls back. Raises on the first failed assertion; ends with "bid_photos PASSED". See
-- scripts/pgtest-bid-photos.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

-- Dee is a dev, Ann an assistant, Eve an estimator, Pat a primary who manages bid A, Quinn a primary on no bid,
-- Sam a subcontractor, Sue a superintendent, Tess an estimator in training, Tom an estimator twin with bid T.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000306a001', 'dee@bidphotos.test'),
  ('00000000-0000-0000-0000-00000306a002', 'ann@bidphotos.test'),
  ('00000000-0000-0000-0000-00000306a003', 'eve@bidphotos.test'),
  ('00000000-0000-0000-0000-00000306a004', 'pat@bidphotos.test'),
  ('00000000-0000-0000-0000-00000306a005', 'quinn@bidphotos.test'),
  ('00000000-0000-0000-0000-00000306a006', 'sam@bidphotos.test'),
  ('00000000-0000-0000-0000-00000306a007', 'sue@bidphotos.test'),
  ('00000000-0000-0000-0000-00000306a008', 'tess@bidphotos.test'),
  ('00000000-0000-0000-0000-00000306a009', 'tom@bidphotos.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin) VALUES
  ('00000000-0000-0000-0000-00000306a001', 'dee@bidphotos.test', 'Dee Dev', 'dev', false, false),
  ('00000000-0000-0000-0000-00000306a002', 'ann@bidphotos.test', 'Ann Assistant', 'assistant', false, false),
  ('00000000-0000-0000-0000-00000306a003', 'eve@bidphotos.test', 'Eve Estimator', 'estimator', false, false),
  ('00000000-0000-0000-0000-00000306a004', 'pat@bidphotos.test', 'Pat Primary', 'primary', false, false),
  ('00000000-0000-0000-0000-00000306a005', 'quinn@bidphotos.test', 'Quinn Primary', 'primary', false, false),
  ('00000000-0000-0000-0000-00000306a006', 'sam@bidphotos.test', 'Sam Sub', 'subcontractor', false, false),
  ('00000000-0000-0000-0000-00000306a007', 'sue@bidphotos.test', 'Sue Super', 'superintendent', false, false),
  ('00000000-0000-0000-0000-00000306a008', 'tess@bidphotos.test', 'Tess Training', 'estimator', true, false),
  ('00000000-0000-0000-0000-00000306a009', 'tom@bidphotos.test', 'Tom Twin', 'estimator', false, true)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;
INSERT INTO public.service_types (id, name) VALUES ('00000000-0000-0000-0000-00000306f001', 'Bid Photos Bed Work');
-- Bid A: Eve made it, Pat manages it. Bid B: Eve's alone. Bid T: the twin's own.
INSERT INTO public.bids (id, created_by, account_manager_id, service_type_id, project_name) VALUES
  ('00000000-0000-0000-0000-00000306b001', '00000000-0000-0000-0000-00000306a003', '00000000-0000-0000-0000-00000306a004', '00000000-0000-0000-0000-00000306f001', 'Bid photos bed A'),
  ('00000000-0000-0000-0000-00000306b002', '00000000-0000-0000-0000-00000306a003', NULL, '00000000-0000-0000-0000-00000306f001', 'Bid photos bed B'),
  ('00000000-0000-0000-0000-00000306b003', '00000000-0000-0000-0000-00000306a009', NULL, '00000000-0000-0000-0000-00000306f001', 'Bid photos bed T');
-- One photo on B, Eve's, already added: what a primary off the bid must not see.
INSERT INTO public.bid_photos (id, bid_id, by_user_id, by_name, added_at, storage_path) VALUES
  ('00000000-0000-0000-0000-00000306c900', '00000000-0000-0000-0000-00000306b002', '00000000-0000-0000-0000-00000306a003', 'Eve Estimator', now(), '00000000-0000-0000-0000-00000306b002/00000000-0000-0000-0000-00000306c900.jpg');

CREATE SCHEMA bp;
GRANT USAGE ON SCHEMA bp TO authenticated;
CREATE FUNCTION bp.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
-- The claims PostgREST would set for a signed-in account, for the rest of the transaction.
CREATE FUNCTION bp.sign_in(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
END $$;
CREATE FUNCTION bp.sign_out() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
END $$;
-- What a write does under the caller's RLS: 'rows N', or the sqlstate it raised (42501 is a row-level violation).
CREATE FUNCTION bp.try(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n bigint;
BEGIN
  EXECUTE p_sql;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN 'rows ' || n;
EXCEPTION WHEN OTHERS THEN
  RETURN SQLSTATE;
END $$;
-- A write that must not land, whatever refuses it (a policy's 42501, a training trigger's own code).
CREATE FUNCTION bp.refused(p_sql text) RETURNS text LANGUAGE sql AS $$
  SELECT CASE WHEN t.r LIKE 'rows %' AND t.r <> 'rows 0' THEN 'landed' ELSE 'refused' END FROM (SELECT bp.try(p_sql) AS r) t
$$;
-- A photo's row, read past RLS.
CREATE FUNCTION bp.photo(p_id uuid) RETURNS text LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT name || ' · ' || CASE WHEN removed_at IS NULL THEN 'stands' ELSE 'removed' END FROM public.bid_photos WHERE id = p_id), 'gone')
$$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA bp TO authenticated;

-- The structure: RLS is on, and the four fences reached the new table.
SELECT bp.same('row security is on', (SELECT relrowsecurity::text FROM pg_class WHERE oid = 'public.bid_photos'::regclass), 'true');
SELECT bp.same('the twin fence and the archived fence are on the table', (
  SELECT count(*)::text FROM pg_policies WHERE schemaname = 'public' AND tablename = 'bid_photos'
    AND policyname IN ('digital_twin_write_fence_insert', 'digital_twin_write_fence_update', 'digital_twin_write_fence_delete', 'archived_fence')
), '4');
SELECT bp.same('the bucket is private, 2 MB, images only', (SELECT public::text || ' ' || file_size_limit::text || ' ' || array_to_string(allowed_mime_types, ',') FROM storage.buckets WHERE id = 'bid-photos'), 'false 2097152 image/jpeg,image/png,image/webp');

-- The sweep's ground (PR 2, migration *_photo_save_bid_photos): the column it stamps, the index it reads by, and one
-- cron row that still names every source and now a bid photo due a try.
SELECT bp.same('bid_photos carries tried_at', (SELECT data_type FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'bid_photos' AND column_name = 'tried_at'), 'timestamp with time zone');
SELECT bp.same('the unfiled index leaves a removed photo out', (SELECT (indexdef LIKE '%removed_at IS NULL%')::text FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'bid_photos_unfiled_idx'), 'true');
SELECT bp.same('one photo-save cron, every five minutes', (SELECT count(*)::text || ' ' || min(schedule) FROM cron.job WHERE jobname = 'photo-save'), '1 */5 * * * *');
SELECT bp.same('it still names the nine sources before this one', (
  SELECT bool_and(j.command LIKE '%public.' || t || ' %')::text
  FROM cron.job j, unnest(ARRAY['photo_saves', 'job_box_photos', 'report_photos', 'stage_checklist_answers', 'job_photo_notes', 'machine_check_photos', 'stage_checklist_records', 'task_photos', 'counter_ticket_pages']) t
  WHERE j.jobname = 'photo-save'
), 'true');
SELECT bp.same('and a bid photo that is added, in the bucket, not removed and due a try', (
  SELECT (command LIKE '%public.bid_photos%' AND command LIKE '%added_at IS NOT NULL AND removed_at IS NULL%' AND command LIKE '%tried_at IS NULL OR tried_at < now() - interval ''1 hour''%')::text
  FROM cron.job WHERE jobname = 'photo-save'
), 'true');

SET ROLE authenticated;

-- Eve, an estimator: reads, adds as herself, never as someone else.
SELECT bp.sign_in('00000000-0000-0000-0000-00000306a003');
SELECT bp.same('Eve reads the photo on B', (SELECT count(*) FROM public.bid_photos WHERE bid_id = '00000000-0000-0000-0000-00000306b002')::text, '1');
SELECT bp.same('Eve adds a photo to A as herself', bp.try($q$
  INSERT INTO public.bid_photos (id, bid_id, by_user_id, by_name, name, storage_path)
  VALUES ('00000000-0000-0000-0000-00000306c001', '00000000-0000-0000-0000-00000306b001', '00000000-0000-0000-0000-00000306a003', 'Eve Estimator', 'Mechanical room', '00000000-0000-0000-0000-00000306b001/00000000-0000-0000-0000-00000306c001.jpg')
$q$), 'rows 1');
SELECT bp.same('Eve cannot add one in Dee''s name', bp.try($q$
  INSERT INTO public.bid_photos (bid_id, by_user_id) VALUES ('00000000-0000-0000-0000-00000306b001', '00000000-0000-0000-0000-00000306a001')
$q$), '42501');
SELECT bp.same('Eve takes a second shot she has not added', bp.try($q$
  INSERT INTO public.bid_photos (id, bid_id, by_user_id) VALUES ('00000000-0000-0000-0000-00000306c002', '00000000-0000-0000-0000-00000306b001', '00000000-0000-0000-0000-00000306a003')
$q$), 'rows 1');
SELECT bp.same('Eve presses Add on the first', bp.try($q$UPDATE public.bid_photos SET added_at = now() WHERE id = '00000000-0000-0000-0000-00000306c001'$q$), 'rows 1');
SELECT bp.same('an added photo is not deleted, even by its adder', bp.try($q$DELETE FROM public.bid_photos WHERE id = '00000000-0000-0000-0000-00000306c001'$q$), 'rows 0');
SELECT bp.same('Eve puts the shot in the bucket under bid A', bp.try($q$
  INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('bid-photos', '00000000-0000-0000-0000-00000306b001/00000000-0000-0000-0000-00000306c001.jpg', '00000000-0000-0000-0000-00000306a003')
$q$), 'rows 1');
SELECT bp.same('a path that is not a bid''s is refused, not an error', bp.try($q$
  INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('bid-photos', 'not-a-bid/shot.jpg', '00000000-0000-0000-0000-00000306a003')
$q$), '42501');
SELECT bp.same('a path with no folder is refused too', bp.try($q$
  INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('bid-photos', 'shot.jpg', '00000000-0000-0000-0000-00000306a003')
$q$), '42501');

-- Pat, a primary who manages A: A is theirs, B is not.
SELECT bp.sign_in('00000000-0000-0000-0000-00000306a004');
SELECT bp.same('Pat reads A''s photos', (SELECT count(*) FROM public.bid_photos WHERE bid_id = '00000000-0000-0000-0000-00000306b001')::text, '2');
SELECT bp.same('Pat reads none of B''s', (SELECT count(*) FROM public.bid_photos WHERE bid_id = '00000000-0000-0000-0000-00000306b002')::text, '0');
SELECT bp.same('Pat adds a photo to A', bp.try($q$
  INSERT INTO public.bid_photos (id, bid_id, by_user_id, by_name, name, added_at)
  VALUES ('00000000-0000-0000-0000-00000306c003', '00000000-0000-0000-0000-00000306b001', '00000000-0000-0000-0000-00000306a004', 'Pat Primary', 'Gas meter', now())
$q$), 'rows 1');
SELECT bp.same('Pat cannot add one to B', bp.try($q$
  INSERT INTO public.bid_photos (bid_id, by_user_id) VALUES ('00000000-0000-0000-0000-00000306b002', '00000000-0000-0000-0000-00000306a004')
$q$), '42501');
SELECT bp.same('Pat does not rename Eve''s photo', bp.try($q$UPDATE public.bid_photos SET name = 'Mine now' WHERE id = '00000000-0000-0000-0000-00000306c001'$q$), 'rows 0');
SELECT bp.same('Pat does not delete Eve''s un-added shot', bp.try($q$DELETE FROM public.bid_photos WHERE id = '00000000-0000-0000-0000-00000306c002'$q$), 'rows 0');
SELECT bp.same('Pat puts a shot in the bucket under A', bp.try($q$
  INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('bid-photos', '00000000-0000-0000-0000-00000306b001/00000000-0000-0000-0000-00000306c003.jpg', '00000000-0000-0000-0000-00000306a004')
$q$), 'rows 1');
SELECT bp.same('and none under B', bp.try($q$
  INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('bid-photos', '00000000-0000-0000-0000-00000306b002/00000000-0000-0000-0000-00000306c004.jpg', '00000000-0000-0000-0000-00000306a004')
$q$), '42501');
SELECT bp.same('Pat reads A''s two objects', (SELECT count(*) FROM storage.objects WHERE bucket_id = 'bid-photos')::text, '2');

-- Eve again: an estimator changes her own, not Pat's, and discards her un-added shot.
SELECT bp.sign_in('00000000-0000-0000-0000-00000306a003');
SELECT bp.same('Eve renames her own photo', bp.try($q$UPDATE public.bid_photos SET name = 'Mechanical room north' WHERE id = '00000000-0000-0000-0000-00000306c001'$q$), 'rows 1');
SELECT bp.same('Eve does not change Pat''s', bp.try($q$UPDATE public.bid_photos SET name = 'Mine now' WHERE id = '00000000-0000-0000-0000-00000306c003'$q$), 'rows 0');
SELECT bp.same('Eve discards her un-added shot', bp.try($q$DELETE FROM public.bid_photos WHERE id = '00000000-0000-0000-0000-00000306c002'$q$), 'rows 1');
SELECT bp.same('Eve deletes her own object and not Pat''s', bp.try($q$DELETE FROM storage.objects WHERE bucket_id = 'bid-photos'$q$), 'rows 1');

-- Ann, the office: removes anyone's photo, and the row stays for an Undo.
SELECT bp.sign_in('00000000-0000-0000-0000-00000306a002');
SELECT bp.same('Ann removes Pat''s photo', bp.try($q$UPDATE public.bid_photos SET removed_at = now(), removed_by = '00000000-0000-0000-0000-00000306a002' WHERE id = '00000000-0000-0000-0000-00000306c003'$q$), 'rows 1');
SELECT bp.same('the row stays', bp.photo('00000000-0000-0000-0000-00000306c003'), 'Gas meter · removed');
SELECT bp.same('Ann brings it back', bp.try($q$UPDATE public.bid_photos SET removed_at = NULL, removed_by = NULL WHERE id = '00000000-0000-0000-0000-00000306c003'$q$), 'rows 1');

-- Quinn (a primary on no bid), Sam (a subcontractor) and Sue (a superintendent): nothing to read, nothing to add.
SELECT bp.sign_in('00000000-0000-0000-0000-00000306a005');
SELECT bp.same('Quinn reads no photo', (SELECT count(*) FROM public.bid_photos)::text, '0');
SELECT bp.same('Quinn cannot add one to A', bp.try($q$INSERT INTO public.bid_photos (bid_id, by_user_id) VALUES ('00000000-0000-0000-0000-00000306b001', '00000000-0000-0000-0000-00000306a005')$q$), '42501');
SELECT bp.sign_in('00000000-0000-0000-0000-00000306a006');
SELECT bp.same('Sam reads no photo', (SELECT count(*) FROM public.bid_photos)::text, '0');
SELECT bp.same('Sam cannot add one', bp.try($q$INSERT INTO public.bid_photos (bid_id, by_user_id) VALUES ('00000000-0000-0000-0000-00000306b001', '00000000-0000-0000-0000-00000306a006')$q$), '42501');
SELECT bp.same('Sam reads no object', (SELECT count(*) FROM storage.objects WHERE bucket_id = 'bid-photos')::text, '0');
SELECT bp.same('Sam cannot put one in the bucket', bp.try($q$
  INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('bid-photos', '00000000-0000-0000-0000-00000306b001/00000000-0000-0000-0000-00000306c005.jpg', '00000000-0000-0000-0000-00000306a006')
$q$), '42501');
SELECT bp.sign_in('00000000-0000-0000-0000-00000306a007');
SELECT bp.same('Sue reads no photo', (SELECT count(*) FROM public.bid_photos)::text, '0');
SELECT bp.same('Sue cannot add one', bp.try($q$INSERT INTO public.bid_photos (bid_id, by_user_id) VALUES ('00000000-0000-0000-0000-00000306b001', '00000000-0000-0000-0000-00000306a007')$q$), '42501');

-- Tess, in training: sees the photos, writes nothing.
SELECT bp.sign_in('00000000-0000-0000-0000-00000306a008');
SELECT bp.same('Tess reads A''s photos', (SELECT count(*) FROM public.bid_photos WHERE bid_id = '00000000-0000-0000-0000-00000306b001')::text, '2');
SELECT bp.same('Tess cannot add one', bp.refused($q$INSERT INTO public.bid_photos (bid_id, by_user_id) VALUES ('00000000-0000-0000-0000-00000306b001', '00000000-0000-0000-0000-00000306a008')$q$), 'refused');

-- Tom, a twin: writes on a bid of its own and nowhere else.
SELECT bp.sign_in('00000000-0000-0000-0000-00000306a009');
SELECT bp.same('Tom cannot add a photo to Eve''s bid', bp.try($q$INSERT INTO public.bid_photos (bid_id, by_user_id) VALUES ('00000000-0000-0000-0000-00000306b001', '00000000-0000-0000-0000-00000306a009')$q$), '42501');
SELECT bp.same('Tom adds one to its own bid', bp.try($q$INSERT INTO public.bid_photos (bid_id, by_user_id) VALUES ('00000000-0000-0000-0000-00000306b003', '00000000-0000-0000-0000-00000306a009')$q$), 'rows 1');

SELECT bp.sign_out();
RESET ROLE;

-- The service role's adoption: one Drive file, one row.
INSERT INTO public.bid_photos (bid_id, name, drive_file_id, added_at, filed_at) VALUES ('00000000-0000-0000-0000-00000306b001', 'From Drive', 'drive-file-306', now(), now());
SELECT bp.same('the same Drive file is not adopted twice', bp.try($q$INSERT INTO public.bid_photos (bid_id, name, drive_file_id) VALUES ('00000000-0000-0000-0000-00000306b001', 'From Drive again', 'drive-file-306')$q$), '23505');
-- The view (PR 9, migration *_uploaded_photos_bid_branch): uploaded_photos lists a bid's photo that stands, under the
-- table's own gate. Three more rows on A, written as postgres: a photo that was removed, a picture the bid's window
-- took on from its Drive folder, and the text that picture came in on, which already carries the same Drive file.
INSERT INTO public.bid_photos (id, bid_id, by_user_id, by_name, name, added_at, removed_at) VALUES
  ('00000000-0000-0000-0000-00000306c010', '00000000-0000-0000-0000-00000306b001', '00000000-0000-0000-0000-00000306a003', 'Eve Estimator', 'Taken back', now(), now());
INSERT INTO public.bid_photos (id, bid_id, name, drive_file_id, added_at, filed_at) VALUES
  ('00000000-0000-0000-0000-00000306c011', '00000000-0000-0000-0000-00000306b001', '2026-11-01 Greg Paulk · Meter', 'driveFile306text01', now(), now());
INSERT INTO public.contacts (id, kind) VALUES ('00000000-0000-0000-0000-00000306d001', 'unknown');
INSERT INTO public.messages (id, contact_id, channel, direction, bid_id, who_text, body) VALUES
  ('00000000-0000-0000-0000-00000306e001', '00000000-0000-0000-0000-00000306d001', 'text', 'in', '00000000-0000-0000-0000-00000306b001', 'Greg Paulk · 555-0142', 'The meter, north wall.');
INSERT INTO public.message_attachments (message_id, sort_order, kind, name, mime, size_bytes, bucket_path, drive_file_id) VALUES
  ('00000000-0000-0000-0000-00000306e001', 0, 'file', 'IMG_0042.jpg', 'image/jpeg', 204800, 'in/00000000-0000-0000-0000-00000306e001/0-IMG_0042.jpg', 'driveFile306text01');
-- The message branch's job (v2.8301, migration *_uploaded_photos_message_job_join): a text on a job, and a text on a
-- project whose billing job is that job. Each carries a picture. The view finds the job either way, and by its key.
INSERT INTO public.customers (id, name, master_user_id, contact_info) VALUES
  ('00000000-0000-0000-0000-00000306d101', 'Bid photos bed customer', '00000000-0000-0000-0000-00000306a001', '{}');
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, job_name, customer_id) VALUES
  ('00000000-0000-0000-0000-00000306d201', '00000000-0000-0000-0000-00000306a001', '00000000-0000-0000-0000-00000306f001', 'Bid photos bed job', '00000000-0000-0000-0000-00000306d101');
INSERT INTO public.projects (id, name, customer_id) VALUES
  ('00000000-0000-0000-0000-00000306d301', 'Bid photos bed project', '00000000-0000-0000-0000-00000306d101');
INSERT INTO public.gc_projects (project_id, stage, billing_job_id) VALUES
  ('00000000-0000-0000-0000-00000306d301', 'building', '00000000-0000-0000-0000-00000306d201');
INSERT INTO public.messages (id, contact_id, channel, direction, jobs_ledger_id, project_id, who_text, body) VALUES
  ('00000000-0000-0000-0000-00000306e002', '00000000-0000-0000-0000-00000306d001', 'text', 'in', '00000000-0000-0000-0000-00000306d201', NULL, 'Greg Paulk · 555-0142', 'On the job.'),
  ('00000000-0000-0000-0000-00000306e003', '00000000-0000-0000-0000-00000306d001', 'text', 'in', NULL, '00000000-0000-0000-0000-00000306d301', 'Greg Paulk · 555-0142', 'On the project.');
INSERT INTO public.message_attachments (message_id, sort_order, kind, name, mime, size_bytes, bucket_path) VALUES
  ('00000000-0000-0000-0000-00000306e002', 0, 'file', 'IMG_0043.jpg', 'image/jpeg', 1000, 'in/00000000-0000-0000-0000-00000306e002/0-IMG_0043.jpg'),
  ('00000000-0000-0000-0000-00000306e003', 0, 'file', 'IMG_0044.jpg', 'image/jpeg', 1000, 'in/00000000-0000-0000-0000-00000306e003/0-IMG_0044.jpg');
-- The same job has one of each known time source and one legacy photo in both places.
INSERT INTO public.report_templates (id, name) VALUES ('00000000-0000-0000-0000-00000496f001', 'Photo time bed');
INSERT INTO public.reports (id, job_ledger_id, template_id, created_by_user_id) VALUES
  ('00000000-0000-0000-0000-00000496f002', '00000000-0000-0000-0000-00000306d201', '00000000-0000-0000-0000-00000496f001', '00000000-0000-0000-0000-00000306a001');
INSERT INTO public.job_photo_notes (job_id, by_user_id, by_name, added_at, taken_at_from)
  SELECT '00000000-0000-0000-0000-00000306d201', '00000000-0000-0000-0000-00000306a001', 'Dee Dev', now(), origin
  FROM (VALUES ('file'), ('upload'), (NULL)) AS times(origin);
INSERT INTO public.report_photos (job_id, report_id, by_user_id, by_name, taken_at_from)
  SELECT '00000000-0000-0000-0000-00000306d201', '00000000-0000-0000-0000-00000496f002', '00000000-0000-0000-0000-00000306a001', 'Dee Dev', origin
  FROM (VALUES ('file'), ('upload'), (NULL)) AS times(origin);
-- How the view reaches a text's job, read off the plan with the walks priced out: by the job's key, or by a walk of
-- every job. A COALESCE in the join cannot be an index condition under jobs_ledger's row policies, and the list timed
-- out on it. The settings are put back before the function returns.
CREATE FUNCTION bp.job_join() RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  line text;
  by_key boolean := false;
BEGIN
  PERFORM set_config('enable_seqscan', 'off', true);
  PERFORM set_config('enable_hashjoin', 'off', true);
  PERFORM set_config('enable_mergejoin', 'off', true);
  FOR line IN EXECUTE $q$EXPLAIN (COSTS OFF) SELECT job_name FROM public.uploaded_photos WHERE source = 'message'$q$ LOOP
    IF line ~ 'Index Cond: \(id = CASE WHEN \(m[_0-9]*\.jobs_ledger_id IS NOT NULL\)' THEN by_key := true; END IF;
  END LOOP;
  PERFORM set_config('enable_seqscan', 'on', true);
  PERFORM set_config('enable_hashjoin', 'on', true);
  PERFORM set_config('enable_mergejoin', 'on', true);
  RETURN CASE WHEN by_key THEN 'by its key' ELSE 'by a walk of every job' END;
END $$;
-- What a reader sees of the view for one bid, under their own RLS: the bid's photos and the texts' pictures.
CREATE FUNCTION bp.seen(p_bid uuid) RETURNS text LANGUAGE sql AS $$
  SELECT count(*) FILTER (WHERE source = 'bid') || ' bid · ' || count(*) FILTER (WHERE source = 'message') || ' message'
  FROM public.uploaded_photos WHERE bid_id = p_bid
$$;
-- How one Drive file reads in the view: the sources that list it.
CREATE FUNCTION bp.listed_as(p_drive_file text) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(source, ',' ORDER BY source), 'not listed') FROM public.uploaded_photos WHERE drive_file_id = p_drive_file
$$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA bp TO authenticated;

SELECT bp.same('the view still reads as its caller', (SELECT reloptions::text FROM pg_class WHERE oid = 'public.uploaded_photos'::regclass), '{security_invoker=true}');
SELECT bp.same('nobody signed out reads it, and a signed-in account may ask', has_table_privilege('anon', 'public.uploaded_photos', 'SELECT')::text || ' ' || has_table_privilege('authenticated', 'public.uploaded_photos', 'SELECT')::text, 'false true');
SELECT bp.same('the thirty columns plus the time source, last', (
  SELECT count(*)::text || ' ' || max(column_name::text) FILTER (WHERE ordinal_position = 31)
  FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'uploaded_photos'
), '31 taken_at_from');

SET ROLE authenticated;

-- Ann, the office: A's three standing photos as the bid's, and the text's picture once, on its line.
SELECT bp.sign_in('00000000-0000-0000-0000-00000306a002');
SELECT bp.same('the office sees each job and report time source, including unknown', (
  SELECT string_agg(source || ':' || coalesce(taken_at_from, 'unknown'), ',' ORDER BY source, taken_at_from)
  FROM public.uploaded_photos WHERE source IN ('job', 'report')
), 'job:file,job:upload,job:unknown,report:file,report:upload,report:unknown');
SELECT bp.same('no other source supplies a time source', (
  SELECT count(*)::text FROM public.uploaded_photos WHERE source NOT IN ('job', 'report') AND taken_at_from IS NOT NULL
), '0');
SELECT bp.same('Ann reads A through the view', bp.seen('00000000-0000-0000-0000-00000306b001'), '3 bid · 1 message');
SELECT bp.same('and B', bp.seen('00000000-0000-0000-0000-00000306b002'), '1 bid · 0 message');
SELECT bp.same('the text''s picture is listed once for Ann, by its line', bp.listed_as('driveFile306text01'), 'message');
SELECT bp.same('a removed photo is not listed', (SELECT count(*)::text FROM public.uploaded_photos WHERE id = '00000000-0000-0000-0000-00000306c010'), '0');
SELECT bp.same('a shot nobody added is not listed', bp.seen('00000000-0000-0000-0000-00000306b003'), '0 bid · 0 message');
SELECT bp.same('a text on a job names the job, and a text on a project names its billing job', (
  SELECT string_agg(caption || ' · ' || coalesce(job_id::text, 'no job') || ' · ' || coalesce(job_name, 'no name') || ' · ' || coalesce(customer_name, 'no customer'), ' | ' ORDER BY caption)
  FROM public.uploaded_photos WHERE source = 'message' AND message_id IN ('00000000-0000-0000-0000-00000306e002', '00000000-0000-0000-0000-00000306e003')
), 'IMG_0043.jpg · 00000000-0000-0000-0000-00000306d201 · Bid photos bed job · Bid photos bed customer | IMG_0044.jpg · 00000000-0000-0000-0000-00000306d201 · Bid photos bed job · Bid photos bed customer');
SELECT bp.same('the view finds a text''s job by its key under row policies', bp.job_join(), 'by its key');

-- Eve, an estimator: the same, and the row's shape: the bid, no job, the photo's name, the bid's project name.
SELECT bp.sign_in('00000000-0000-0000-0000-00000306a003');
SELECT bp.same('Eve reads A through the view', bp.seen('00000000-0000-0000-0000-00000306b001'), '3 bid · 1 message');
SELECT bp.same('a bid photo''s row names the bid and no job', (
  SELECT caption || ' · ' || bucket || ' · ' || coalesce(job_id::text, 'no job') || ' · ' || bid_id::text || ' · ' || job_name || ' · ' || by_name
  FROM public.uploaded_photos WHERE source = 'bid' AND id = '00000000-0000-0000-0000-00000306c001'
), 'Mechanical room north · bid-photos · no job · 00000000-0000-0000-0000-00000306b001 · Bid photos bed A · Eve Estimator');

-- Pat, a primary who manages A: A's photos and none of B's. Pat cannot read a text, so the picture the window took on
-- reads as the bid's photo for Pat: once for every reader.
SELECT bp.sign_in('00000000-0000-0000-0000-00000306a004');
SELECT bp.same('Pat reads A through the view', bp.seen('00000000-0000-0000-0000-00000306b001'), '4 bid · 0 message');
SELECT bp.same('and none of B', bp.seen('00000000-0000-0000-0000-00000306b002'), '0 bid · 0 message');
SELECT bp.same('the text''s picture is listed once for Pat, as the bid''s', bp.listed_as('driveFile306text01'), 'bid');
SELECT bp.same('the view hands Pat what the table does and no more', (SELECT count(*)::text FROM public.uploaded_photos WHERE source = 'bid'), (SELECT count(*)::text FROM public.bid_photos WHERE added_at IS NOT NULL AND removed_at IS NULL));

-- Quinn (a primary on no bid), Sam (a subcontractor) and Sue (a superintendent): no bid photo through the view.
SELECT bp.sign_in('00000000-0000-0000-0000-00000306a005');
SELECT bp.same('Quinn reads no bid photo through the view', (SELECT count(*)::text FROM public.uploaded_photos WHERE source = 'bid'), '0');
SELECT bp.sign_in('00000000-0000-0000-0000-00000306a006');
SELECT bp.same('the time filter cannot reveal another job to Sam', (
  SELECT count(*)::text FROM public.uploaded_photos WHERE source IN ('job', 'report') AND taken_at_from = 'upload'
), '0');
SELECT bp.same('Sam reads no bid photo through the view', (SELECT count(*)::text FROM public.uploaded_photos WHERE source = 'bid'), '0');
SELECT bp.sign_in('00000000-0000-0000-0000-00000306a007');
SELECT bp.same('Sue reads no bid photo through the view', (SELECT count(*)::text FROM public.uploaded_photos WHERE source = 'bid'), '0');

-- Tess, in training: reads what an estimator reads.
SELECT bp.sign_in('00000000-0000-0000-0000-00000306a008');
SELECT bp.same('Tess reads A through the view', bp.seen('00000000-0000-0000-0000-00000306b001'), '3 bid · 1 message');

SELECT bp.sign_out();
RESET ROLE;

-- A bid that goes takes its photo rows with it.
DELETE FROM public.bids WHERE id = '00000000-0000-0000-0000-00000306b002';
SELECT bp.same('a deleted bid''s photo rows go with it', bp.photo('00000000-0000-0000-0000-00000306c900'), 'gone');

SELECT 'bid_photos PASSED';
ROLLBACK;
