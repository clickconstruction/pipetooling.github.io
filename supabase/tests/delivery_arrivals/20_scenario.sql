-- Punch list #502, PR 3a: delivery_arrivals (migration *_delivery_arrivals). What an arrival keeps, and the three
-- functions the phone's press calls. Who may take a delivery on a job, held to the site ledger's own rule
-- (on_site_can_touch_job) person by person; the loads a job's people read, named and grouped as the office's list
-- names them, with no other job's rows; the press, its refusals, what All of it is here marks and what Some is missing
-- leaves alone, and the same press sent twice; the ticket's photo; who reads the table and that nobody but a dev
-- writes it directly; the table's own checks; a closed project and an archived person.
-- Made-up names only. Fixtures are written as postgres, each question is asked as its person under the row policies,
-- everything rolls back. Section 5b is the landing in Unsorted (migration *_delivery_land_order). It raises on its first failed assertion and ends with "delivery_arrivals PASSED". See
-- scripts/pgtest-delivery-arrivals.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA da;
CREATE FUNCTION da.id(p text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-0000-0000-0000005020' || p)::uuid $$;
CREATE FUNCTION da.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
-- A refusal that holds the words it should.
CREATE FUNCTION da.refused(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS NULL OR left(got, 7) <> 'ERROR: ' THEN RAISE EXCEPTION E'% was allowed.\n--- got ---\n%', label, got; END IF;
  IF position(want IN got) = 0 THEN RAISE EXCEPTION E'% was refused for another reason.\n--- got ---\n%\n--- want it to hold ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: % (%)', label, got;
END $$;
CREATE FUNCTION da.sign_in(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', CASE WHEN p_user IS NULL THEN '' ELSE json_build_object('sub', p_user, 'role', 'authenticated')::text END, true);
  PERFORM set_config('request.jwt.claim.sub', COALESCE(p_user::text, ''), true);
  PERFORM set_config('request.jwt.claim.role', CASE WHEN p_user IS NULL THEN '' ELSE 'authenticated' END, true);
END $$;
-- One question as one person, under the row policies: its answer as text, or 'ERROR: ' and the refusal's words.
-- A null person is signed in to nothing. The statement gets its own snapshot, so it reads what the one before wrote.
CREATE FUNCTION da.ask(p_user uuid, p_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  PERFORM da.sign_in(p_user);
  EXECUTE 'SET LOCAL ROLE authenticated';
  BEGIN
    EXECUTE p_sql INTO v;
  EXCEPTION WHEN OTHERS THEN
    v := 'ERROR: ' || SQLERRM;
  END;
  EXECUTE 'RESET ROLE';
  PERFORM da.sign_in(NULL);
  RETURN v;
END $$;
-- One write as one person: how many rows it changed, or 'ERROR: ' and the refusal's words.
CREATE FUNCTION da.does(p_user uuid, p_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text; n bigint;
BEGIN
  PERFORM da.sign_in(p_user);
  EXECUTE 'SET LOCAL ROLE authenticated';
  BEGIN
    EXECUTE p_sql;
    GET DIAGNOSTICS n = ROW_COUNT;
    v := n::text;
  EXCEPTION WHEN OTHERS THEN
    v := 'ERROR: ' || SQLERRM;
  END;
  EXECUTE 'RESET ROLE';
  PERFORM da.sign_in(NULL);
  RETURN v;
END $$;
-- The loads a job hands back, one a line: where it is kept, its name, who brings it, how many lines, how many days
-- from today it is due, and what the last press said was missing.
CREATE FUNCTION da.line(j jsonb) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT COALESCE(string_agg(
    (e->>'source') || ' ' || (e->>'title') || ' / ' || COALESCE(e->>'from', '-') || ' / ' || jsonb_array_length(e->'line_ids')::text
      || ' / ' || ((e->>'expected_on')::date - public.app_today())::text
      || ' / ' || CASE WHEN jsonb_typeof(e->'short') = 'object' THEN 'short ' || COALESCE(e->'short'->>'missing', '(no words)') || ' by ' || COALESCE(e->'short'->>'by', '?') ELSE '-' END,
    '; ' ORDER BY ord), '(none)')
  FROM jsonb_array_elements(j) WITH ORDINALITY AS t(e, ord)
$$;
CREATE FUNCTION da.loads(p_user uuid, p_job uuid) RETURNS text LANGUAGE sql AS $$
  SELECT da.ask(p_user, format('SELECT da.line(public.delivery_loads_for_job(%L))', p_job))
$$;
-- The press, as one person.
CREATE FUNCTION da.press(p_user uuid, p_job uuid, p_source text, p_wait uuid, p_lines uuid[], p_answer text, p_missing text DEFAULT NULL, p_lat float8 DEFAULT NULL, p_lng float8 DEFAULT NULL, p_acc float8 DEFAULT NULL) RETURNS text LANGUAGE sql AS $$
  SELECT da.ask(p_user, format('SELECT public.delivery_arrive(%L, %L, %L, %L::uuid[], %L, %L, %L, %L, %L)', p_job, p_source, p_wait, p_lines, p_answer, p_missing, p_lat, p_lng, p_acc))
$$;
-- Who of the bed's people a job-keyed question says yes to, as each one asks: their first names, in id order.
CREATE FUNCTION da.who(p_fn text, p_job uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE u record; out text := '';
BEGIN
  FOR u IN SELECT id, name FROM public.users WHERE id::text LIKE '00000000-0000-0000-0000-00000050200_' ORDER BY id LOOP
    IF da.ask(u.id, format('SELECT public.%I(%L)::text', p_fn, p_job)) = 'true' THEN
      out := out || CASE WHEN out = '' THEN '' ELSE ', ' END || split_part(u.name, ' ', 1);
    END IF;
  END LOOP;
  RETURN COALESCE(NULLIF(out, ''), '(nobody)');
END $$;
CREATE TABLE da.got (label text PRIMARY KEY, id text);
GRANT USAGE ON SCHEMA da TO authenticated, anon, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA da TO authenticated, anon, service_role;

-- Dana is the office, Marcus the leader and Devon the dev. Priya estimates and Rosa is a digital twin. Hector, Tia and
-- Sal the superintendent are on the Cedar Bluff job's team, and Tia is in training. Otis is on its schedule today, Bea
-- the subcontractor was on it three weeks ago, and Cleo clocked in there. Nell is on no job. Pat is a primary and
-- Cedar Bluff's account manager, and Quinn is the account manager of the other jobs.
INSERT INTO auth.users (id, email) VALUES
  (da.id('01'), 'dana@deliveryarrivals.test'), (da.id('02'), 'marcus@deliveryarrivals.test'), (da.id('03'), 'priya@deliveryarrivals.test'),
  (da.id('04'), 'hector@deliveryarrivals.test'), (da.id('05'), 'otis@deliveryarrivals.test'), (da.id('06'), 'tia@deliveryarrivals.test'),
  (da.id('07'), 'nell@deliveryarrivals.test'), (da.id('08'), 'pat@deliveryarrivals.test'), (da.id('09'), 'quinn@deliveryarrivals.test'),
  (da.id('0a'), 'rosa@deliveryarrivals.test'), (da.id('0b'), 'cleo@deliveryarrivals.test'), (da.id('0c'), 'devon@deliveryarrivals.test'),
  (da.id('0d'), 'sal@deliveryarrivals.test'), (da.id('0e'), 'bea@deliveryarrivals.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin, archived_at) VALUES
  (da.id('01'), 'dana@deliveryarrivals.test', 'Dana Office Da', 'assistant', false, false, NULL),
  (da.id('02'), 'marcus@deliveryarrivals.test', 'Marcus Master Da', 'master_technician', false, false, NULL),
  (da.id('03'), 'priya@deliveryarrivals.test', 'Priya Estimator Da', 'estimator', false, false, NULL),
  (da.id('04'), 'hector@deliveryarrivals.test', 'Hector Helper Da', 'helpers', false, false, NULL),
  (da.id('05'), 'otis@deliveryarrivals.test', 'Otis Helper Da', 'helpers', false, false, NULL),
  (da.id('06'), 'tia@deliveryarrivals.test', 'Tia Trainee Da', 'helpers', true, false, NULL),
  (da.id('07'), 'nell@deliveryarrivals.test', 'Nell Nowhere Da', 'helpers', false, false, NULL),
  (da.id('08'), 'pat@deliveryarrivals.test', 'Pat Primary Da', 'primary', false, false, NULL),
  (da.id('09'), 'quinn@deliveryarrivals.test', 'Quinn Primary Da', 'primary', false, false, NULL),
  (da.id('0a'), 'rosa@deliveryarrivals.test', 'Rosa Robot Da', 'estimator', false, true, NULL),
  (da.id('0b'), 'cleo@deliveryarrivals.test', 'Cleo Clock Da', 'helpers', false, false, NULL),
  (da.id('0c'), 'devon@deliveryarrivals.test', 'Devon Dev Da', 'dev', false, false, NULL),
  (da.id('0d'), 'sal@deliveryarrivals.test', 'Sal Super Da', 'superintendent', false, false, NULL),
  (da.id('0e'), 'bea@deliveryarrivals.test', 'Bea Sub Da', 'subcontractor', false, false, NULL)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only,
    is_digital_twin = EXCLUDED.is_digital_twin, archived_at = EXCLUDED.archived_at;

-- Cedar Bluff Lofts is the job its bid's order log belongs to: an older job was made from the same bid first.
-- Marsh water heater is another job with an order of its own. Aspen Grove Clinic is a GC project, and its job on the
-- ledger is the one it bills.
INSERT INTO public.service_types (id, name) VALUES (da.id('f9'), 'Delivery Arrivals Bed Work');
INSERT INTO public.bids (id, created_by, account_manager_id, service_type_id, project_name) VALUES
  (da.id('b1'), da.id('03'), NULL, da.id('f9'), 'Cedar Bluff Lofts bid'),
  (da.id('b2'), da.id('03'), NULL, da.id('f9'), 'Marsh water heater bid');
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, job_name, hcp_number, account_manager_user_id, account_manager_relationship, bid_id, created_at) VALUES
  (da.id('41'), da.id('02'), da.id('f9'), 'Cedar Bluff Lofts', 'J5021', da.id('08'), 'primary', da.id('b1'), now() - interval '2 days'),
  (da.id('44'), da.id('02'), da.id('f9'), 'Cedar Bluff Lofts, first try', 'J5024', da.id('09'), 'primary', da.id('b1'), now() - interval '30 days'),
  (da.id('42'), da.id('02'), da.id('f9'), 'Marsh water heater', 'J5022', da.id('09'), 'primary', da.id('b2'), now() - interval '3 days');
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, job_name, billing_only) VALUES
  (da.id('43'), da.id('02'), da.id('f9'), 'Aspen Grove Clinic billing', true);
INSERT INTO public.jobs_ledger_team_members (job_id, user_id) VALUES
  (da.id('41'), da.id('04')), (da.id('41'), da.id('06')), (da.id('41'), da.id('0d'))
  ON CONFLICT DO NOTHING;
INSERT INTO public.job_schedule_blocks (job_id, assignee_user_id, work_date, time_start, time_end) VALUES
  (da.id('41'), da.id('05'), public.app_today(), '08:00', '16:00'),
  (da.id('41'), da.id('0e'), public.app_today() - 21, '08:00', '16:00');
INSERT INTO public.clock_sessions (user_id, job_ledger_id, clocked_in_at, work_date, notes, revoked_at) VALUES
  (da.id('0b'), da.id('41'), now() - interval '2 hours', public.app_today(), 'Delivery arrivals bed', NULL);

INSERT INTO public.customers (id, name, master_user_id) VALUES (da.id('51'), 'Aspen Grove Owner Da', da.id('02'));
INSERT INTO public.projects (id, name, customer_id) VALUES (da.id('61'), 'Aspen Grove Clinic', da.id('51'));
INSERT INTO public.gc_projects (project_id, stage, started_on, owner_contract_signed_on, owner_pay_days, project_manager_user_id, billing_job_id) VALUES
  (da.id('61'), 'building', public.app_today() - 40, public.app_today() - 50, 10, da.id('01'), da.id('43'));
-- The schedule's own row, drawn as a plan write does (gc_schedule_bump's flag): its guard refuses a bare insert.
SELECT set_config('gc.schedule_plan_write', 'on', true);
INSERT INTO public.gc_schedules (project_id, drafted_on) VALUES (da.id('61'), public.app_today() - 35);
SELECT set_config('gc.schedule_plan_write', '', true);
-- Due today, overdue, due tomorrow, in already, and a permit, which is no delivery.
INSERT INTO public.gc_schedule_waits (id, project_id, kind, title, who, expected_on, done_on) VALUES
  (da.id('71'), da.id('61'), 'delivery', 'Cast iron, level 2', 'Harbor Supply', public.app_today(), NULL),
  (da.id('72'), da.id('61'), 'delivery', 'Roof drains', '', public.app_today() - 1, NULL),
  (da.id('73'), da.id('61'), 'delivery', 'Air handlers', 'Harbor Supply', public.app_today() + 1, NULL),
  (da.id('74'), da.id('61'), 'delivery', 'Rebar', '', public.app_today() - 2, public.app_today()),
  (da.id('75'), da.id('61'), 'permit', 'Plumbing permit', '', public.app_today(), NULL);

-- The bid's submittals name a tag's product and its house. The newest revision that carries the tag is the one read.
INSERT INTO public.supply_houses (id, name) VALUES (da.id('f1'), 'Harbor Supply'), (da.id('f2'), 'Ridgeline Pipe');
INSERT INTO public.bid_submittals (id, bid_id, job_ledger_id, rev_number) VALUES
  (da.id('a1'), da.id('b1'), da.id('41'), 1), (da.id('a2'), da.id('b1'), da.id('41'), 2);
INSERT INTO public.bid_submittal_items (id, submittal_id, tag, submitted_manufacturer, submitted_model, specified_manufacturer, specified_model, supply_house_id) VALUES
  (da.id('c1'), da.id('a1'), 'LAV-1', 'Kohler', 'K-1000', NULL, NULL, da.id('f2')),
  (da.id('c2'), da.id('a2'), 'LAV-1', 'Kohler', 'K-2032', NULL, NULL, da.id('f1')),
  (da.id('c3'), da.id('a2'), 'WH-2', NULL, NULL, 'Rheem', 'XE50', NULL);
INSERT INTO public.bid_submittal_item_parts (id, bid_id, item_id, label, procure_key, supply_house_id) VALUES
  (da.id('d1'), da.id('b1'), da.id('c2'), 'Carrier, lav', da.id('e1'), da.id('f2'));
-- Cedar Bluff's order log. Two lines on PO-7 due today are one load, whatever the capitals of its number. A third
-- line on PO-7 due yesterday is its own load. A tag's line and a part's line carry no number, so each is a load.
INSERT INTO public.bid_procurement_items (id, bid_id, tag, part_key, label, po_ref, ordered_on, expected_on, delivered_on, sort_order) VALUES
  (da.id('81'), da.id('b1'), NULL, NULL, 'Water heaters', 'PO-7', public.app_today() - 5, public.app_today(), NULL, 1),
  (da.id('82'), da.id('b1'), 'WH-2', NULL, '', ' po-7', public.app_today() - 5, public.app_today(), NULL, 2),
  (da.id('83'), da.id('b1'), 'LAV-1', NULL, '', '', public.app_today() - 9, public.app_today() - 1, NULL, 3),
  (da.id('84'), da.id('b1'), 'LAV-1', da.id('e1'), '', '', public.app_today() - 9, public.app_today(), NULL, 4),
  (da.id('85'), da.id('b1'), NULL, NULL, 'Trim kits', '', public.app_today() - 2, public.app_today() + 1, NULL, 5),
  (da.id('86'), da.id('b1'), NULL, NULL, 'Hangers', '', public.app_today() - 6, public.app_today() - 1, public.app_today(), 6),
  (da.id('87'), da.id('b1'), NULL, NULL, 'Backflow', '', NULL, public.app_today(), NULL, 7),
  (da.id('88'), da.id('b1'), NULL, NULL, 'Floor sinks', 'PO-7', public.app_today() - 5, public.app_today() - 1, NULL, 8),
  (da.id('89'), da.id('b2'), NULL, NULL, 'Marsh heater', 'PO-9', public.app_today() - 3, public.app_today(), NULL, 1);
-- Hector's ticket, Otis's, and one of Hector's that he removed.
INSERT INTO public.counter_tickets (id, taken_by, taken_by_name, job_id, added_at, removed_at) VALUES
  (da.id('91'), da.id('04'), 'Hector Helper Da', da.id('41'), now(), NULL),
  (da.id('92'), da.id('05'), 'Otis Helper Da', da.id('41'), now(), NULL),
  (da.id('93'), da.id('04'), 'Hector Helper Da', da.id('41'), now(), now());

-- 0 · What the migration left: the grants, the policies, the fences, the foreign keys and the functions.
SELECT da.same('a signed-in caller holds the four verbs, which the policies narrow, and nobody signed out holds any',
  has_table_privilege('authenticated', 'public.delivery_arrivals', 'SELECT')::text
  || has_table_privilege('authenticated', 'public.delivery_arrivals', 'INSERT')::text
  || has_table_privilege('authenticated', 'public.delivery_arrivals', 'UPDATE')::text
  || has_table_privilege('authenticated', 'public.delivery_arrivals', 'DELETE')::text
  || has_table_privilege('authenticated', 'public.delivery_arrivals', 'TRUNCATE')::text
  || has_table_privilege('anon', 'public.delivery_arrivals', 'SELECT')::text
  || has_table_privilege('anon', 'public.delivery_arrivals', 'INSERT')::text,
  'truetruetruetruefalsefalsefalse');
SELECT da.same('the table''s own policies: one read, and a dev''s three writes',
  (SELECT string_agg(policyname || ' ' || cmd, ', ' ORDER BY policyname) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'delivery_arrivals' AND permissive = 'PERMISSIVE'),
  'delivery_arrivals_dev_delete DELETE, delivery_arrivals_dev_insert INSERT, delivery_arrivals_dev_update UPDATE, delivery_arrivals_select SELECT');
SELECT da.same('the fences reached it: training mode, the twins and the archived seal',
  (SELECT string_agg(policyname, ', ' ORDER BY policyname) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'delivery_arrivals' AND permissive = 'RESTRICTIVE'),
  'archived_fence, digital_twin_write_fence_delete, digital_twin_write_fence_insert, digital_twin_write_fence_update, read_only_users_cannot_delete, read_only_users_cannot_insert, read_only_users_cannot_update');
SELECT da.same('a twin writes no row of it, whatever the row',
  (SELECT string_agg(COALESCE(qual, with_check), ' | ' ORDER BY policyname) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'delivery_arrivals' AND policyname LIKE 'digital_twin_write_fence_%'),
  '((NOT is_digital_twin()) OR false) | ((NOT is_digital_twin()) OR false) | ((NOT is_digital_twin()) OR false)');
SELECT da.same('and the statement block of training mode',
  (SELECT count(*)::text FROM pg_trigger WHERE tgrelid = 'public.delivery_arrivals'::regclass AND tgname = 'read_only_block_stmt'), '1');
SELECT da.same('a deleted wait, project or job takes its arrivals with it, and a deleted ticket, account or landed purchase order leaves them',
  (SELECT string_agg(confrelid::regclass::text || ' ' || confdeltype::text, ', ' ORDER BY confrelid::regclass::text) FROM pg_constraint WHERE conrelid = 'public.delivery_arrivals'::regclass AND contype = 'f'),
  'counter_tickets n, gc_schedule_waits c, jobs_ledger c, projects c, purchase_orders n, users n');
SELECT da.same('only the landing wrapper reads as the caller',
  (SELECT string_agg(p.proname || ' ' || p.prosecdef::text, ', ' ORDER BY p.proname) FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname LIKE 'delivery\_%'),
  'delivery_arrival_set_ticket true, delivery_arrive true, delivery_can_touch_job true, delivery_land_order false, delivery_loads_for_job true, delivery_order_bid_of_job true');
SELECT da.same('a signed-in caller runs five of them and not the internal one, and nobody signed out runs any',
  (SELECT string_agg(p.proname || ' ' || has_function_privilege('authenticated', p.oid, 'EXECUTE')::text || ' ' || has_function_privilege('anon', p.oid, 'EXECUTE')::text, ', ' ORDER BY p.proname)
   FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname LIKE 'delivery\_%'),
  'delivery_arrival_set_ticket true false, delivery_arrive true false, delivery_can_touch_job true false, delivery_land_order true false, delivery_loads_for_job true false, delivery_order_bid_of_job false false');

-- 1 · Who may take a delivery on a job. The same people the site ledger lets touch the job, person by person.
SELECT da.same('on Cedar Bluff: the office, its team, its schedule, its clock, its sub and its account manager',
  da.who('delivery_can_touch_job', da.id('41')), 'Dana, Marcus, Hector, Otis, Tia, Pat, Cleo, Devon, Sal, Bea');
SELECT da.same('on Marsh: the office and its account manager', da.who('delivery_can_touch_job', da.id('42')), 'Dana, Marcus, Quinn, Devon');
SELECT da.same('on the clinic''s billing job: the office alone', da.who('delivery_can_touch_job', da.id('43')), 'Dana, Marcus, Devon');
SELECT da.same('the site ledger says the same of Cedar Bluff', da.who('on_site_can_touch_job', da.id('41')), da.who('delivery_can_touch_job', da.id('41')));
SELECT da.same('and of Marsh', da.who('on_site_can_touch_job', da.id('42')), da.who('delivery_can_touch_job', da.id('42')));
SELECT da.same('and of the billing job', da.who('on_site_can_touch_job', da.id('43')), da.who('delivery_can_touch_job', da.id('43')));
SELECT da.same('and of the older job of the same bid', da.who('on_site_can_touch_job', da.id('44')), da.who('delivery_can_touch_job', da.id('44')));
SELECT da.same('nobody signed in to nothing', da.ask(NULL, format('SELECT public.delivery_can_touch_job(%L)::text', da.id('41'))), 'false');
SELECT da.same('a job that is not there', da.ask(da.id('01'), format('SELECT public.delivery_can_touch_job(%L)::text', da.id('ff'))), 'false');
SELECT da.refused('the internal function is not a signed-in caller''s', da.ask(da.id('01'), format('SELECT public.delivery_order_bid_of_job(%L)::text', da.id('41'))), 'permission denied');

-- 2 · The loads a job's people read: due today or overdue, not in, named and grouped as the office's list does.
SELECT da.same('Hector reads Cedar Bluff''s four loads, the overdue ones first',
  da.loads(da.id('04'), da.id('41')),
  'order Floor sinks / - / 1 / -1 / -; order Kohler K-2032 / Harbor Supply / 1 / -1 / -; order Carrier, lav / Ridgeline Pipe / 1 / 0 / -; order Water heaters and 1 more / - / 2 / 0 / -');
SELECT da.same('the office reads the clinic''s two delivery waits on its billing job',
  da.loads(da.id('01'), da.id('43')),
  'wait Roof drains / - / 0 / -1 / -; wait Cast iron, level 2 / Harbor Supply / 0 / 0 / -');
SELECT da.same('each load carries these words and no others, so no money',
  da.ask(da.id('04'), format('SELECT string_agg(DISTINCT k, '', '' ORDER BY k) FROM jsonb_array_elements(public.delivery_loads_for_job(%L)) e, jsonb_object_keys(e) k', da.id('41'))),
  'expected_on, from, line_ids, project_id, short, source, title, wait_id');
SELECT da.same('a wait names its row and its project, and an order its lines',
  da.ask(da.id('01'), format('SELECT (e->>''wait_id'') || '' '' || (e->>''project_id'') || '' '' || (e->''line_ids'')::text FROM jsonb_array_elements(public.delivery_loads_for_job(%L)) e WHERE e->>''title'' = ''Roof drains''', da.id('43'))),
  da.id('72')::text || ' ' || da.id('61')::text || ' []');
SELECT da.same('the two lines of PO-7 due today, in id order',
  da.ask(da.id('04'), format('SELECT (e->''line_ids'')::text || '' '' || COALESCE(e->>''wait_id'', ''-'') || '' '' || COALESCE(e->>''project_id'', ''-'') FROM jsonb_array_elements(public.delivery_loads_for_job(%L)) e WHERE e->>''title'' LIKE ''Water heaters%%''', da.id('41'))),
  '["' || da.id('81')::text || '", "' || da.id('82')::text || '"] - -');
SELECT da.same('Marsh has its own load and none of Cedar Bluff''s', da.loads(da.id('01'), da.id('42')), 'order Marsh heater / - / 1 / 0 / -');
SELECT da.same('the older job of the same bid has no order log', da.loads(da.id('01'), da.id('44')), '(none)');
SELECT da.same('Hector is not on the clinic''s billing job and reads none of its loads', da.loads(da.id('04'), da.id('43')), '(none)');
SELECT da.same('Nell is on no job and reads none', da.loads(da.id('07'), da.id('41')), '(none)');
SELECT da.same('Priya estimates and is not on the job, so this door hands her none', da.loads(da.id('03'), da.id('41')), '(none)');
SELECT da.same('Rosa the twin reads none', da.loads(da.id('0a'), da.id('41')), '(none)');
SELECT da.same('Tia in training reads them', (da.loads(da.id('06'), da.id('41')) LIKE 'order Floor sinks%')::text, 'true');
SELECT da.same('nobody signed in to nothing reads any', da.loads(NULL, da.id('41')), '(none)');

-- 3 · The press says no, in words.
SELECT da.refused('nobody signed in', da.press(NULL, da.id('41'), 'order', NULL, ARRAY[da.id('83')], 'all'), 'Sign in to say a delivery is here.');
SELECT da.refused('Tia in training', da.press(da.id('06'), da.id('41'), 'order', NULL, ARRAY[da.id('83')], 'all'), 'A training account cannot say a delivery is here.');
SELECT da.refused('Rosa the twin', da.press(da.id('0a'), da.id('41'), 'order', NULL, ARRAY[da.id('83')], 'all'), 'A digital twin cannot say a delivery is here.');
SELECT da.refused('Nell, on no job', da.press(da.id('07'), da.id('41'), 'order', NULL, ARRAY[da.id('83')], 'all'), 'You are not on this job');
SELECT da.refused('Priya, who is not on the job', da.press(da.id('03'), da.id('41'), 'order', NULL, ARRAY[da.id('83')], 'all'), 'You are not on this job');
SELECT da.refused('Hector on the clinic''s job, which he is not on', da.press(da.id('04'), da.id('43'), 'wait', da.id('71'), NULL, 'all'), 'You are not on this job');
SELECT da.refused('the clinic''s wait pressed under Cedar Bluff', da.press(da.id('04'), da.id('41'), 'wait', da.id('71'), NULL, 'all'), 'That delivery is not on this job.');
SELECT da.refused('Marsh''s line pressed under Cedar Bluff', da.press(da.id('04'), da.id('41'), 'order', NULL, ARRAY[da.id('83'), da.id('89')], 'all'), 'A line of that order is not on this job.');
SELECT da.refused('Cedar Bluff''s line pressed under the older job of its bid', da.press(da.id('01'), da.id('44'), 'order', NULL, ARRAY[da.id('83')], 'all'), 'That order is not on this job.');
SELECT da.refused('a permit is no delivery', da.press(da.id('01'), da.id('43'), 'wait', da.id('75'), NULL, 'all'), 'That delivery is not on this job.');
SELECT da.refused('a wait that is in already', da.press(da.id('01'), da.id('43'), 'wait', da.id('74'), NULL, 'all'), 'That delivery is already in.');
SELECT da.refused('a line that is in already', da.press(da.id('04'), da.id('41'), 'order', NULL, ARRAY[da.id('86')], 'short'), 'A line of that order is already in.');
SELECT da.refused('a line not ordered yet', da.press(da.id('04'), da.id('41'), 'order', NULL, ARRAY[da.id('87')], 'all'), 'A line of that delivery is not ordered yet.');
SELECT da.refused('an answer that is neither word', da.press(da.id('04'), da.id('41'), 'order', NULL, ARRAY[da.id('83')], 'most'), 'Say that all of it is here, or that some is missing.');
SELECT da.refused('no answer', da.press(da.id('04'), da.id('41'), 'order', NULL, ARRAY[da.id('83')], NULL), 'Say that all of it is here, or that some is missing.');
SELECT da.refused('a load kept nowhere', da.press(da.id('04'), da.id('41'), 'truck', NULL, ARRAY[da.id('83')], 'all'), 'A delivery is on the schedule or on the order log.');
SELECT da.refused('an order with no lines', da.press(da.id('04'), da.id('41'), 'order', NULL, '{}'::uuid[], 'all'), 'Name the lines that came.');
SELECT da.refused('an order whose lines are all empty', da.press(da.id('04'), da.id('41'), 'order', NULL, ARRAY[NULL]::uuid[], 'all'), 'Name the lines that came.');
SELECT da.refused('a wait with no row named', da.press(da.id('01'), da.id('43'), 'wait', NULL, NULL, 'all'), 'Name the delivery that came.');
SELECT da.refused('nobody signed out runs it at all',
  (SELECT CASE WHEN has_function_privilege('anon', 'public.delivery_arrive(uuid, text, uuid, uuid[], text, text, double precision, double precision, double precision)', 'EXECUTE') THEN 'allowed' ELSE 'ERROR: permission denied for function delivery_arrive' END),
  'permission denied');
SELECT da.same('not one refusal kept a row', (SELECT count(*)::text FROM public.delivery_arrivals), '0');

-- 4 · Some is missing, on the two lines of PO-7. The row keeps the words and the place, and the lines stay out.
INSERT INTO da.got VALUES ('short', da.press(da.id('04'), da.id('41'), 'order', NULL, ARRAY[da.id('82'), da.id('81'), da.id('82')], 'short', '  2 boxes  ', 32.7555, -97.3308, 12.5));
SELECT da.same('the press hands back the row''s id', (SELECT (id ~ '^[0-9a-f-]{36}$')::text FROM da.got WHERE label = 'short'), 'true');
SELECT da.same('the row: an order, its lines sorted with no repeat, short, the words trimmed, the place, Hector, today, the instant of the press',
  (SELECT a.source || ' ' || a.line_ids::text || ' ' || COALESCE(a.wait_id::text, '-') || ' ' || COALESCE(a.project_id::text, '-') || ' ' || a.answer || ' [' || a.missing || '] ' || a.lat::text || ' ' || a.lng::text || ' ' || a.accuracy_m::text
     || ' ' || a.by_name || ' ' || (a.by_user = da.id('04'))::text || ' ' || (a.arrived_on = public.app_today())::text || ' ' || (a.arrived_at BETWEEN now() AND clock_timestamp())::text || ' ' || (a.job_id = da.id('41'))::text || ' ' || COALESCE(a.ticket_id::text, '-')
   FROM public.delivery_arrivals a WHERE a.id::text = (SELECT id FROM da.got WHERE label = 'short')),
  'order {' || da.id('81')::text || ',' || da.id('82')::text || '} - - short [2 boxes] 32.7555 -97.3308 12.5 Hector Helper Da true true true true -');
SELECT da.same('the lines are not marked delivered', (SELECT count(*)::text FROM public.bid_procurement_items WHERE id IN (da.id('81'), da.id('82')) AND delivered_on IS NULL), '2');
SELECT da.same('the load stays on the list, with what is missing',
  da.loads(da.id('05'), da.id('41')),
  'order Floor sinks / - / 1 / -1 / -; order Kohler K-2032 / Harbor Supply / 1 / -1 / -; order Carrier, lav / Ridgeline Pipe / 1 / 0 / -; order Water heaters and 1 more / - / 2 / 0 / short 2 boxes by Hector Helper Da');
SELECT da.same('the same press sent again answers the same row',
  da.press(da.id('04'), da.id('41'), 'order', NULL, ARRAY[da.id('81'), da.id('82')], 'short', '2 boxes'), (SELECT id FROM da.got WHERE label = 'short'));
SELECT da.same('and keeps one row', (SELECT count(*)::text FROM public.delivery_arrivals), '1');
INSERT INTO da.got VALUES ('short2', da.press(da.id('04'), da.id('41'), 'order', NULL, ARRAY[da.id('81'), da.id('82')], 'short', '1 box now', 95, -97.3308, 5));
SELECT da.same('other words are another press, and a latitude off the globe is kept as no place',
  (SELECT a.missing || ' ' || (a.lat IS NULL)::text || (a.lng IS NULL)::text || (a.accuracy_m IS NULL)::text FROM public.delivery_arrivals a WHERE a.id::text = (SELECT id FROM da.got WHERE label = 'short2')),
  '1 box now truetruetrue');
INSERT INTO da.got VALUES ('half', da.press(da.id('04'), da.id('41'), 'order', NULL, ARRAY[da.id('88')], 'short', NULL, 32.7555, NULL, 5));
SELECT da.same('half a place is no place, and Some is missing may carry no words',
  (SELECT COALESCE(a.missing, '(no words)') || ' ' || (a.lat IS NULL)::text || (a.lng IS NULL)::text || (a.accuracy_m IS NULL)::text FROM public.delivery_arrivals a WHERE a.id::text = (SELECT id FROM da.got WHERE label = 'half')),
  '(no words) truetruetrue');
INSERT INTO da.got VALUES ('nan', da.press(da.id('0b'), da.id('41'), 'order', NULL, ARRAY[da.id('83')], 'short', 'the trim', 'NaN'::float8, -97.3308, 5));
SELECT da.same('a latitude that is not a number is no place',
  (SELECT (a.lat IS NULL)::text || (a.lng IS NULL)::text FROM public.delivery_arrivals a WHERE a.id::text = (SELECT id FROM da.got WHERE label = 'nan')), 'truetrue');
INSERT INTO da.got VALUES ('acc', da.press(da.id('0d'), da.id('41'), 'order', NULL, ARRAY[da.id('84')], 'short', 'one carrier', 32.7555, -97.3308, -4));
SELECT da.same('a place with a reach below zero keeps the place and no reach',
  (SELECT a.lat::text || ' ' || a.lng::text || ' ' || (a.accuracy_m IS NULL)::text || ' ' || a.by_name FROM public.delivery_arrivals a WHERE a.id::text = (SELECT id FROM da.got WHERE label = 'acc')),
  '32.7555 -97.3308 true Sal Super Da');

-- 5 · All of it is here, on the same two lines, by Otis. The lines are delivered today and the load leaves the list.
INSERT INTO da.got VALUES ('all', da.press(da.id('05'), da.id('41'), 'order', NULL, ARRAY[da.id('81'), da.id('82')], 'all', 'ignored words', 32.7555, -97.3308, NULL));
SELECT da.same('the row: all, no words kept, the place with no reach, Otis',
  (SELECT a.answer || ' ' || COALESCE(a.missing, '-') || ' ' || a.lat::text || ' ' || (a.accuracy_m IS NULL)::text || ' ' || a.by_name FROM public.delivery_arrivals a WHERE a.id::text = (SELECT id FROM da.got WHERE label = 'all')),
  'all - 32.7555 true Otis Helper Da');
SELECT da.same('the two lines are delivered on the company''s day, and no other line is',
  (SELECT string_agg(right(id::text, 2), ',' ORDER BY id) FROM public.bid_procurement_items WHERE bid_id = da.id('b1') AND delivered_on = public.app_today()), '81,82,86');
SELECT da.same('Marsh''s line is untouched', (SELECT (delivered_on IS NULL)::text FROM public.bid_procurement_items WHERE id = da.id('89')), 'true');
SELECT da.same('the load is off the list',
  da.loads(da.id('04'), da.id('41')),
  'order Floor sinks / - / 1 / -1 / short (no words) by Hector Helper Da; order Kohler K-2032 / Harbor Supply / 1 / -1 / short the trim by Cleo Clock Da; order Carrier, lav / Ridgeline Pipe / 1 / 0 / short one carrier by Sal Super Da');
SELECT da.same('Otis''s press sent again answers the same row',
  da.press(da.id('05'), da.id('41'), 'order', NULL, ARRAY[da.id('82'), da.id('81')], 'all'), (SELECT id FROM da.got WHERE label = 'all'));
SELECT da.refused('Hector''s press on it now is told it is in', da.press(da.id('04'), da.id('41'), 'order', NULL, ARRAY[da.id('81'), da.id('82')], 'all'), 'A line of that order is already in.');
SELECT da.refused('and Some is missing on it too', da.press(da.id('05'), da.id('41'), 'order', NULL, ARRAY[da.id('81')], 'short', 'a box'), 'A line of that order is already in.');
SELECT da.same('six rows so far', (SELECT count(*)::text FROM public.delivery_arrivals), '6');

-- 5b · The landing (migration *_delivery_land_order, the owner's call 502-U1). Otis's All of it is here on PO-7 lands
-- the parts of the one Materials purchase order named PO-7 in the job's Unsorted place, once. Under a savepoint, so
-- the sections after it read the bed as section 5 left it.
SAVEPOINT landing;
CREATE FUNCTION da.land(p_user uuid, p_arrival text) RETURNS text LANGUAGE sql AS $$
  SELECT da.ask(p_user, format('SELECT (r->>''landed'') || '' '' || COALESCE(r->>''order'', ''-'') || '' '' || COALESCE(r->>''why'', ''-'') FROM public.delivery_land_order(%L) AS r', p_arrival))
$$;
CREATE FUNCTION da.landed_rows() RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(m.part_name || ' x' || m.quantity || ' ' || COALESCE(m.manufacturer, '-') || ' ' || m.reason || ' ' || m.source || ' by ' || m.by_name || ' in ' || c.kind || ' ' || c.label, '; ' ORDER BY m.part_name)
  FROM public.job_material_movements m JOIN public.job_containers c ON c.id = m.to_container_id
  WHERE m.job_id = da.id('41')
$$;
SELECT da.same('the grant: signed-in people call the landing, and nobody else',
  (SELECT has_function_privilege('authenticated', 'public.delivery_land_order(uuid)', 'EXECUTE')::text || ' ' || has_function_privilege('anon', 'public.delivery_land_order(uuid)', 'EXECUTE')::text), 'true false');
SELECT da.refused('Hector did not press, so the landing is not his', da.land(da.id('04'), (SELECT id FROM da.got WHERE label = 'all')), 'The person who took the delivery in lands it.');
SELECT da.refused('Nell is on no job', da.land(da.id('07'), (SELECT id FROM da.got WHERE label = 'all')), 'That delivery is not on a job of yours.');
SELECT da.refused('Tia in training', da.land(da.id('06'), (SELECT id FROM da.got WHERE label = 'all')), 'A training account cannot land a delivery.');
SELECT da.refused('nobody signed in', da.land(NULL, (SELECT id FROM da.got WHERE label = 'all')), 'Sign in to land a delivery.');
SELECT da.same('no Materials order is named PO-7 yet: nothing lands', da.land(da.id('05'), (SELECT id FROM da.got WHERE label = 'all')), '0 - no_match');

INSERT INTO public.material_parts (id, name, manufacturer, service_type_id) VALUES
  (da.id('aa'), 'Water heater, 50 gal', 'Bradford Da', da.id('f9')), (da.id('ab'), 'Expansion tank', NULL, da.id('f9'));
INSERT INTO public.purchase_orders (id, name, created_by, service_type_id) VALUES (da.id('ac'), 'PO-7', da.id('01'), da.id('f9'));
SELECT da.same('empty order stays unnamed for a helper', da.land(da.id('05'), (SELECT id FROM da.got WHERE label = 'all')), '0 - empty');
INSERT INTO public.purchase_order_items (purchase_order_id, part_id, quantity, price_at_time, sequence_order) VALUES
  (da.id('ac'), da.id('aa'), 6, 0, 1), (da.id('ac'), da.id('ab'), 2.4, 0, 2);
INSERT INTO public.purchase_orders (id, name, created_by, service_type_id) VALUES (da.id('ad'), ' po-7', da.id('01'), da.id('f9'));
SELECT da.same('two orders carry the number: nothing lands', da.land(da.id('05'), (SELECT id FROM da.got WHERE label = 'all')), '0 - many');
DELETE FROM public.purchase_orders WHERE id = da.id('ad');
SELECT da.same('nothing is on the job''s ledger yet', COALESCE(da.landed_rows(), '-'), '-');

-- A picked order with a name wholly independent of the typed supplier reference.
SAVEPOINT privacy;
UPDATE public.purchase_orders SET name = 'Private-502' WHERE id = da.id('ac');
UPDATE public.bid_procurement_items SET purchase_order_id = da.id('ac') WHERE id IN (da.id('88'), da.id('83'));
SELECT da.same('the master sees no orders', da.ask(da.id('02'), 'SELECT count(*) FROM public.purchase_orders'), '0');
SELECT da.same('the office can read this order', da.ask(da.id('01'), 'SELECT name FROM public.purchase_orders'), 'Private-502');
SELECT da.refused('the match helper cannot be queried directly',
  da.ask(da.id('02'), 'SELECT public.materials_arrival_order(ARRAY[da.id(''88'')])'), 'permission denied');
SELECT da.same('the posting core is a definer closed to anonymous callers',
  (SELECT (prosecdef AND NOT has_function_privilege('anon', oid, 'EXECUTE'))::text
   FROM pg_proc WHERE oid = 'app_private.delivery_land_order_core(uuid)'::regprocedure), 'true');
SELECT set_config('request.path', '/rpc/delivery_land_order_core', true);
SELECT da.refused('the API cannot call the internal writer by name',
  da.ask(da.id('02'), 'SELECT app_private.delivery_land_order_core(NULL)'), 'Post through delivery_land_order');
SELECT set_config('request.path', '/rpc/delivery_land_order', true);

-- Exercise the upgrade itself with genuine old writes, including a still-open receipt.
SAVEPOINT upgrade;
:recovery_sql
INSERT INTO da.got VALUES ('old', da.press(da.id('02'), da.id('41'), 'order', NULL, ARRAY[da.id('88')], 'all'));
SELECT da.same('old posting exposed the name', da.land(da.id('02'), (SELECT id FROM da.got WHERE label = 'old')), '2 Private-502 -');
INSERT INTO da.got VALUES ('late', da.press(da.id('02'), da.id('41'), 'order', NULL, ARRAY[da.id('83')], 'all'));
SELECT da.same('the old pending row contained the name',
  da.ask(da.id('02'), 'SELECT pending_inventory FROM public.delivery_arrivals WHERE pending_inventory IS NOT NULL'), 'Private-502');
INSERT INTO public.job_material_movements (job_id, part_name, quantity, reason, to_container_id, source, by_user_id, at)
  SELECT job_id, 'Independent bill', 1, 'delivered', id, 'Private-502', da.id('02'), now() - interval '1 day'
  FROM public.job_containers WHERE job_id = da.id('41') AND kind = 'unsorted';
:privacy_sql
:privacy_sql
SELECT da.same('old completed and pending receipts have no name in their entire row',
  da.ask(da.id('02'), 'SELECT count(*) FROM public.delivery_arrivals a WHERE to_jsonb(a)::text LIKE ''%Private-502%'''), '0');
SELECT da.same('old movement copies cleared, independent bill source intact',
  da.ask(da.id('02'), 'SELECT string_agg(source, '','' ORDER BY source) FROM public.job_material_movements'), 'Delivery,Delivery,Private-502');
SELECT da.same('cleanup preserves the fingerprint for the old open receipt',
  (SELECT (inventory_stamp = (public.materials_arrival_order(line_ids)->>'stamp'))::text
   FROM public.delivery_arrivals WHERE id::text = (SELECT id FROM da.got WHERE label = 'late')), 'true');
SELECT da.same('old completed receipt replays without a name', da.land(da.id('02'), (SELECT id FROM da.got WHERE label = 'old')), '2 - -');
SELECT da.same('old request stays eligible', da.ask(da.id('02'), 'SELECT pending_inventory FROM public.delivery_arrivals WHERE pending_inventory IS NOT NULL'), 'Delivery');
SELECT da.same('old duplicate identifies the earlier load privately', da.land(da.id('02'), (SELECT id FROM da.got WHERE label = 'late')), '0 - already');
SELECT da.same('no new movements on upgrade or replay', (SELECT count(*)::text FROM public.job_material_movements), '3');
ROLLBACK TO SAVEPOINT upgrade;

INSERT INTO da.got VALUES ('private', da.press(da.id('02'), da.id('41'), 'order', NULL, ARRAY[da.id('88')], 'all'));
SELECT da.same('pending JSON carries a neutral marker',
  da.ask(da.id('02'), 'SELECT jsonb_agg(pending_inventory) FROM public.delivery_arrivals WHERE by_user = auth.uid() AND pending_inventory IS NOT NULL AND landed_at IS NULL'), '["Delivery"]');
-- Reproduce the legacy name collision without changing the label after creation.
INSERT INTO public.job_containers (id, job_id, label, kind, created_by)
  VALUES (da.id('da'), da.id('41'), 'Unsorted', 'unsorted', da.id('01'));
UPDATE public.job_containers SET kind = 'box' WHERE id = da.id('da');
SELECT da.same('blocked destination hides the name', da.land(da.id('02'), (SELECT id FROM da.got WHERE label = 'private')), '0 - no_place');
SAVEPOINT owns;
UPDATE public.purchase_orders SET created_by = da.id('02') WHERE id = da.id('ac');
SELECT da.same('blocked destination names a readable order', da.land(da.id('02'), (SELECT id FROM da.got WHERE label = 'private')), '0 Private-502 no_place');
ROLLBACK TO SAVEPOINT owns;
DELETE FROM public.job_containers WHERE id = da.id('da');
SELECT da.same('exact restricted posting JSON contains neither name nor internal order id',
  da.ask(da.id('02'), format('SELECT public.delivery_land_order(%L)', (SELECT id FROM da.got WHERE label = 'private'))),
  '{"landed":2,"order":null,"why":null}'::jsonb::text);
SELECT da.same('direct receipt contains no copy of the restricted label',
  da.ask(da.id('02'), 'SELECT count(*) FROM public.delivery_arrivals a WHERE landed_at IS NOT NULL AND to_jsonb(a)::text NOT LIKE ''%Private-502%'''), '1');
SELECT da.same('movement sources visible to this recipient are neutral',
  da.ask(da.id('02'), 'SELECT string_agg(source, '','') FROM public.job_material_movements'), 'Delivery,Delivery');
SELECT da.same('restricted replay hides the name', da.land(da.id('02'), (SELECT id FROM da.got WHERE label = 'private')), '2 - -');
UPDATE public.purchase_orders SET created_by = da.id('02'), name = 'Renamed-502' WHERE id = da.id('ac');
SELECT da.same('same role now owns the order', da.ask(da.id('02'), 'SELECT name FROM public.purchase_orders'), 'Renamed-502');
SELECT da.same('authorized replay uses the current name', da.land(da.id('02'), (SELECT id FROM da.got WHERE label = 'private')), '2 Renamed-502 -');
UPDATE public.purchase_orders SET created_by = da.id('01') WHERE id = da.id('ac');
SELECT da.same('loss of access hides it again', da.land(da.id('02'), (SELECT id FROM da.got WHERE label = 'private')), '2 - -');
UPDATE public.purchase_orders SET created_by = da.id('02') WHERE id = da.id('ac');
DELETE FROM public.purchase_orders WHERE id = da.id('ac');
SELECT da.same('a deleted order replays only the count', da.land(da.id('02'), (SELECT id FROM da.got WHERE label = 'private')), '2 - -');
UPDATE public.users SET archived_at = now() WHERE id = da.id('02');
SELECT da.refused('archived recipients cannot replay completed receipts',
  da.land(da.id('02'), (SELECT id FROM da.got WHERE label = 'private')), 'An archived account cannot land a delivery.');
SELECT da.same('one movement per matched line across all replays', (SELECT count(*)::text FROM public.job_material_movements), '2');
ROLLBACK TO SAVEPOINT privacy;
RELEASE SAVEPOINT privacy;

-- New receipts alone get recovery work. Use the real press, fail the second ledger row, then retry only inventory.
SAVEPOINT recovery;
SELECT da.same('older, unmatched and partial receipts have no pending marker',
  (SELECT count(*)::text FROM public.delivery_arrivals WHERE pending_inventory IS NOT NULL), '0');
INSERT INTO da.got VALUES ('retry', da.press(da.id('04'), da.id('41'), 'order', NULL, ARRAY[da.id('88')], 'all'));
SELECT da.same('a whole matching load is pending even if the phone closes before the post',
  (SELECT pending_inventory FROM public.delivery_arrivals WHERE id::text = (SELECT id FROM da.got WHERE label = 'retry')), 'Delivery');
SELECT da.same('the same press returns the saved receipt',
  da.press(da.id('04'), da.id('41'), 'order', NULL, ARRAY[da.id('88')], 'all'), (SELECT id FROM da.got WHERE label = 'retry'));
SELECT da.refused('another crew member cannot recover the posting',
  da.land(da.id('05'), (SELECT id FROM da.got WHERE label = 'retry')), 'The person who took the delivery in lands it.');

SAVEPOINT edited;
UPDATE public.purchase_order_items SET quantity = 33 WHERE purchase_order_id = da.id('ac');
SELECT da.same('a late retry must not stock changed quantities', da.land(da.id('04'), (SELECT id FROM da.got WHERE label = 'retry')), '0 - changed');
SELECT da.same('the changed order needs the office, not another retry', (SELECT count(*)::text FROM public.delivery_arrivals WHERE pending_inventory IS NOT NULL), '0');
UPDATE public.purchase_order_items SET quantity = CASE WHEN part_id = da.id('aa') THEN 6 ELSE 2.4 END WHERE purchase_order_id = da.id('ac');
SELECT da.same('restoring the quantity does not reopen a closed receipt', da.land(da.id('04'), (SELECT id FROM da.got WHERE label = 'retry')), '0 - unconfirmed');
ROLLBACK TO SAVEPOINT edited;

-- Stock the same selected order on a different job. A duplicate means the same order AND the same job.
UPDATE public.bid_procurement_items SET purchase_order_id = da.id('ac') WHERE id = da.id('89');
INSERT INTO da.got VALUES ('other', da.press(da.id('01'), da.id('42'), 'order', NULL, ARRAY[da.id('89')], 'all'));
SELECT da.same('explicit pick wins on the second job', da.land(da.id('01'), (SELECT id FROM da.got WHERE label = 'other')), '2 PO-7 -');
SELECT da.same('office replay still names the visible order', da.land(da.id('01'), (SELECT id FROM da.got WHERE label = 'other')), '2 PO-7 -');
SELECT da.same('a shared movement stays neutral even when the poster sees the order',
  (SELECT count(*)::text FROM public.job_material_movements WHERE job_id = da.id('42') AND source = 'Delivery'), '2');

CREATE FUNCTION da.fail_second() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.part_id = da.id('ab') THEN RAISE EXCEPTION 'second line interrupted'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER fail_second BEFORE INSERT ON public.job_material_movements FOR EACH ROW EXECUTE FUNCTION da.fail_second();
SELECT da.refused('a partial ledger write fails', da.land(da.id('04'), (SELECT id FROM da.got WHERE label = 'retry')), 'second line interrupted');
DROP TRIGGER fail_second ON public.job_material_movements;
SELECT da.same('no partial quantities left behind', COALESCE(da.landed_rows(), '-'), '-');
SELECT da.same('delivered date survives and receipt stays pending',
  (SELECT (i.delivered_on IS NOT NULL AND a.landed_at IS NULL AND a.pending_inventory IS NOT NULL)::text
   FROM public.delivery_arrivals a JOIN public.bid_procurement_items i ON i.id = ANY(a.line_ids)
   WHERE a.id::text = (SELECT id FROM da.got WHERE label = 'retry')), 'true');
SELECT da.same('retry posts both lines', da.land(da.id('04'), (SELECT id FROM da.got WHERE label = 'retry')), '2 - -');
SELECT da.same('lost response returns the same receipt', da.land(da.id('04'), (SELECT id FROM da.got WHERE label = 'retry')), '2 - -');
SELECT da.same('successful posting clears recovery', (SELECT count(*)::text FROM public.delivery_arrivals WHERE pending_inventory IS NOT NULL), '0');
SELECT da.same('both jobs have exactly their own two rows',
  (SELECT string_agg(n::text, ',') FROM (SELECT count(*) n FROM public.job_material_movements WHERE job_id IN (da.id('41'), da.id('42')) GROUP BY job_id) q), '2,2');
ROLLBACK TO SAVEPOINT recovery;

SELECT da.same('an earlier unmatched receipt is not stocked when the office later adds a matching PO',
  da.land(da.id('05'), (SELECT id FROM da.got WHERE label = 'all')), '0 - unconfirmed');
-- Receive a fresh matching load via the same path as the phone.
UPDATE public.bid_procurement_items SET delivered_on = NULL WHERE id IN (da.id('81'), da.id('82'));
INSERT INTO da.got VALUES ('fresh', da.press(da.id('05'), da.id('41'), 'order', NULL, ARRAY[da.id('81'), da.id('82')], 'all'));
SELECT da.same('Otis lands it: two lines from PO-7', da.land(da.id('05'), (SELECT id FROM da.got WHERE label = 'fresh')), '2 - -');
SELECT da.same('the rows: Delivered, in Unsorted, from the order, by Otis, the quantity a whole number',
  da.landed_rows(),
  'Expansion tank x2 - delivered Delivery by Otis Helper Da in unsorted Unsorted; Water heater, 50 gal x6 Bradford Da delivered Delivery by Otis Helper Da in unsorted Unsorted');
SELECT da.same('the rows carry Otis and their parts',
  (SELECT count(*)::text FROM public.job_material_movements WHERE job_id = da.id('41') AND by_user_id = da.id('05') AND part_id IN (da.id('aa'), da.id('ab'))), '2');
SELECT da.same('the arrival keeps what landed',
  (SELECT a.landed_lines::text || ' ' || (a.landed_order IS NULL)::text || ' ' || (a.landed_order_id = da.id('ac'))::text || ' ' || (a.landed_at IS NOT NULL)::text FROM public.delivery_arrivals a WHERE a.id::text = (SELECT id FROM da.got WHERE label = 'fresh')),
  '2 true true true');
SELECT da.same('the same landing sent again answers the same and writes nothing', da.land(da.id('05'), (SELECT id FROM da.got WHERE label = 'fresh')), '2 - -');
SELECT da.same('still two rows, and one Unsorted',
  (SELECT count(*)::text FROM public.job_material_movements WHERE job_id = da.id('41')) || ' ' || (SELECT count(*)::text FROM public.job_containers WHERE job_id = da.id('41') AND kind = 'unsorted'), '2 1');

-- Another load under the same number, and a load with no number.
INSERT INTO public.delivery_arrivals (id, source, line_ids, job_id, answer, by_user, by_name) VALUES
  (da.id('ae'), 'order', ARRAY[da.id('88')], da.id('41'), 'all', da.id('04'), 'Hector Helper Da'),
  (da.id('af'), 'order', ARRAY[da.id('83')], da.id('41'), 'all', da.id('04'), 'Hector Helper Da');
SELECT da.same('PO-7 landed on this job already: its other load lands nothing', da.land(da.id('04'), da.id('ae')::text), '0 - already');
SELECT da.same('a load with no typed number lands nothing', da.land(da.id('04'), da.id('af')::text), '0 - no_number');
SELECT da.same('Some is missing lands nothing', da.land(da.id('04'), (SELECT id FROM da.got WHERE label = 'short')), '0 - no_number');
SELECT da.same('still two rows on the ledger', (SELECT count(*)::text FROM public.job_material_movements WHERE job_id = da.id('41')), '2');
-- The pick (migration *_delivery_order_pick, call 502-U2). A line of the order log can carry the purchase order
-- itself. A picked order wins over a typed number, and a load with two picked orders lands nothing.
INSERT INTO public.purchase_orders (id, name, created_by, service_type_id) VALUES
  (da.id('ba'), 'Job Parts 1139', da.id('01'), da.id('f9')), (da.id('bb'), 'Copy of Job Parts 1139', da.id('01'), da.id('f9'));
INSERT INTO public.purchase_order_items (purchase_order_id, part_id, quantity, price_at_time, sequence_order) VALUES
  (da.id('ba'), da.id('ab'), 3, 0, 1), (da.id('bb'), da.id('aa'), 1, 0, 1);
UPDATE public.bid_procurement_items SET purchase_order_id = da.id('ba') WHERE id = da.id('83');
INSERT INTO da.got VALUES ('pick', da.press(da.id('04'), da.id('41'), 'order', NULL, ARRAY[da.id('83')], 'all'));
SELECT da.same('a line with a pick and no typed number lands its picked order', da.land(da.id('04'), (SELECT id FROM da.got WHERE label = 'pick')), '1 - -');
UPDATE public.bid_procurement_items SET purchase_order_id = da.id('bb') WHERE id = da.id('88');
INSERT INTO da.got VALUES ('picked-over-typed', da.press(da.id('04'), da.id('41'), 'order', NULL, ARRAY[da.id('88')], 'all'));
SELECT da.same('a picked order wins over the typed number, whose own order landed already', da.land(da.id('04'), (SELECT id FROM da.got WHERE label = 'picked-over-typed')), '1 - -');
SELECT da.same('each picked order''s part is on the ledger without its order name, by Hector',
  (SELECT string_agg(m.part_name || ' x' || m.quantity || ' ' || m.source || ' by ' || m.by_name, '; ' ORDER BY m.part_name)
   FROM public.job_material_movements m WHERE m.job_id = da.id('41') AND m.by_user_id = da.id('04')),
  'Expansion tank x3 Delivery by Hector Helper Da; Water heater, 50 gal x1 Delivery by Hector Helper Da');
INSERT INTO public.delivery_arrivals (id, source, line_ids, job_id, answer, by_user, by_name) VALUES
  (da.id('bc'), 'order', ARRAY[da.id('84'), da.id('85')], da.id('41'), 'all', da.id('04'), 'Hector Helper Da');
UPDATE public.bid_procurement_items SET purchase_order_id = da.id('ba') WHERE id = da.id('84');
UPDATE public.bid_procurement_items SET purchase_order_id = da.id('bb') WHERE id = da.id('85');
SELECT da.same('two picked orders on one load: nothing lands', da.land(da.id('04'), da.id('bc')::text), '0 - many');
UPDATE public.bid_procurement_items SET purchase_order_id = NULL WHERE id = da.id('85');
SELECT da.same('one pick among a load''s lines is the load''s order, and an order lands once a job', da.land(da.id('04'), da.id('bc')::text), '0 - already');
SELECT da.same('four rows on the ledger', (SELECT count(*)::text FROM public.job_material_movements WHERE job_id = da.id('41')), '4');
DELETE FROM public.purchase_orders WHERE id = da.id('bb');
SELECT da.same('a deleted order empties the pick on its line',
  (SELECT (purchase_order_id IS NULL)::text FROM public.bid_procurement_items WHERE id = da.id('88')), 'true');
ROLLBACK TO SAVEPOINT landing;
RELEASE SAVEPOINT landing;

-- 6 · A wait on the clinic's schedule. Some is missing leaves it held. All of it is here marks it in.
INSERT INTO da.got VALUES ('wshort', da.press(da.id('01'), da.id('43'), 'wait', da.id('71'), ARRAY[da.id('81')], 'short', 'the no-hub couplings'));
SELECT da.same('the row: a wait, its project, no lines whatever was sent, short',
  (SELECT a.source || ' ' || (a.wait_id = da.id('71'))::text || ' ' || (a.project_id = da.id('61'))::text || ' ' || a.line_ids::text || ' ' || a.answer || ' ' || a.missing || ' ' || (a.job_id = da.id('43'))::text
   FROM public.delivery_arrivals a WHERE a.id::text = (SELECT id FROM da.got WHERE label = 'wshort')),
  'wait true true {} short the no-hub couplings true');
SELECT da.same('the wait is still held', (SELECT (done_on IS NULL)::text FROM public.gc_schedule_waits WHERE id = da.id('71')), 'true');
SELECT da.same('and on the list with what is missing',
  da.loads(da.id('02'), da.id('43')),
  'wait Roof drains / - / 0 / -1 / -; wait Cast iron, level 2 / Harbor Supply / 0 / 0 / short the no-hub couplings by Dana Office Da');
INSERT INTO da.got VALUES ('wall', da.press(da.id('02'), da.id('43'), 'wait', da.id('71'), NULL, 'all'));
SELECT da.same('All of it is here marks the wait in on the company''s day', (SELECT (done_on = public.app_today())::text FROM public.gc_schedule_waits WHERE id = da.id('71')), 'true');
SELECT da.same('and no other wait', (SELECT count(*)::text FROM public.gc_schedule_waits WHERE project_id = da.id('61') AND done_on IS NOT NULL), '2');
SELECT da.same('the wait is off the list', da.loads(da.id('01'), da.id('43')), 'wait Roof drains / - / 0 / -1 / -');
SELECT da.same('Marcus''s press sent again answers the same row',
  da.press(da.id('02'), da.id('43'), 'wait', da.id('71'), NULL, 'all'), (SELECT id FROM da.got WHERE label = 'wall'));
SELECT da.refused('Dana''s press on it now is told it is in', da.press(da.id('01'), da.id('43'), 'wait', da.id('71'), NULL, 'all'), 'That delivery is already in.');
-- The office puts the wait back to not in: it is asked about again, and the old All of it is here is not a short.
UPDATE public.gc_schedule_waits SET done_on = NULL WHERE id = da.id('71');
SELECT da.same('a wait the office put back is on the list again',
  da.loads(da.id('01'), da.id('43')), 'wait Roof drains / - / 0 / -1 / -; wait Cast iron, level 2 / Harbor Supply / 0 / 0 / -');
UPDATE public.gc_schedule_waits SET done_on = public.app_today() WHERE id = da.id('71');

-- 7 · Who reads the table, and that nobody but a dev writes it directly.
SELECT da.same('Hector reads Cedar Bluff''s six rows and not the clinic''s', da.ask(da.id('04'), 'SELECT count(*)::text || '' '' || count(DISTINCT job_id)::text FROM public.delivery_arrivals'), '6 1');
SELECT da.same('Dana in the office reads all eight', da.ask(da.id('01'), 'SELECT count(*)::text FROM public.delivery_arrivals'), '8');
SELECT da.same('Priya the estimator reads all eight, for the list', da.ask(da.id('03'), 'SELECT count(*)::text FROM public.delivery_arrivals'), '8');
SELECT da.same('Pat reads the rows of the job she is the account manager of', da.ask(da.id('08'), 'SELECT count(*)::text FROM public.delivery_arrivals'), '6');
SELECT da.same('Quinn, the other primary, reads none', da.ask(da.id('09'), 'SELECT count(*)::text FROM public.delivery_arrivals'), '0');
SELECT da.same('Nell reads none', da.ask(da.id('07'), 'SELECT count(*)::text FROM public.delivery_arrivals'), '0');
SELECT da.same('Rosa the twin reads none, estimator or not', da.ask(da.id('0a'), 'SELECT count(*)::text FROM public.delivery_arrivals'), '0');
SELECT da.same('Tia in training reads her job''s rows', da.ask(da.id('06'), 'SELECT count(*)::text FROM public.delivery_arrivals'), '6');
SELECT da.refused('Hector writes no row himself',
  da.does(da.id('04'), format('INSERT INTO public.delivery_arrivals (source, line_ids, job_id, answer, by_user) VALUES (''order'', ARRAY[%L]::uuid[], %L, ''all'', auth.uid())', da.id('83'), da.id('41'))),
  'row-level security');
SELECT da.refused('nor does the office',
  da.does(da.id('01'), format('INSERT INTO public.delivery_arrivals (source, line_ids, job_id, answer, by_user) VALUES (''order'', ARRAY[%L]::uuid[], %L, ''all'', auth.uid())', da.id('83'), da.id('41'))),
  'row-level security');
SELECT da.same('Hector changes no row he reads', da.does(da.id('04'), 'UPDATE public.delivery_arrivals SET answer = ''all'', missing = NULL'), '0');
SELECT da.same('and deletes none', da.does(da.id('04'), 'DELETE FROM public.delivery_arrivals'), '0');
SELECT da.same('the office changes none', da.does(da.id('01'), 'UPDATE public.delivery_arrivals SET missing = ''nothing'' WHERE answer = ''short'''), '0');
SELECT da.same('Devon the dev writes a row',
  da.does(da.id('0c'), format('INSERT INTO public.delivery_arrivals (id, source, wait_id, project_id, job_id, answer, by_user, by_name) VALUES (%L, ''wait'', %L, %L, %L, ''short'', auth.uid(), ''Devon Dev Da'')', da.id('d9'), da.id('72'), da.id('61'), da.id('43'))),
  '1');
SELECT da.same('changes it', da.does(da.id('0c'), format('UPDATE public.delivery_arrivals SET missing = ''a drain body'' WHERE id = %L', da.id('d9'))), '1');
SELECT da.same('and deletes it', da.does(da.id('0c'), format('DELETE FROM public.delivery_arrivals WHERE id = %L', da.id('d9'))), '1');
SELECT da.same('eight rows still', (SELECT count(*)::text FROM public.delivery_arrivals), '8');

-- 8 · The ticket's photo: the person who pressed, the day they pressed, a ticket of their own that is not removed.
SELECT da.same('Hector ties his ticket to his arrival',
  da.ask(da.id('04'), format('SELECT public.delivery_arrival_set_ticket(%L, %L)::text', (SELECT id FROM da.got WHERE label = 'short'), da.id('91'))), (SELECT id FROM da.got WHERE label = 'short'));
SELECT da.same('the arrival names the ticket', (SELECT (ticket_id = da.id('91'))::text FROM public.delivery_arrivals WHERE id::text = (SELECT id FROM da.got WHERE label = 'short')), 'true');
SELECT da.refused('Otis adds no ticket to Hector''s arrival',
  da.ask(da.id('05'), format('SELECT public.delivery_arrival_set_ticket(%L, %L)::text', (SELECT id FROM da.got WHERE label = 'short'), da.id('92'))), 'That delivery is not one you took in.');
SELECT da.refused('an arrival that is not there reads the same',
  da.ask(da.id('05'), format('SELECT public.delivery_arrival_set_ticket(%L, %L)::text', da.id('ee'), da.id('92'))), 'That delivery is not one you took in.');
SELECT da.refused('Hector ties no ticket of Otis''s',
  da.ask(da.id('04'), format('SELECT public.delivery_arrival_set_ticket(%L, %L)::text', (SELECT id FROM da.got WHERE label = 'short2'), da.id('92'))), 'That ticket is not one you took.');
SELECT da.refused('nor one he removed',
  da.ask(da.id('04'), format('SELECT public.delivery_arrival_set_ticket(%L, %L)::text', (SELECT id FROM da.got WHERE label = 'short2'), da.id('93'))), 'That ticket is not one you took.');
SELECT da.refused('nor one that is not there',
  da.ask(da.id('04'), format('SELECT public.delivery_arrival_set_ticket(%L, %L)::text', (SELECT id FROM da.got WHERE label = 'short2'), da.id('ee'))), 'That ticket is not one you took.');
SELECT da.refused('no ticket named',
  da.ask(da.id('04'), format('SELECT public.delivery_arrival_set_ticket(%L, NULL)::text', (SELECT id FROM da.got WHERE label = 'short2'))), 'Name the delivery and its ticket.');
SELECT da.refused('Tia in training adds none',
  da.ask(da.id('06'), format('SELECT public.delivery_arrival_set_ticket(%L, %L)::text', (SELECT id FROM da.got WHERE label = 'short'), da.id('91'))), 'A training account cannot add a delivery''s ticket.');
SELECT da.refused('Rosa the twin adds none',
  da.ask(da.id('0a'), format('SELECT public.delivery_arrival_set_ticket(%L, %L)::text', (SELECT id FROM da.got WHERE label = 'short'), da.id('91'))), 'A digital twin cannot add a delivery''s ticket.');
SELECT da.refused('nobody signed in to nothing adds one',
  da.ask(NULL, format('SELECT public.delivery_arrival_set_ticket(%L, %L)::text', (SELECT id FROM da.got WHERE label = 'short'), da.id('91'))), 'Sign in to add a delivery''s ticket.');
-- Yesterday's arrival: the day is the row's own, in the company's calendar.
UPDATE public.delivery_arrivals SET arrived_on = public.app_today() - 1 WHERE id::text = (SELECT id FROM da.got WHERE label = 'short2');
SELECT da.refused('a ticket is not added the day after',
  da.ask(da.id('04'), format('SELECT public.delivery_arrival_set_ticket(%L, %L)::text', (SELECT id FROM da.got WHERE label = 'short2'), da.id('91'))), 'A ticket is added the day the delivery came.');
SELECT da.same('one arrival names a ticket', (SELECT count(*)::text FROM public.delivery_arrivals WHERE ticket_id IS NOT NULL), '1');

-- 9 · The table's own checks, for a row written past the functions.
CREATE FUNCTION da.bad(p_cols text, p_vals text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE format('INSERT INTO public.delivery_arrivals (%s) VALUES (%s)', p_cols, p_vals);
  RETURN 'allowed';
EXCEPTION WHEN OTHERS THEN
  RETURN 'ERROR: ' || SQLERRM;
END $$;
SELECT da.refused('a load kept nowhere', da.bad('source, job_id, answer', format('''truck'', %L, ''all''', da.id('41'))), 'delivery_arrivals_source_known');
SELECT da.refused('an answer that is neither word', da.bad('source, line_ids, job_id, answer', format('''order'', ARRAY[%L]::uuid[], %L, ''most''', da.id('83'), da.id('41'))), 'delivery_arrivals_answer_known');
SELECT da.refused('a wait with no row', da.bad('source, project_id, job_id, answer', format('''wait'', %L, %L, ''all''', da.id('61'), da.id('43'))), 'delivery_arrivals_source_shape');
SELECT da.refused('a wait with no project', da.bad('source, wait_id, job_id, answer', format('''wait'', %L, %L, ''all''', da.id('72'), da.id('43'))), 'delivery_arrivals_source_shape');
SELECT da.refused('a wait with lines', da.bad('source, wait_id, project_id, line_ids, job_id, answer', format('''wait'', %L, %L, ARRAY[%L]::uuid[], %L, ''all''', da.id('72'), da.id('61'), da.id('83'), da.id('43'))), 'delivery_arrivals_source_shape');
SELECT da.refused('an order with no lines', da.bad('source, job_id, answer', format('''order'', %L, ''all''', da.id('41'))), 'delivery_arrivals_source_shape');
SELECT da.refused('an order with an empty line', da.bad('source, line_ids, job_id, answer', format('''order'', ARRAY[%L, NULL]::uuid[], %L, ''all''', da.id('83'), da.id('41'))), 'delivery_arrivals_source_shape');
SELECT da.refused('an order with a wait', da.bad('source, wait_id, line_ids, job_id, answer', format('''order'', %L, ARRAY[%L]::uuid[], %L, ''all''', da.id('72'), da.id('83'), da.id('41'))), 'delivery_arrivals_source_shape');
SELECT da.refused('words for what is missing when all of it came', da.bad('source, line_ids, job_id, answer, missing', format('''order'', ARRAY[%L]::uuid[], %L, ''all'', ''a box''', da.id('83'), da.id('41'))), 'delivery_arrivals_missing_said');
SELECT da.refused('blank words', da.bad('source, line_ids, job_id, answer, missing', format('''order'', ARRAY[%L]::uuid[], %L, ''short'', ''   ''', da.id('83'), da.id('41'))), 'delivery_arrivals_missing_said');
SELECT da.refused('a latitude with no longitude', da.bad('source, line_ids, job_id, answer, lat', format('''order'', ARRAY[%L]::uuid[], %L, ''all'', 32.7', da.id('83'), da.id('41'))), 'delivery_arrivals_place_whole');
SELECT da.refused('a longitude with no latitude', da.bad('source, line_ids, job_id, answer, lng', format('''order'', ARRAY[%L]::uuid[], %L, ''all'', -97.3', da.id('83'), da.id('41'))), 'delivery_arrivals_place_whole');
SELECT da.refused('a reach with no place', da.bad('source, line_ids, job_id, answer, accuracy_m', format('''order'', ARRAY[%L]::uuid[], %L, ''all'', 8', da.id('83'), da.id('41'))), 'delivery_arrivals_place_whole');
SELECT da.refused('a latitude off the globe', da.bad('source, line_ids, job_id, answer, lat, lng', format('''order'', ARRAY[%L]::uuid[], %L, ''all'', 91, -97.3', da.id('83'), da.id('41'))), 'delivery_arrivals_place_whole');
SELECT da.refused('a latitude that is not a number', da.bad('source, line_ids, job_id, answer, lat, lng', format('''order'', ARRAY[%L]::uuid[], %L, ''all'', ''NaN'', -97.3', da.id('83'), da.id('41'))), 'delivery_arrivals_place_whole');
SELECT da.refused('a reach below zero', da.bad('source, line_ids, job_id, answer, lat, lng, accuracy_m', format('''order'', ARRAY[%L]::uuid[], %L, ''all'', 32.7, -97.3, -1', da.id('83'), da.id('41'))), 'delivery_arrivals_place_whole');
SELECT da.refused('a job that is not there', da.bad('source, line_ids, job_id, answer', format('''order'', ARRAY[%L]::uuid[], %L, ''all''', da.id('83'), da.id('ee'))), 'delivery_arrivals_job_id_fkey');
SELECT da.same('eight rows still, after the checks', (SELECT count(*)::text FROM public.delivery_arrivals), '8');

-- 10 · A project that closed: no truck is coming, so its waits leave the list.
UPDATE public.gc_projects SET stage = 'closed', closed_on = public.app_today() WHERE project_id = da.id('61');
SELECT da.same('a closed project''s waits are off its job''s list', da.loads(da.id('01'), da.id('43')), '(none)');

-- 11 · A deleted wait takes its arrivals with it.
DELETE FROM public.gc_schedule_waits WHERE id = da.id('71');
SELECT da.same('the clinic''s two arrivals went with their wait', (SELECT count(*)::text FROM public.delivery_arrivals), '6');

-- 12 · An archived person: no list, no press, no row.
UPDATE public.users SET archived_at = now() WHERE id = da.id('04');
SELECT da.same('archived, Hector may take no delivery', da.ask(da.id('04'), format('SELECT public.delivery_can_touch_job(%L)::text', da.id('41'))), 'false');
SELECT da.same('the site ledger says the same of him', da.ask(da.id('04'), format('SELECT public.on_site_can_touch_job(%L)::text', da.id('41'))), 'false');
SELECT da.same('he reads no load', da.loads(da.id('04'), da.id('41')), '(none)');
SELECT da.refused('his press is refused', da.press(da.id('04'), da.id('41'), 'order', NULL, ARRAY[da.id('83')], 'all'), 'An archived account cannot say a delivery is here.');
SELECT da.refused('and his ticket',
  da.ask(da.id('04'), format('SELECT public.delivery_arrival_set_ticket(%L, %L)::text', (SELECT id FROM da.got WHERE label = 'short'), da.id('91'))), 'An archived account cannot add a delivery''s ticket.');
SELECT da.same('he reads no row of the table', da.ask(da.id('04'), 'SELECT count(*)::text FROM public.delivery_arrivals'), '0');
SELECT da.same('his rows are kept, under his name', (SELECT count(*)::text FROM public.delivery_arrivals WHERE by_user = da.id('04') AND by_name = 'Hector Helper Da'), '3');

DO $$ BEGIN RAISE NOTICE 'delivery_arrivals PASSED'; END $$;
ROLLBACK;
