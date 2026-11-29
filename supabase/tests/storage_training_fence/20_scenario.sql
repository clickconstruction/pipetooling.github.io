-- Training mode reaches file storage (finding 536, migration *_storage_training_fence): storage.objects carries three
-- restrictive policies, one for each command that writes, so a person flagged users.read_only adds, replaces and
-- removes no file in any bucket, whatever the bucket's own policies allow.
-- Here, in a bucket made for this bed whose own policies let every signed-in account read and write: an estimator
-- adds, replaces and removes a file; an estimator in training, the same role with the flag on, reads the files and is
-- refused all three; the service role writes while that account is the one signed in; and the mutant, the fence
-- dropped inside a savepoint, where the training account's file lands. So the fence is what holds, and the flag is
-- all that tells the two accounts apart.
-- Fixtures are written as postgres; the tries run as each account under RLS; everything rolls back. Raises on the
-- first failed assertion; ends with "storage_training_fence PASSED". See scripts/pgtest-storage-training-fence.sh.
-- Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

-- Eve is an estimator. Tess is an estimator in training: the same role, and the flag is the only difference.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000536a001', 'eve@storagefence.test'),
  ('00000000-0000-0000-0000-00000536a002', 'tess@storagefence.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin) VALUES
  ('00000000-0000-0000-0000-00000536a001', 'eve@storagefence.test', 'Eve Estimator', 'estimator', false, false),
  ('00000000-0000-0000-0000-00000536a002', 'tess@storagefence.test', 'Tess Training', 'estimator', true, false)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;

-- A bucket of the bed's own, open to every signed-in account for each command. Only the fence can refuse a write here.
INSERT INTO storage.buckets (id, name) VALUES ('zz-fence-bed', 'zz-fence-bed');
CREATE POLICY zz_fence_bed_select ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'zz-fence-bed');
CREATE POLICY zz_fence_bed_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'zz-fence-bed');
CREATE POLICY zz_fence_bed_update ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'zz-fence-bed') WITH CHECK (bucket_id = 'zz-fence-bed');
CREATE POLICY zz_fence_bed_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'zz-fence-bed');
-- One file already there, for the training account to try to replace and remove.
INSERT INTO storage.objects (bucket_id, name) VALUES ('zz-fence-bed', 'standing.pdf');

