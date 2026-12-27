-- Boxes and materials, who may touch a job worked out once per read (v2.9913, migration *_on_site_reads_once): the
-- twelve read policies that called on_site_can_touch_job(job) ask the set on_site_jobs(), and the crew's two job sets
-- ask which jobs are shut once. The probe: the policies read that way, the write policies still call the row
-- function, and on_site_jobs runs as its caller; the set answers what the row function answers, job by job, for
-- every person here; each person reads the rows of the twelve tables on the jobs they may touch and no others, a job
-- shut for a paper included; a write is let through and refused as before; and a read of every row runs the set
-- once and the row function not at all, on a table that reaches the job through its box as well. Fixtures are
-- written as postgres; reads run under RLS; everything rolls back. Raises on the first failed assertion; ends with
-- "on_site_reads_once PASSED". See scripts/pgtest-on-site-reads-once.sh, which turns track_functions on for the
-- scenario. Never against prod. Every name is made up.
\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA osr;
CREATE FUNCTION osr.id(p text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-0000-0000-0000009d13' || p)::uuid $$;
-- A box's id. A box's code is the first eight characters of its id, so each box's id starts its own way.
CREATE FUNCTION osr.box(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('b' || n || '9d1300-0000-0000-0000-0000009d13b' || n)::uuid $$;
CREATE FUNCTION osr.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION osr.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
CREATE FUNCTION osr.signed_out() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
END $$;
-- Every row this scenario seeds on the twelve tables, with the job it hangs on: J1 to J4, or N for a sticker run
-- left with no job. Filled as postgres once the fixtures stand.
CREATE TABLE osr.tag (tbl text NOT NULL, row_id uuid NOT NULL, job text NOT NULL, PRIMARY KEY (tbl, row_id));
-- What the caller reads, as one line: for each of the twelve tables the jobs whose rows come back, then tables that
-- answer alike are counted together.
CREATE FUNCTION osr.sees() RETURNS text LANGUAGE sql AS $$
  WITH seen(tbl, row_id) AS (
    SELECT 'job_containers', id FROM public.job_containers
    UNION ALL SELECT 'job_material_movements', id FROM public.job_material_movements
    UNION ALL SELECT 'job_box_photos', id FROM public.job_box_photos
    UNION ALL SELECT 'job_places', id FROM public.job_places
    UNION ALL SELECT 'job_part_renames', id FROM public.job_part_renames
    UNION ALL SELECT 'sticker_runs', id FROM public.sticker_runs
    UNION ALL SELECT 'plan_parts', id FROM public.plan_parts
    UNION ALL SELECT 'box_stickers', id FROM public.box_stickers
    UNION ALL SELECT 'box_sticker_events', id FROM public.box_sticker_events
    UNION ALL SELECT 'job_container_changes', id FROM public.job_container_changes
    UNION ALL SELECT 'job_container_moves', id FROM public.job_container_moves
    UNION ALL SELECT 'job_container_names', id FROM public.job_container_names
  ),
  per_table AS (
    SELECT t.tbl, coalesce((SELECT string_agg(DISTINCT g.job, ',' ORDER BY g.job) FROM seen s JOIN osr.tag g ON g.tbl = s.tbl AND g.row_id = s.row_id WHERE s.tbl = t.tbl), '-') AS jobs
    FROM (SELECT DISTINCT tbl FROM osr.tag) t
  )
  SELECT string_agg(jobs || ' x' || n, ' / ' ORDER BY jobs) FROM (SELECT jobs, count(*) AS n FROM per_table GROUP BY jobs) x
$$;
-- The jobs the set names, by number, and on how many of the four jobs, a job that does not exist and no job at all
-- the set and the row function disagree.
CREATE FUNCTION osr.sets() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce((SELECT string_agg(n, ',' ORDER BY n) FROM (VALUES ('J1', osr.id('41')), ('J2', osr.id('42')), ('J3', osr.id('43')), ('J4', osr.id('44'))) AS t(n, id) WHERE t.id = ANY (public.on_site_jobs())), '-')
    || ' | ' || (SELECT count(*) FROM (VALUES (osr.id('41')), (osr.id('42')), (osr.id('43')), (osr.id('44')), (osr.id('ee')), (NULL::uuid)) AS j(id)
                 WHERE public.on_site_can_touch_job(j.id) IS DISTINCT FROM coalesce(j.id = ANY (public.on_site_jobs()), false))::text
$$;
-- How often a function has run in this transaction.
CREATE FUNCTION osr.calls(p_name text) RETURNS bigint LANGUAGE sql AS $$
  SELECT coalesce((SELECT sum(calls) FROM pg_stat_xact_user_functions WHERE schemaname = 'public' AND funcname = p_name), 0)::bigint
$$;
-- A read's count of calls: the function's calls after the statement less its calls before.
CREATE FUNCTION osr.calls_during(p_name text, p_sql text) RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE before bigint := osr.calls(p_name);
BEGIN
  EXECUTE p_sql;
  RETURN osr.calls(p_name) - before;
END $$;
-- A write tried as the caller: 'ok', or the refusal's first words.
CREATE FUNCTION osr.try(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RETURN 'ok';
EXCEPTION WHEN OTHERS THEN
  RETURN CASE WHEN SQLERRM ~ 'row-level security' THEN 'refused by the row rule' ELSE SQLERRM END;
END $$;
GRANT USAGE ON SCHEMA osr TO authenticated, anon, service_role;
GRANT SELECT ON osr.tag TO authenticated, anon, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA osr TO authenticated, anon, service_role;

-- Dana is the office, Marcus every job's master and Dex a dev. Hector helps: he is on J1's team, scheduled on J2
-- today, and on J4's team, where he will owe a paper. Otis helps on nothing. Sam is a sub on J1's team. Priya
-- estimates and once clocked in on J3. Abe is an archived helper still on J1's team.
INSERT INTO auth.users (id, email) VALUES
  (osr.id('01'), 'dana@onsitereadsonce.test'), (osr.id('02'), 'marcus@onsitereadsonce.test'), (osr.id('03'), 'dex@onsitereadsonce.test'),
  (osr.id('04'), 'hector@onsitereadsonce.test'), (osr.id('05'), 'otis@onsitereadsonce.test'), (osr.id('06'), 'sam@onsitereadsonce.test'),
  (osr.id('07'), 'priya@onsitereadsonce.test'), (osr.id('0a'), 'abe@onsitereadsonce.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin, is_sample, archived_at, login_attached_at) VALUES
  (osr.id('01'), 'dana@onsitereadsonce.test', 'Dana Office Osr', 'assistant', false, false, false, NULL, now()),
  (osr.id('02'), 'marcus@onsitereadsonce.test', 'Marcus Master Osr', 'master_technician', false, false, false, NULL, now()),
  (osr.id('03'), 'dex@onsitereadsonce.test', 'Dex Dev Osr', 'dev', false, false, false, NULL, now()),
  (osr.id('04'), 'hector@onsitereadsonce.test', 'Hector Helper Osr', 'helpers', false, false, false, NULL, now()),
  (osr.id('05'), 'otis@onsitereadsonce.test', 'Otis Other Osr', 'helpers', false, false, false, NULL, now()),
  (osr.id('06'), 'sam@onsitereadsonce.test', 'Sam Sub Osr', 'subcontractor', false, false, false, NULL, now()),
  (osr.id('07'), 'priya@onsitereadsonce.test', 'Priya Estimator Osr', 'estimator', false, false, false, NULL, now()),
  (osr.id('0a'), 'abe@onsitereadsonce.test', 'Abe Away Osr', 'helpers', false, false, false, now(), now())
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only,
    is_digital_twin = EXCLUDED.is_digital_twin, is_sample = EXCLUDED.is_sample, archived_at = EXCLUDED.archived_at,
    login_attached_at = EXCLUDED.login_attached_at;
INSERT INTO public.people (id, master_user_id, kind, name, account_user_id) VALUES
  (osr.id('21'), osr.id('02'), 'assistant', 'Dana Office Osr', osr.id('01')),
  (osr.id('22'), osr.id('02'), 'master_technician', 'Marcus Master Osr', osr.id('02')),
  (osr.id('24'), osr.id('02'), 'helper', 'Hector Helper Osr', osr.id('04')),
  (osr.id('25'), osr.id('02'), 'helper', 'Otis Other Osr', osr.id('05')),
  (osr.id('26'), osr.id('02'), 'sub', 'Sam Sub Osr', osr.id('06')),
  (osr.id('27'), osr.id('02'), 'estimator', 'Priya Estimator Osr', osr.id('07'));

INSERT INTO public.service_types (id, name) VALUES (osr.id('f9'), 'On Site Reads Once Bed Work');
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, job_name, hcp_number) VALUES
  (osr.id('41'), osr.id('02'), osr.id('f9'), 'Cedar Bluff Lofts', 'J1'),
  (osr.id('42'), osr.id('02'), osr.id('f9'), 'Marsh water heater', 'J2'),
  (osr.id('43'), osr.id('02'), osr.id('f9'), 'Tall Pine rough in', 'J3'),
  (osr.id('44'), osr.id('02'), osr.id('f9'), 'Gatehouse trim', 'J4');
INSERT INTO public.jobs_ledger_team_members (job_id, user_id) VALUES
  (osr.id('41'), osr.id('04')), (osr.id('41'), osr.id('06')), (osr.id('41'), osr.id('0a')), (osr.id('44'), osr.id('04'))
  ON CONFLICT DO NOTHING;
INSERT INTO public.job_schedule_blocks (job_id, assignee_user_id, work_date, time_start, time_end) VALUES
  (osr.id('42'), osr.id('04'), (now() AT TIME ZONE 'America/Chicago')::date, '08:00', '12:00');
-- A schedule block puts its person on the job's team. That row is taken back off, so the schedule alone reaches J2.
DELETE FROM public.jobs_ledger_team_members WHERE job_id = osr.id('42');
INSERT INTO public.clock_sessions (user_id, job_ledger_id, clocked_in_at, work_date, notes, revoked_at) VALUES
  (osr.id('07'), osr.id('43'), now() - interval '7 days', (now() AT TIME ZONE 'America/Chicago')::date - 7, '', NULL);

-- On each of the four jobs: a box, a delivery into it, a place, a photo of the box, a part rename, a plan part, a run
-- of two stickers with the first placed on the box, and one line each of the box's changes, moves and names. One
-- more run of one sticker is left with no job. The rows are written with Dana named as the caller, since the
-- rename and the sticker triggers stamp who did it.
SELECT osr.as_user(osr.id('01'));
INSERT INTO public.job_containers (id, job_id, label, kind, created_by)
  SELECT osr.box(n), osr.id('4' || n), 'B' || n, 'box', osr.id('01') FROM generate_series(1, 4) AS n;
INSERT INTO public.job_material_movements (job_id, part_name, quantity, reason, to_container_id, by_user_id)
  SELECT osr.id('4' || n), 'bed elbow', 3, 'delivered', osr.box(n), osr.id('01') FROM generate_series(1, 4) AS n;
INSERT INTO public.job_places (job_id, name) SELECT osr.id('4' || n), 'Bed yard' FROM generate_series(1, 4) AS n;
INSERT INTO public.job_box_photos (job_id, container_id, file_name) SELECT osr.id('4' || n), osr.box(n), 'bed-box.jpg' FROM generate_series(1, 4) AS n;
INSERT INTO public.job_part_renames (job_id, old_name, new_name) SELECT osr.id('4' || n), 'bed elbow', 'bed elbow 1in' FROM generate_series(1, 4) AS n;
INSERT INTO public.plan_parts (job_id, name) SELECT osr.id('4' || n), 'Bed part ' || n FROM generate_series(1, 4) AS n;
INSERT INTO public.sticker_runs (id, job_id, sticker_count, printed_by)
  SELECT osr.id('5' || n), osr.id('4' || n), 2, osr.id('01') FROM generate_series(1, 4) AS n;
INSERT INTO public.sticker_runs (id, job_id, sticker_count, printed_by) VALUES (osr.id('59'), osr.id('41'), 1, osr.id('01'));
-- A run is printed for a job, and is left with none when its job is removed. This one is put in that state.
UPDATE public.sticker_runs SET job_id = NULL WHERE id = osr.id('59');
INSERT INTO public.box_sticker_events (sticker_id, kind, to_container_id)
  SELECT (SELECT s.id FROM public.box_stickers s WHERE s.run_id = osr.id('5' || n) ORDER BY s.number LIMIT 1), 'placed', osr.box(n) FROM generate_series(1, 4) AS n;
INSERT INTO public.job_container_changes (container_id, what) SELECT osr.box(n), 'said' FROM generate_series(1, 4) AS n;
INSERT INTO public.job_container_moves (container_id) SELECT osr.box(n) FROM generate_series(1, 4) AS n;
INSERT INTO public.job_container_names (container_id, old_label, new_label) SELECT osr.box(n), 'A' || n, 'B' || n FROM generate_series(1, 4) AS n;
SELECT osr.signed_out();

INSERT INTO osr.tag (tbl, row_id, job)
  SELECT 'job_containers', c.id, j.hcp_number FROM public.job_containers c JOIN public.jobs_ledger j ON j.id = c.job_id WHERE j.service_type_id = osr.id('f9')
  UNION ALL SELECT 'job_material_movements', m.id, j.hcp_number FROM public.job_material_movements m JOIN public.jobs_ledger j ON j.id = m.job_id WHERE j.service_type_id = osr.id('f9')
  UNION ALL SELECT 'job_box_photos', p.id, j.hcp_number FROM public.job_box_photos p JOIN public.jobs_ledger j ON j.id = p.job_id WHERE j.service_type_id = osr.id('f9')
  UNION ALL SELECT 'job_places', p.id, j.hcp_number FROM public.job_places p JOIN public.jobs_ledger j ON j.id = p.job_id WHERE j.service_type_id = osr.id('f9')
  UNION ALL SELECT 'job_part_renames', r.id, j.hcp_number FROM public.job_part_renames r JOIN public.jobs_ledger j ON j.id = r.job_id WHERE j.service_type_id = osr.id('f9')
  UNION ALL SELECT 'plan_parts', p.id, j.hcp_number FROM public.plan_parts p JOIN public.jobs_ledger j ON j.id = p.job_id WHERE j.service_type_id = osr.id('f9')
  UNION ALL SELECT 'sticker_runs', r.id, coalesce(j.hcp_number, 'N') FROM public.sticker_runs r LEFT JOIN public.jobs_ledger j ON j.id = r.job_id WHERE r.id IN (osr.id('51'), osr.id('52'), osr.id('53'), osr.id('54'), osr.id('59'))
  -- A sticker hangs on its box's job once it is on a box, and on its run's job until then.
  UNION ALL SELECT 'box_stickers', s.id, coalesce(cj.hcp_number, rj.hcp_number, 'N')
    FROM public.box_stickers s JOIN public.sticker_runs r ON r.id = s.run_id
    LEFT JOIN public.job_containers c ON c.id = s.container_id LEFT JOIN public.jobs_ledger cj ON cj.id = c.job_id
    LEFT JOIN public.jobs_ledger rj ON rj.id = r.job_id AND s.container_id IS NULL
    WHERE r.id IN (osr.id('51'), osr.id('52'), osr.id('53'), osr.id('54'), osr.id('59'))
  UNION ALL SELECT 'box_sticker_events', e.id, j.hcp_number FROM public.box_sticker_events e JOIN public.job_containers c ON c.id = e.to_container_id JOIN public.jobs_ledger j ON j.id = c.job_id WHERE j.service_type_id = osr.id('f9')
  UNION ALL SELECT 'job_container_changes', x.id, j.hcp_number FROM public.job_container_changes x JOIN public.job_containers c ON c.id = x.container_id JOIN public.jobs_ledger j ON j.id = c.job_id WHERE j.service_type_id = osr.id('f9')
  UNION ALL SELECT 'job_container_moves', x.id, j.hcp_number FROM public.job_container_moves x JOIN public.job_containers c ON c.id = x.container_id JOIN public.jobs_ledger j ON j.id = c.job_id WHERE j.service_type_id = osr.id('f9')
  UNION ALL SELECT 'job_container_names', x.id, j.hcp_number FROM public.job_container_names x JOIN public.job_containers c ON c.id = x.container_id JOIN public.jobs_ledger j ON j.id = c.job_id WHERE j.service_type_id = osr.id('f9');
SELECT osr.same('every one of the twelve tables holds a row on each of the four jobs',
  (SELECT string_agg(jobs || ' x' || n, ' / ' ORDER BY jobs) FROM (SELECT jobs, count(*) AS n FROM (SELECT tbl, string_agg(DISTINCT job, ',' ORDER BY job) AS jobs FROM osr.tag GROUP BY tbl) t GROUP BY jobs) x),
  'J1,J2,J3,J4 x10 / J1,J2,J3,J4,N x2');
SELECT osr.same('a sticker on a box and a sticker still in its run are both seeded',
  (SELECT count(*) FILTER (WHERE s.container_id IS NOT NULL)::text || ' ' || count(*) FILTER (WHERE s.container_id IS NULL)::text FROM public.box_stickers s JOIN osr.tag g ON g.tbl = 'box_stickers' AND g.row_id = s.id),
  '4 5');

INSERT INTO public.contract_templates (id, name) VALUES (osr.id('60'), 'On site reads once bed packet');
INSERT INTO public.contract_template_documents (id, template_id, document_name, book_body_html, book_body_format) VALUES
  (osr.id('62'), osr.id('60'), 'Site rules', '<p>No photos past the gate.</p>', 'html');

-- 0 · The wording.
SELECT osr.same('the bed counts function calls', current_setting('track_functions'), 'all');
SELECT osr.same('no read policy on the twelve tables still calls the row function',
  (SELECT coalesce(string_agg(tablename || ': ' || policyname, ' / ' ORDER BY tablename, policyname), 'none') FROM pg_policies
   WHERE schemaname = 'public' AND cmd = 'SELECT' AND tablename IN (SELECT tbl FROM osr.tag) AND qual ~ 'on_site_can_touch_job\('),
  'none');
SELECT osr.same('twelve read policies ask the set inside a subquery',
  (SELECT string_agg(tablename::text, ', ' ORDER BY tablename) FROM pg_policies
   WHERE schemaname = 'public' AND cmd = 'SELECT' AND qual ~ 'job_id = ANY \(\( ?SELECT on_site_jobs\(\) AS on_site_jobs\)::uuid\[\]\)'),
  'box_sticker_events, box_stickers, job_box_photos, job_container_changes, job_container_moves, job_container_names, job_containers, job_material_movements, job_part_renames, job_places, plan_parts, sticker_runs');
SELECT osr.same('a write still asks the row function, on the row it is writing',
  (SELECT string_agg(policyname || ':' || (coalesce(qual, with_check) ~ 'on_site_can_touch_job\(job_id\)')::text || ':' || (with_check ~ 'on_site_can_touch_job\(job_id\)')::text, ' ' ORDER BY policyname) FROM pg_policies
   WHERE schemaname = 'public' AND policyname IN ('job_containers_insert', 'job_containers_update', 'job_material_movements_insert', 'job_places_update')),
  'job_containers_insert:true:true job_containers_update:true:true job_material_movements_insert:true:true job_places_update:true:true');
SELECT osr.same('the read policies are still for signed-in users only',
  (SELECT string_agg(DISTINCT roles::text, ' ') FROM pg_policies WHERE schemaname = 'public' AND cmd = 'SELECT' AND qual ~ 'SELECT on_site_jobs\(\)'),
  '{authenticated}');
SELECT osr.same('on_site_jobs runs as its caller, as the row function does, is stable, and nobody signed out can run it',
  (SELECT string_agg(proname || ':' || prosecdef::text || ':' || provolatile::text || ':' || has_function_privilege('anon', oid, 'EXECUTE')::text || ':' || has_function_privilege('authenticated', oid, 'EXECUTE')::text, ' ' ORDER BY proname)
   FROM pg_proc WHERE oid IN ('public.on_site_jobs()'::regprocedure, 'public.on_site_can_touch_job(uuid)'::regprocedure)),
  'on_site_can_touch_job:false:s:false:true on_site_jobs:false:s:false:true');
SELECT osr.same('the crew''s two sets still run as their owner and nobody signed out can run them',
  (SELECT string_agg(proname || ':' || prosecdef::text || ':' || provolatile::text || ':' || has_function_privilege('anon', oid, 'EXECUTE')::text || ':' || has_function_privilege('authenticated', oid, 'EXECUTE')::text, ' ' ORDER BY proname)
   FROM pg_proc WHERE oid IN ('public.helper_on_jobs()'::regprocedure, 'public.subcontractor_readable_jobs()'::regprocedure)),
  'helper_on_jobs:true:s:false:true subcontractor_readable_jobs:true:s:false:true');
SELECT osr.same('and neither set asks job by job whether a job is shut',
  (SELECT string_agg(proname || ':' || (prosrc ~ 'job_shut_to_me\(')::text || ':' || (prosrc ~ 'jobs_shut_to_me\(\)')::text, ' ' ORDER BY proname)
   FROM pg_proc WHERE oid IN ('public.helper_on_jobs()'::regprocedure, 'public.subcontractor_readable_jobs()'::regprocedure, 'public.on_site_jobs()'::regprocedure)),
  'helper_on_jobs:false:true on_site_jobs:false:true subcontractor_readable_jobs:false:true');

-- 1 · Dana requires a paper on J4. Hector, on its team, owes it, so J4 is shut to him.
SELECT osr.as_user(osr.id('01'));
SET LOCAL ROLE authenticated;
SELECT osr.same('Dana requires the site rules on J4', public.job_papers_require(osr.id('44'), ARRAY[osr.id('62')])::text, '1');
RESET ROLE;

-- 2 · Each person reads the rows on the jobs they may touch, on every one of the twelve tables, and the set names
--     the jobs the row function says yes to.
SELECT osr.as_user(osr.id('01'));
SET LOCAL ROLE authenticated;
SELECT osr.same('Dana in the office reads all four jobs'' rows, and the stickers of the run with no job', osr.sees(), 'J1,J2,J3,J4 x10 / J1,J2,J3,J4,N x2');
SELECT osr.same('Dana''s set is every job and no job disagrees', osr.sets(), 'J1,J2,J3,J4 | 0');
RESET ROLE;
SELECT osr.as_user(osr.id('02'));
SET LOCAL ROLE authenticated;
SELECT osr.same('Marcus the master reads all four jobs'' rows, and the stickers of the run with no job', osr.sees(), 'J1,J2,J3,J4 x10 / J1,J2,J3,J4,N x2');
SELECT osr.same('Marcus''s set is every job and no job disagrees', osr.sets(), 'J1,J2,J3,J4 | 0');
RESET ROLE;
SELECT osr.as_user(osr.id('03'));
SET LOCAL ROLE authenticated;
SELECT osr.same('Dex the dev reads all four jobs'' rows, and the stickers of the run with no job', osr.sees(), 'J1,J2,J3,J4 x10 / J1,J2,J3,J4,N x2');
SELECT osr.same('Dex''s set is every job and no job disagrees', osr.sets(), 'J1,J2,J3,J4 | 0');
RESET ROLE;
SELECT osr.as_user(osr.id('04'));
SET LOCAL ROLE authenticated;
SELECT osr.same('Hector the helper reads his team''s job and this week''s job on all twelve tables, never the shut one, never a job he is not on', osr.sees(), 'J1,J2 x12');
SELECT osr.same('Hector''s set is J1 and J2 and no job disagrees', osr.sets(), 'J1,J2 | 0');
SELECT osr.same('J4 is shut to Hector, and the row function says no to it', public.job_shut_to_me(osr.id('44'))::text || ' ' || public.on_site_can_touch_job(osr.id('44'))::text, 'true false');
SELECT osr.same('Hector''s crew sets leave the shut job out as well',
  (osr.id('44') = ANY (public.helper_on_jobs()))::text || ' ' || (osr.id('44') = ANY (public.subcontractor_readable_jobs()))::text
    || ' ' || (osr.id('41') = ANY (public.helper_on_jobs()))::text || ' ' || (osr.id('42') = ANY (public.subcontractor_readable_jobs()))::text, 'false false true true');
RESET ROLE;
SELECT osr.as_user(osr.id('05'));
SET LOCAL ROLE authenticated;
SELECT osr.same('Otis, a helper on no job, reads nothing', osr.sees(), '- x12');
SELECT osr.same('Otis''s set is empty', osr.sets(), '- | 0');
RESET ROLE;
SELECT osr.as_user(osr.id('06'));
SET LOCAL ROLE authenticated;
SELECT osr.same('Sam the sub reads his team''s job on all twelve tables', osr.sees(), 'J1 x12');
SELECT osr.same('Sam''s set is J1 and no job disagrees', osr.sets(), 'J1 | 0');
RESET ROLE;
SELECT osr.as_user(osr.id('07'));
SET LOCAL ROLE authenticated;
SELECT osr.same('Priya the estimator reads the one job she clocked in on', osr.sees(), 'J3 x12');
SELECT osr.same('Priya''s set is J3 and no job disagrees', osr.sets(), 'J3 | 0');
RESET ROLE;
SELECT osr.as_user(osr.id('0a'));
SET LOCAL ROLE authenticated;
SELECT osr.same('Abe, archived, reads nothing though he is still on J1''s team', osr.sees(), '- x12');
RESET ROLE;
SELECT osr.signed_out();
SET LOCAL ROLE authenticated;
SELECT osr.same('with nobody signed in nothing is read', osr.sees(), '- x12');
SELECT osr.same('and the set is empty', osr.sets(), '- | 0');
RESET ROLE;

-- 3 · A write meets the row function as before: let through on a job the caller may touch, refused on another.
SELECT osr.as_user(osr.id('04'));
SET LOCAL ROLE authenticated;
SELECT osr.same('Hector adds a place on J1', osr.try(format('INSERT INTO public.job_places (job_id, name) VALUES (%L, %L)', osr.id('41'), 'Bed dock')), 'ok');
SELECT osr.same('Hector cannot add a place on J3, a job he is not on', osr.try(format('INSERT INTO public.job_places (job_id, name) VALUES (%L, %L)', osr.id('43'), 'Bed dock')), 'refused by the row rule');
SELECT osr.same('nor on J4, the job shut to him', osr.try(format('INSERT INTO public.job_places (job_id, name) VALUES (%L, %L)', osr.id('44'), 'Bed dock')), 'refused by the row rule');
RESET ROLE;

-- 4 · Once per statement: a read of every row runs the set once and the row function not at all.
SELECT osr.as_user(osr.id('01'));
SET LOCAL ROLE authenticated;
SELECT osr.same('Dana: reading every movement runs the set once and the row function never',
  osr.calls_during('on_site_jobs', 'SELECT count(*) FROM public.job_material_movements')::text || '|' || osr.calls_during('on_site_can_touch_job', 'SELECT count(*) FROM public.job_material_movements')::text, '1|0');
SELECT osr.same('Dana: reading every box runs the set once and the row function never',
  osr.calls_during('on_site_jobs', 'SELECT count(*) FROM public.job_containers')::text || '|' || osr.calls_during('on_site_can_touch_job', 'SELECT count(*) FROM public.job_containers')::text, '1|0');
-- A sticker reaches its job through its box or through its run, and each of those reads asks the set under its own
-- policy as well, so a read asks once for each way it takes, however many rows take it. Run 51 holds a sticker of
-- each kind.
SELECT osr.same('Dana: reading all nine stickers runs the set as often as reading one run''s two, and the row function never',
  (osr.calls_during('on_site_jobs', 'SELECT count(*) FROM public.box_stickers') = osr.calls_during('on_site_jobs', format('SELECT count(*) FROM public.box_stickers WHERE run_id = %L', osr.id('51'))))::text
    || '|' || osr.calls_during('on_site_can_touch_job', 'SELECT count(*) FROM public.box_stickers')::text, 'true|0');
SELECT osr.same('Dana: and the same of every line of a box''s names',
  (osr.calls_during('on_site_jobs', 'SELECT count(*) FROM public.job_container_names') = osr.calls_during('on_site_jobs', format('SELECT count(*) FROM public.job_container_names WHERE container_id = %L', osr.box(1))))::text
    || '|' || osr.calls_during('on_site_can_touch_job', 'SELECT count(*) FROM public.job_container_names')::text, 'true|0');
RESET ROLE;
SELECT osr.as_user(osr.id('04'));
SET LOCAL ROLE authenticated;
SELECT osr.same('Hector: reading every movement runs the set once and the row function never',
  osr.calls_during('on_site_jobs', 'SELECT count(*) FROM public.job_material_movements')::text || '|' || osr.calls_during('on_site_can_touch_job', 'SELECT count(*) FROM public.job_material_movements')::text, '1|0');
SELECT osr.same('Hector: working out his two crew sets never asks job by job whether a job is shut',
  osr.calls_during('job_shut_to_me', 'SELECT public.helper_on_jobs(), public.subcontractor_readable_jobs()')::text || '|' || osr.calls_during('job_shut_to_me', 'SELECT count(*) FROM public.jobs_ledger')::text, '0|0');
RESET ROLE;

DO $$ BEGIN RAISE NOTICE 'on_site_reads_once PASSED'; END $$;
ROLLBACK;
