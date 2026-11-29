-- A GC sends their picks from a walked builder (punch list #404, step 10, migration *_document_builder_picks). A
-- builder says whether a GC may send picks, and it starts as look only. The picks are a row the portal's function
-- writes with the service role, and no signed-in caller writes one by hand. A dev reads them and marks one read, once.
-- Every name here is made up. Everything rolls back. Raises on the first failed assertion; ends with
-- "document_builder_picks PASSED". See scripts/pgtest-document-builder-picks.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000004100a1', 'dana@picks.test'),
  ('00000000-0000-0000-0000-0000004100a2', 'marcus@picks.test'),
  ('00000000-0000-0000-0000-0000004100a3', 'tara@picks.test'),
  ('00000000-0000-0000-0000-0000004100a4', 'ava@picks.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin, archived_at) VALUES
  ('00000000-0000-0000-0000-0000004100a1', 'dana@picks.test', '  Dana Dev ', 'dev', false, false, NULL),
  ('00000000-0000-0000-0000-0000004100a2', 'marcus@picks.test', 'Marcus Master', 'master_technician', false, false, NULL),
  ('00000000-0000-0000-0000-0000004100a3', 'tara@picks.test', 'Tara Training', 'dev', true, false, NULL),
  ('00000000-0000-0000-0000-0000004100a4', 'ava@picks.test', 'Ava Away', 'dev', false, false, now())
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only,
    is_digital_twin = EXCLUDED.is_digital_twin, archived_at = EXCLUDED.archived_at;

CREATE SCHEMA dbp;
CREATE FUNCTION dbp.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION dbp.refused(label text, stmt text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
  EXCEPTION WHEN OTHERS THEN
    IF want <> '' AND position(want IN SQLERRM) = 0 THEN RAISE EXCEPTION E'% was refused for another reason.\n--- got ---\n%\n--- want it to hold ---\n%', label, SQLERRM, want; END IF;
    RAISE NOTICE 'ok: % (%)', label, SQLERRM;
    RETURN;
  END;
  RAISE EXCEPTION '% was allowed', label;
END $$;
CREATE FUNCTION dbp.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
CREATE FUNCTION dbp.as_service() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
END $$;
CREATE FUNCTION dbp.signed_out() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
END $$;
-- Past row-level security: one answer of one query, as text.
CREATE FUNCTION dbp.past(q text) RETURNS text LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE out text;
BEGIN
  EXECUTE q INTO out;
  RETURN coalesce(out, 'null');
END $$;
GRANT USAGE ON SCHEMA dbp TO authenticated, anon, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA dbp TO authenticated, anon, service_role;

-- A made-up customer who is the GC on jobs with us.
INSERT INTO public.customers (id, name, master_user_id) VALUES
  ('00000000-0000-0000-0000-0000004100c1', 'Northgate Sample Builders', '00000000-0000-0000-0000-0000004100a2');

-- 0 · What the migration leaves: the column, the table's privileges, and who may call the function.
SELECT dbp.same('the column, look only until someone says so', (SELECT data_type || ' ' || is_nullable || ' ' || column_default FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'document_builders' AND column_name = 'gc_picks'), 'boolean NO false');
SELECT dbp.same('a signed-in caller may read and nothing else', (SELECT string_agg(privilege_type, ', ' ORDER BY privilege_type) FROM information_schema.role_table_grants WHERE table_schema = 'public' AND table_name = 'document_builder_picks' AND grantee = 'authenticated'), 'SELECT');
SELECT dbp.same('anon holds nothing on the table', (SELECT count(*)::text FROM information_schema.role_table_grants WHERE table_schema = 'public' AND table_name = 'document_builder_picks' AND grantee = 'anon'), '0');
SELECT dbp.same('anon may not mark picks read', (SELECT count(*)::text FROM information_schema.role_routine_grants WHERE routine_schema = 'public' AND routine_name = 'document_builder_picks_mark_read' AND grantee IN ('anon', 'PUBLIC')), '0');
SELECT dbp.same('row security is on', (SELECT relrowsecurity::text FROM pg_class WHERE oid = 'public.document_builder_picks'::regclass), 'true');

-- 1 · Dana loads a walked builder and publishes it. It starts as look only. Saying a GC may send picks changes no draft.
SELECT dbp.as_user('00000000-0000-0000-0000-0000004100a1'); SET LOCAL ROLE authenticated;
INSERT INTO public.document_builders (key, kind, draft) VALUES ('zz-picks-bed', 'walked', '{"name": "A made-up builder"}');
UPDATE public.document_builders SET published = draft, revision = 1 WHERE key = 'zz-picks-bed' AND revision = 0;
RESET ROLE;
SELECT dbp.same('published, look only', dbp.past($q$SELECT revision::text || ' ' || gc_picks::text || ' ' || draft_no::text FROM document_builders WHERE key = 'zz-picks-bed'$q$), '1 false 1');
SELECT dbp.as_user('00000000-0000-0000-0000-0000004100a2'); SET LOCAL ROLE authenticated;
UPDATE public.document_builders SET gc_picks = true WHERE key = 'zz-picks-bed';
RESET ROLE;
SELECT dbp.same('a master''s switch lands on no row', dbp.past($q$SELECT gc_picks::text FROM document_builders WHERE key = 'zz-picks-bed'$q$), 'false');
SELECT dbp.as_user('00000000-0000-0000-0000-0000004100a1'); SET LOCAL ROLE authenticated;
UPDATE public.document_builders SET gc_picks = true WHERE key = 'zz-picks-bed';
RESET ROLE;
SELECT dbp.same('a dev''s switch lands, and the draft''s number and the revision stand', dbp.past($q$SELECT revision::text || ' ' || gc_picks::text || ' ' || draft_no::text FROM document_builders WHERE key = 'zz-picks-bed'$q$), '1 true 1');

-- 2 · The builder was sent to the GC, and the portal's function writes their picks with the service role.
INSERT INTO public.document_builder_sends (id, builder_key, customer_id, contact_name, contact_email, sent_revision) VALUES
  ('00000000-0000-0000-0000-00000041005e', 'zz-picks-bed', '00000000-0000-0000-0000-0000004100c1', 'Dana Sample', 'dana.sample@example.test', 1);
SELECT dbp.as_service(); SET LOCAL ROLE service_role;
INSERT INTO public.document_builder_picks (id, send_id, revision, settings, notice_read_at) VALUES
  ('00000000-0000-0000-0000-0000004100b1', '00000000-0000-0000-0000-00000041005e', 1, '{"off": false, "basis": "standard", "topics": {"photos": "elevated", "term": "standard"}}', now());
SELECT dbp.refused('picks on revision 0', $q$INSERT INTO public.document_builder_picks (send_id, revision, settings) VALUES ('00000000-0000-0000-0000-00000041005e', 0, '{}')$q$, 'document_builder_picks_revision_check');
SELECT dbp.refused('picks that are a list', $q$INSERT INTO public.document_builder_picks (send_id, revision, settings) VALUES ('00000000-0000-0000-0000-00000041005e', 1, '[]')$q$, 'document_builder_picks_settings_check');
SELECT dbp.refused('picks too long to be picks', $q$INSERT INTO public.document_builder_picks (send_id, revision, settings) VALUES ('00000000-0000-0000-0000-00000041005e', 1, jsonb_build_object('x', repeat('y', 9000)))$q$, 'document_builder_picks_settings_check');
SELECT dbp.refused('picks from a send that is not there', $q$INSERT INTO public.document_builder_picks (send_id, revision, settings) VALUES ('00000000-0000-0000-0000-0000004100ff', 1, '{}')$q$, 'document_builder_picks_send_id_fkey');
RESET ROLE;
SELECT dbp.same('one row, unread', dbp.past($q$SELECT count(*)::text || ' ' || count(read_at)::text || ' ' || min(read_by_name) FROM document_builder_picks$q$), '1 0 ');

-- 3 · Who reads, and that nobody signed in writes a row by hand.
SELECT dbp.signed_out(); SET LOCAL ROLE anon;
SELECT dbp.refused('anon reads the picks', $q$SELECT count(*) FROM public.document_builder_picks$q$, 'permission denied');
RESET ROLE;
SELECT dbp.as_user('00000000-0000-0000-0000-0000004100a2'); SET LOCAL ROLE authenticated;
SELECT dbp.same('a master reads none', (SELECT count(*)::text FROM public.document_builder_picks), '0');
SELECT dbp.refused('a master marks them read', $q$SELECT public.document_builder_picks_mark_read('00000000-0000-0000-0000-0000004100b1')$q$, 'Only a dev reads a GC''s picks');
RESET ROLE;
SELECT dbp.as_user('00000000-0000-0000-0000-0000004100a1'); SET LOCAL ROLE authenticated;
SELECT dbp.same('a dev reads the row', (SELECT count(*)::text FROM public.document_builder_picks), '1');
SELECT dbp.refused('a dev writes picks by hand', $q$INSERT INTO public.document_builder_picks (send_id, revision, settings) VALUES ('00000000-0000-0000-0000-00000041005e', 1, '{}')$q$, 'permission denied');
SELECT dbp.refused('a dev changes picks by hand', $q$UPDATE public.document_builder_picks SET settings = '{}'$q$, 'permission denied');
SELECT dbp.refused('a dev deletes picks by hand', $q$DELETE FROM public.document_builder_picks$q$, 'permission denied');
SELECT dbp.refused('picks that are not there', $q$SELECT public.document_builder_picks_mark_read('00000000-0000-0000-0000-0000004100ff')$q$, 'Those picks are gone.');
RESET ROLE;

-- 4 · Who may not mark them read: nobody signed in, a dev in training, a dev who left.
SELECT dbp.signed_out(); SET LOCAL ROLE authenticated;
SELECT dbp.refused('nobody signed in marks them read', $q$SELECT public.document_builder_picks_mark_read('00000000-0000-0000-0000-0000004100b1')$q$, 'Sign in to mark picks as read.');
RESET ROLE;
SELECT dbp.as_user('00000000-0000-0000-0000-0000004100a3'); SET LOCAL ROLE authenticated;
SELECT dbp.refused('a dev in training marks them read', $q$SELECT public.document_builder_picks_mark_read('00000000-0000-0000-0000-0000004100b1')$q$, 'Training mode is read-only.');
RESET ROLE;
SELECT dbp.as_user('00000000-0000-0000-0000-0000004100a4'); SET LOCAL ROLE authenticated;
SELECT dbp.refused('a dev who left marks them read', $q$SELECT public.document_builder_picks_mark_read('00000000-0000-0000-0000-0000004100b1')$q$, 'This account is archived.');
RESET ROLE;
SELECT dbp.same('still unread after every refusal', dbp.past($q$SELECT count(read_at)::text FROM document_builder_picks$q$), '0');

-- 5 · Dana marks them read. Her name is kept trimmed, and a second press changes nothing and answers the first stamp.
SELECT dbp.as_user('00000000-0000-0000-0000-0000004100a1'); SET LOCAL ROLE authenticated;
SELECT set_config('dbp.first', public.document_builder_picks_mark_read('00000000-0000-0000-0000-0000004100b1')::text, true) IS NOT NULL AS pressed;
SELECT dbp.same('the first press answers who read it', current_setting('dbp.first')::jsonb ->> 'read_by_name', 'Dana Dev');
SELECT dbp.same('a second press answers the first stamp', public.document_builder_picks_mark_read('00000000-0000-0000-0000-0000004100b1') ->> 'read_at', current_setting('dbp.first')::jsonb ->> 'read_at');
RESET ROLE;
SELECT dbp.same('read once, by Dana', dbp.past($q$SELECT read_by::text || ' ' || read_by_name || ' ' || (read_at IS NOT NULL)::text FROM document_builder_picks$q$), '00000000-0000-0000-0000-0000004100a1 Dana Dev true');
SELECT dbp.same('the picks are as the GC sent them', dbp.past($q$SELECT settings ->> 'basis' || ' ' || (settings -> 'topics' ->> 'photos') || ' ' || revision::text FROM document_builder_picks$q$), 'standard elevated 1');

-- 6 · The picks hang off the send: a send that goes takes its picks with it, and the builder stands.
DELETE FROM public.document_builder_sends WHERE id = '00000000-0000-0000-0000-00000041005e';
SELECT dbp.same('the picks went with the send', dbp.past($q$SELECT count(*)::text FROM document_builder_picks$q$), '0');
SELECT dbp.same('the builder stands', dbp.past($q$SELECT count(*)::text FROM document_builders WHERE key = 'zz-picks-bed'$q$), '1');

DO $$ BEGIN RAISE NOTICE 'document_builder_picks PASSED'; END $$;
ROLLBACK;