CREATE SCHEMA sf;
GRANT USAGE ON SCHEMA sf TO authenticated, service_role;
CREATE FUNCTION sf.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
-- The claims PostgREST would set for a signed-in account, for the rest of the transaction.
CREATE FUNCTION sf.sign_in(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
END $$;
CREATE FUNCTION sf.sign_out() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
END $$;
-- What a write does under the caller's RLS: 'rows N', or the sqlstate it raised (42501 is a row-level violation).
CREATE FUNCTION sf.try(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n bigint;
BEGIN
  EXECUTE p_sql;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN 'rows ' || n;
EXCEPTION WHEN OTHERS THEN
  RETURN SQLSTATE;
END $$;
-- The bed's files as the caller reads them, and the bucket lets every signed-in account read: "a.pdf standing.pdf".
CREATE FUNCTION sf.files() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce((SELECT string_agg(name, ' ' ORDER BY name) FROM storage.objects WHERE bucket_id = 'zz-fence-bed'), 'none')
$$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA sf TO authenticated, service_role;

-- The structure: the three fences stand on storage.objects, restrictive, for the signed-in role.
SELECT sf.same('storage.objects carries the three training fences, restrictive, for the signed-in role', (
  SELECT string_agg(policyname || ' ' || cmd || ' ' || permissive || ' ' || roles::text, '; ' ORDER BY policyname)
  FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname LIKE 'read_only_users_cannot_%'
), 'read_only_users_cannot_delete DELETE RESTRICTIVE {authenticated}; read_only_users_cannot_insert INSERT RESTRICTIVE {authenticated}; read_only_users_cannot_update UPDATE RESTRICTIVE {authenticated}');
SELECT sf.same('no fence here is for a read', (
  SELECT count(*)::text FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname LIKE 'read_only_users_cannot_%' AND cmd IN ('SELECT', 'ALL')
), '0');
SELECT sf.same('the archived fence still stands beside them', (
  SELECT permissive || ' ' || cmd FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'archived_fence'
), 'RESTRICTIVE ALL');

SET ROLE authenticated;

-- Eve, an estimator who is not in training: the bucket's own policies are all that speak, and they let her.
SELECT sf.sign_in('00000000-0000-0000-0000-00000536a001');
SELECT sf.same('Eve adds a file', sf.try($q$INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('zz-fence-bed', 'a.pdf', '00000000-0000-0000-0000-00000536a001')$q$), 'rows 1');
SELECT sf.same('Eve replaces a file', sf.try($q$UPDATE storage.objects SET metadata = '{"size": 2}'::jsonb WHERE bucket_id = 'zz-fence-bed' AND name = 'a.pdf'$q$), 'rows 1');
SELECT sf.same('Eve removes a file', sf.try($q$DELETE FROM storage.objects WHERE bucket_id = 'zz-fence-bed' AND name = 'a.pdf'$q$), 'rows 1');
SELECT sf.same('... and the standing file is as it was', sf.files(), 'standing.pdf');

-- Tess, the same role in training: she reads, and writes nothing.
SELECT sf.sign_in('00000000-0000-0000-0000-00000536a002');
SELECT sf.same('Tess is in training', public.is_read_only()::text, 'true');
SELECT sf.same('Tess reads the bucket''s file', (SELECT count(*)::text FROM storage.objects WHERE bucket_id = 'zz-fence-bed'), '1');
SELECT sf.same('Tess is refused a new file', sf.try($q$INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('zz-fence-bed', 't.pdf', '00000000-0000-0000-0000-00000536a002')$q$), '42501');
SELECT sf.same('Tess replaces no file', sf.try($q$UPDATE storage.objects SET metadata = '{"size": 3}'::jsonb WHERE bucket_id = 'zz-fence-bed' AND name = 'standing.pdf'$q$), 'rows 0');
SELECT sf.same('Tess removes no file', sf.try($q$DELETE FROM storage.objects WHERE bucket_id = 'zz-fence-bed' AND name = 'standing.pdf'$q$), 'rows 0');
SELECT sf.same('... and nothing of hers landed', sf.files(), 'standing.pdf');

-- The service role passes row security: an edge function stores a file for a training account as it did.
RESET ROLE;
SET ROLE service_role;
SELECT sf.sign_in('00000000-0000-0000-0000-00000536a002');
SELECT sf.same('the service role adds a file, whoever is signed in', sf.try($q$INSERT INTO storage.objects (bucket_id, name) VALUES ('zz-fence-bed', 'service.pdf')$q$), 'rows 1');
SELECT sf.same('... and removes it', sf.try($q$DELETE FROM storage.objects WHERE bucket_id = 'zz-fence-bed' AND name = 'service.pdf'$q$), 'rows 1');
RESET ROLE;

-- The mutant: with the insert fence dropped, the training account's file lands. So the fence is what refused it.
SAVEPOINT fence_dropped;
DROP POLICY read_only_users_cannot_insert ON storage.objects;
SET ROLE authenticated;
SELECT sf.sign_in('00000000-0000-0000-0000-00000536a002');
SELECT sf.same('the mutant: with the fence dropped, Tess adds a file', sf.try($q$INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('zz-fence-bed', 't.pdf', '00000000-0000-0000-0000-00000536a002')$q$), 'rows 1');
RESET ROLE;
ROLLBACK TO SAVEPOINT fence_dropped;
SELECT sf.same('... and the fence is back', (SELECT count(*)::text FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'read_only_users_cannot_insert'), '1');

SELECT sf.sign_out();
DO $$ BEGIN RAISE NOTICE 'storage_training_fence PASSED'; END $$;
ROLLBACK;
