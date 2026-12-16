-- A company's receipt for a change (v2.9628, punch list #494 PR 5): gc_record_change_tells keeps one row for each
-- change Tell the trades sent a company, once, and refuses a change order that is not signed and sent to that company,
-- an RFI not answered, and a change on another job; gc_trade_saw_change is the company's We saw it from its portal,
-- the service role's only, the first press standing, never another company's row. A training account, a digital twin
-- and a role outside the schedule's team are refused, and nobody signed in edits or removes a receipt. Presses run
-- through RLS, the fixture made as postgres; everything runs inside one transaction that rolls back. Raises on the
-- first failed assertion; ends with "gc_building PASSED". See scripts/pgtest-gc-building.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

-- Who: a dev, a dev in training mode, a dev who is a digital twin, an estimator (the GC office, so on the schedule's
-- team, and outside Building's dev door) and a helper (outside both).
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000094d1', 'dev@receipts.test'),
  ('00000000-0000-0000-0000-0000000094d2', 'trainee@receipts.test'),
  ('00000000-0000-0000-0000-0000000094d3', 'twin@receipts.test'),
  ('00000000-0000-0000-0000-0000000094d4', 'estimator@receipts.test'),
  ('00000000-0000-0000-0000-0000000094d5', 'helper@receipts.test');
INSERT INTO public.users (id, email, name, role) VALUES
  ('00000000-0000-0000-0000-0000000094d1', 'dev@receipts.test', 'Receipts Dev', 'dev'),
  ('00000000-0000-0000-0000-0000000094d2', 'trainee@receipts.test', 'Receipts Trainee', 'dev'),
  ('00000000-0000-0000-0000-0000000094d3', 'twin@receipts.test', 'Receipts Twin', 'dev'),
  ('00000000-0000-0000-0000-0000000094d4', 'estimator@receipts.test', 'Receipts Estimator', 'estimator'),
  ('00000000-0000-0000-0000-0000000094d5', 'helper@receipts.test', 'Receipts Helper', 'helpers')
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name;
UPDATE public.users SET read_only = true WHERE id = '00000000-0000-0000-0000-0000000094d2';
UPDATE public.users SET is_digital_twin = true WHERE id = '00000000-0000-0000-0000-0000000094d3';

-- Two GC jobs. A is being built: Concrete is Ridgeway's with a signed statement of work, Steel is Halverson's. B is
-- another job, with a change order and an RFI of its own.
INSERT INTO public.customers (id, name, master_user_id) VALUES ('00000000-0000-0000-0000-0000000094c1', 'Receipts Test Owner', '00000000-0000-0000-0000-0000000094d1');
INSERT INTO public.projects (id, name, customer_id) VALUES
  ('00000000-0000-0000-0000-0000000094a1', 'Receipts test A', '00000000-0000-0000-0000-0000000094c1'),
  ('00000000-0000-0000-0000-0000000094a2', 'Receipts test B', '00000000-0000-0000-0000-0000000094c1');
INSERT INTO public.gc_projects (project_id, stage, started_on) VALUES
  ('00000000-0000-0000-0000-0000000094a1', 'building', public.app_today() - 20),
  ('00000000-0000-0000-0000-0000000094a2', 'building', public.app_today() - 20);
INSERT INTO public.gc_companies (id, name, trades) VALUES
  ('00000000-0000-0000-0000-0000000094e1', 'Ridgeway Concrete', ARRAY['Concrete']),
  ('00000000-0000-0000-0000-0000000094e2', 'Halverson Steel', ARRAY['Steel']);
INSERT INTO public.gc_trade_packages (id, project_id, trade, position, ours) VALUES
  ('00000000-0000-0000-0000-0000000094b1', '00000000-0000-0000-0000-0000000094a1', 'Concrete', 0, false),
  ('00000000-0000-0000-0000-0000000094b2', '00000000-0000-0000-0000-0000000094a1', 'Steel', 1, false),
  ('00000000-0000-0000-0000-0000000094b3', '00000000-0000-0000-0000-0000000094a2', 'Concrete', 0, false);
INSERT INTO public.gc_invites (id, package_id, company_id) VALUES
  ('00000000-0000-0000-0000-0000000094f1', '00000000-0000-0000-0000-0000000094b1', '00000000-0000-0000-0000-0000000094e1'),
  ('00000000-0000-0000-0000-0000000094f2', '00000000-0000-0000-0000-0000000094b2', '00000000-0000-0000-0000-0000000094e2'),
  ('00000000-0000-0000-0000-0000000094f3', '00000000-0000-0000-0000-0000000094b3', '00000000-0000-0000-0000-0000000094e1');
UPDATE public.gc_trade_packages SET awarded_invite_id = '00000000-0000-0000-0000-0000000094f1', awarded_on = public.app_today() - 30 WHERE id = '00000000-0000-0000-0000-0000000094b1';
UPDATE public.gc_trade_packages SET awarded_invite_id = '00000000-0000-0000-0000-0000000094f2', awarded_on = public.app_today() - 30 WHERE id = '00000000-0000-0000-0000-0000000094b2';
UPDATE public.gc_trade_packages SET awarded_invite_id = '00000000-0000-0000-0000-0000000094f3', awarded_on = public.app_today() - 30 WHERE id = '00000000-0000-0000-0000-0000000094b3';
INSERT INTO public.gc_sows (id, package_id, invite_id, company_id, status, price, retainage_pct, sent_on, signed_on) VALUES
  ('00000000-0000-0000-0000-000000009411', '00000000-0000-0000-0000-0000000094b1', '00000000-0000-0000-0000-0000000094f1', '00000000-0000-0000-0000-0000000094e1', 'signed', 30000, 10, public.app_today() - 32, public.app_today() - 30),
  ('00000000-0000-0000-0000-000000009412', '00000000-0000-0000-0000-0000000094b3', '00000000-0000-0000-0000-0000000094f3', '00000000-0000-0000-0000-0000000094e1', 'signed', 9000, 10, public.app_today() - 32, public.app_today() - 30);
-- Change orders: 1 on A is signed and sent to Ridgeway, 2 on A is signed and sent to nobody, 3 on A is only sent to
-- the customer, and 1 on B is signed and sent to Ridgeway.
INSERT INTO public.gc_change_orders (id, project_id, number, description, reason, package_id, cost, price, status, sent_on, answered_on, answered_how) VALUES
  ('00000000-0000-0000-0000-000000009431', '00000000-0000-0000-0000-0000000094a1', 1, 'Leave out the curb', 'owner', '00000000-0000-0000-0000-0000000094b1', -2000, -2200, 'signed', public.app_today() - 6, public.app_today() - 4, 'office'),
  ('00000000-0000-0000-0000-000000009432', '00000000-0000-0000-0000-0000000094a1', 2, 'Add a lintel', 'field', '00000000-0000-0000-0000-0000000094b2', 700, 770, 'signed', public.app_today() - 6, public.app_today() - 4, 'office'),
  ('00000000-0000-0000-0000-000000009433', '00000000-0000-0000-0000-0000000094a1', 3, 'Thicker slab at grid C', 'plans', '00000000-0000-0000-0000-0000000094b1', 500, 550, 'sent', public.app_today() - 2, NULL, NULL),
  ('00000000-0000-0000-0000-000000009434', '00000000-0000-0000-0000-0000000094a2', 1, 'A second pour', 'owner', '00000000-0000-0000-0000-0000000094b3', 900, 990, 'signed', public.app_today() - 6, public.app_today() - 4, 'office');
INSERT INTO public.gc_change_order_trade_sends (change_order_id, sow_id, sent_on) VALUES
  ('00000000-0000-0000-0000-000000009431', '00000000-0000-0000-0000-000000009411', public.app_today() - 3),
  ('00000000-0000-0000-0000-000000009434', '00000000-0000-0000-0000-000000009412', public.app_today() - 3);
-- RFIs: 1 on A is answered, 2 on A is still open, 1 on B is answered.
INSERT INTO public.gc_rfis (id, project_id, number, question, package_id, asked_by_company_id, recorded_by, asked_on, answered_on, answer_text, answered_by, impact) VALUES
  ('00000000-0000-0000-0000-000000009451', '00000000-0000-0000-0000-0000000094a1', 1, 'Footing depth at grid C?', '00000000-0000-0000-0000-0000000094b1', '00000000-0000-0000-0000-0000000094e1', NULL, public.app_today() - 5, public.app_today() - 1, 'Use the detail on S-102.', 'us', 'none'),
  ('00000000-0000-0000-0000-000000009452', '00000000-0000-0000-0000-0000000094a1', 2, 'Anchor size?', '00000000-0000-0000-0000-0000000094b2', NULL, NULL, public.app_today() - 2, NULL, NULL, NULL, NULL),
  ('00000000-0000-0000-0000-000000009453', '00000000-0000-0000-0000-0000000094a2', 1, 'Joint spacing?', '00000000-0000-0000-0000-0000000094b3', NULL, NULL, public.app_today() - 5, public.app_today() - 1, 'Ten feet.', 'us', 'none');

CREATE SCHEMA gcr;
CREATE FUNCTION gcr.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
-- A statement refused with words that hold `want`. Its own writes go with the refusal (a subtransaction).
CREATE FUNCTION gcr.refused(label text, stmt text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
  EXCEPTION WHEN OTHERS THEN
    IF position(want IN SQLERRM) = 0 THEN RAISE EXCEPTION '% was refused for another reason: %', label, SQLERRM; END IF;
    RAISE NOTICE 'ok: %', label;
    RETURN;
  END;
  RAISE EXCEPTION '% was allowed', label;
END $$;
-- A trade's refusal: its key, and the reason in plain words the key carries.
CREATE FUNCTION gcr.trade_refused(label text, stmt text, want_key text, want_detail text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_detail text;
BEGIN
  BEGIN
    EXECUTE stmt;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_detail = PG_EXCEPTION_DETAIL;
    IF SQLERRM IS DISTINCT FROM want_key OR v_detail IS DISTINCT FROM want_detail THEN
      RAISE EXCEPTION '% was refused as % (%), not % (%)', label, SQLERRM, v_detail, want_key, want_detail;
    END IF;
    RAISE NOTICE 'ok: %', label;
    RETURN;
  END;
  RAISE EXCEPTION '% was allowed', label;
END $$;
-- Sign in as someone (the claims auth.uid() reads).
CREATE FUNCTION gcr.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true);
END $$;
-- One tell as the window sends it.
CREATE FUNCTION gcr.tell(kind text, change_id text) RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_array(jsonb_build_object('kind', kind, 'changeId', change_id)) $$;
-- Job A's receipts as the office reads them: the company, the kind, the change, told today, who told, seen or not.
CREATE FUNCTION gcr.receipts() RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(string_agg(
    (SELECT c.name FROM public.gc_companies c WHERE c.id = r.company_id)
      || ' ' || r.change_kind
      || ' ' || right(r.change_id::text, 4)
      || ' today ' || (r.told_on = public.app_today())
      || ' by ' || coalesce((SELECT u.name FROM public.users u WHERE u.id = r.told_by), '-')
      || CASE WHEN r.seen_at IS NULL THEN ' unseen' ELSE ' seen' END,
    E'\n' ORDER BY r.change_kind, r.change_id, r.company_id), '(none)')
  FROM public.gc_company_change_receipts r WHERE r.project_id = '00000000-0000-0000-0000-0000000094a1' $$;
-- A receipt's id on job A by its kind and company, read past RLS.
CREATE FUNCTION gcr.receipt(kind text, company uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM public.gc_company_change_receipts WHERE project_id = '00000000-0000-0000-0000-0000000094a1' AND change_kind = kind AND company_id = company $$;
-- When a receipt was seen, read past RLS.
CREATE FUNCTION gcr.seen_at(p_receipt uuid) RETURNS timestamptz LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT seen_at FROM public.gc_company_change_receipts WHERE id = p_receipt $$;
GRANT USAGE ON SCHEMA gcr TO authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA gcr TO authenticated, service_role;

-- The table as it is built: its fences, its grants, and who may call each verb.
SELECT gcr.same('row security is on', (SELECT relrowsecurity::text FROM pg_class WHERE oid = 'public.gc_company_change_receipts'::regclass), 'true');
SELECT gcr.same('the table''s policies',
  (SELECT string_agg(policyname, ',' ORDER BY policyname) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'gc_company_change_receipts' AND policyname LIKE 'gc_company_change_receipts%'),
  'gc_company_change_receipts_team');
SELECT gcr.same('the read-only, twin and archived fences are on it',
  (SELECT (count(*) >= 3)::text FROM pg_policies WHERE schemaname = 'public' AND tablename = 'gc_company_change_receipts' AND permissive = 'RESTRICTIVE'),
  'true');
SELECT gcr.same('signed out holds nothing on it',
  (SELECT coalesce(string_agg(privilege_type, ',' ORDER BY privilege_type), '(none)') FROM information_schema.role_table_grants WHERE table_schema = 'public' AND table_name = 'gc_company_change_receipts' AND grantee = 'anon'),
  '(none)');
SELECT gcr.same('signed in may read and add, never edit or remove',
  has_table_privilege('authenticated', 'public.gc_company_change_receipts', 'SELECT') || '/' || has_table_privilege('authenticated', 'public.gc_company_change_receipts', 'INSERT')
    || '/' || has_table_privilege('authenticated', 'public.gc_company_change_receipts', 'UPDATE') || '/' || has_table_privilege('authenticated', 'public.gc_company_change_receipts', 'DELETE'),
  'true/true/false/false');
SELECT gcr.same('who may call each verb (anon/signed in/service)',
  (SELECT string_agg(f || ':' || has_function_privilege('anon', f, 'EXECUTE') || '/' || has_function_privilege('authenticated', f, 'EXECUTE') || '/' || has_function_privilege('service_role', f, 'EXECUTE'), ',')
     FROM unnest(ARRAY['public.gc_record_change_tells(uuid,uuid,uuid,jsonb)', 'public.gc_trade_saw_change(uuid,uuid)']) f),
  'public.gc_record_change_tells(uuid,uuid,uuid,jsonb):false/true/true,public.gc_trade_saw_change(uuid,uuid):false/false/true');

-- The dev tells Ridgeway of the signed change order and the answered question.
SELECT gcr.as_user('00000000-0000-0000-0000-0000000094d1');
SET LOCAL ROLE authenticated;
SELECT gcr.same('one change order told adds one row',
  public.gc_record_change_tells('00000000-0000-0000-0000-0000000094a1', '00000000-0000-0000-0000-0000000094e1', NULL, gcr.tell('change_order_signed', '00000000-0000-0000-0000-000000009431'))::text, '1');
SELECT gcr.same('the same tell again adds nothing',
  public.gc_record_change_tells('00000000-0000-0000-0000-0000000094a1', '00000000-0000-0000-0000-0000000094e1', NULL, gcr.tell('change_order_signed', '00000000-0000-0000-0000-000000009431'))::text, '0');
SELECT gcr.same('an answered question told to two companies adds a row each',
  (public.gc_record_change_tells('00000000-0000-0000-0000-0000000094a1', '00000000-0000-0000-0000-0000000094e1', NULL, gcr.tell('rfi_answered', '00000000-0000-0000-0000-000000009451'))
    + public.gc_record_change_tells('00000000-0000-0000-0000-0000000094a1', '00000000-0000-0000-0000-0000000094e2', NULL, gcr.tell('rfi_answered', '00000000-0000-0000-0000-000000009451')))::text, '2');
SELECT gcr.refused('nothing told is refused', $s$SELECT public.gc_record_change_tells('00000000-0000-0000-0000-0000000094a1', '00000000-0000-0000-0000-0000000094e1', NULL, '[]'::jsonb)$s$, 'Nothing was told');
SELECT gcr.refused('a change order sent to another company is refused',
  $s$SELECT public.gc_record_change_tells('00000000-0000-0000-0000-0000000094a1', '00000000-0000-0000-0000-0000000094e2', NULL, gcr.tell('change_order_signed', '00000000-0000-0000-0000-000000009431'))$s$, 'not signed and sent to that company');
SELECT gcr.refused('a signed change order sent to no trade is refused',
  $s$SELECT public.gc_record_change_tells('00000000-0000-0000-0000-0000000094a1', '00000000-0000-0000-0000-0000000094e2', NULL, gcr.tell('change_order_signed', '00000000-0000-0000-0000-000000009432'))$s$, 'not signed and sent to that company');
SELECT gcr.refused('a change order the customer has not signed is refused',
  $s$SELECT public.gc_record_change_tells('00000000-0000-0000-0000-0000000094a1', '00000000-0000-0000-0000-0000000094e1', NULL, gcr.tell('change_order_signed', '00000000-0000-0000-0000-000000009433'))$s$, 'not signed and sent to that company');
SELECT gcr.refused('another job''s change order is refused',
  $s$SELECT public.gc_record_change_tells('00000000-0000-0000-0000-0000000094a1', '00000000-0000-0000-0000-0000000094e1', NULL, gcr.tell('change_order_signed', '00000000-0000-0000-0000-000000009434'))$s$, 'not signed and sent to that company');
SELECT gcr.refused('a question not answered is refused',
  $s$SELECT public.gc_record_change_tells('00000000-0000-0000-0000-0000000094a1', '00000000-0000-0000-0000-0000000094e2', NULL, gcr.tell('rfi_answered', '00000000-0000-0000-0000-000000009452'))$s$, 'not answered on this job');
SELECT gcr.refused('another job''s question is refused',
  $s$SELECT public.gc_record_change_tells('00000000-0000-0000-0000-0000000094a1', '00000000-0000-0000-0000-0000000094e1', NULL, gcr.tell('rfi_answered', '00000000-0000-0000-0000-000000009453'))$s$, 'not answered on this job');
SELECT gcr.refused('a kind the record does not keep is refused',
  $s$SELECT public.gc_record_change_tells('00000000-0000-0000-0000-0000000094a1', '00000000-0000-0000-0000-0000000094e1', NULL, gcr.tell('day_moved', '00000000-0000-0000-0000-000000009451'))$s$, 'of no kind this record keeps');
SELECT gcr.refused('a refused tell takes its good rows with it',
  $s$SELECT public.gc_record_change_tells('00000000-0000-0000-0000-0000000094a2', '00000000-0000-0000-0000-0000000094e1', NULL,
       gcr.tell('change_order_signed', '00000000-0000-0000-0000-000000009434') || gcr.tell('rfi_answered', '00000000-0000-0000-0000-000000009452'))$s$, 'not answered on this job');
SELECT gcr.same('the dev reads job A''s three receipts', (SELECT count(*)::text FROM public.gc_company_change_receipts WHERE project_id = '00000000-0000-0000-0000-0000000094a1'), '3');
SELECT gcr.same('and none of job B''s, since the refused tell kept nothing', (SELECT count(*)::text FROM public.gc_company_change_receipts WHERE project_id = '00000000-0000-0000-0000-0000000094a2'), '0');
SELECT gcr.refused('the dev cannot edit a receipt', $s$UPDATE public.gc_company_change_receipts SET seen_at = now()$s$, 'permission denied');
SELECT gcr.refused('the dev cannot remove a receipt', $s$DELETE FROM public.gc_company_change_receipts$s$, 'permission denied');
SELECT gcr.refused('a signed-in caller cannot be the trade',
  $s$SELECT public.gc_trade_saw_change('00000000-0000-0000-0000-0000000094e1', gcr.receipt('rfi_answered', '00000000-0000-0000-0000-0000000094e1'))$s$, 'permission denied');
RESET ROLE;
SELECT gcr.same('job A''s receipts',
  gcr.receipts(),
  E'Ridgeway Concrete change_order_signed 9431 today true by Receipts Dev unseen\n'
  || E'Ridgeway Concrete rfi_answered 9451 today true by Receipts Dev unseen\n'
  || 'Halverson Steel rfi_answered 9451 today true by Receipts Dev unseen');

-- A training account and a digital twin read and cannot record.
SELECT gcr.as_user('00000000-0000-0000-0000-0000000094d2');
SET LOCAL ROLE authenticated;
SELECT gcr.refused('a training account records nothing',
  $s$SELECT public.gc_record_change_tells('00000000-0000-0000-0000-0000000094a2', '00000000-0000-0000-0000-0000000094e1', NULL, gcr.tell('change_order_signed', '00000000-0000-0000-0000-000000009434'))$s$, 'Read-only (training) mode');
RESET ROLE;
SELECT gcr.as_user('00000000-0000-0000-0000-0000000094d3');
SET LOCAL ROLE authenticated;
SELECT gcr.refused('a digital twin records nothing',
  $s$SELECT public.gc_record_change_tells('00000000-0000-0000-0000-0000000094a2', '00000000-0000-0000-0000-0000000094e1', NULL, gcr.tell('change_order_signed', '00000000-0000-0000-0000-000000009434'))$s$, 'row-level security');
RESET ROLE;

-- An estimator is on the schedule's team and reads the receipts. Building's records are a dev's while they are built,
-- so the verb finds no change for it to tell.
SELECT gcr.as_user('00000000-0000-0000-0000-0000000094d4');
SET LOCAL ROLE authenticated;
SELECT gcr.same('an estimator reads job A''s receipts', (SELECT count(*)::text FROM public.gc_company_change_receipts WHERE project_id = '00000000-0000-0000-0000-0000000094a1'), '3');
SELECT gcr.refused('an estimator cannot tell a change it cannot read',
  $s$SELECT public.gc_record_change_tells('00000000-0000-0000-0000-0000000094a2', '00000000-0000-0000-0000-0000000094e1', NULL, gcr.tell('rfi_answered', '00000000-0000-0000-0000-000000009453'))$s$, 'not answered on this job');
RESET ROLE;

-- A helper is outside the schedule's team: it reads nothing and adds nothing.
SELECT gcr.as_user('00000000-0000-0000-0000-0000000094d5');
SET LOCAL ROLE authenticated;
SELECT gcr.same('a helper reads no receipt', (SELECT count(*)::text FROM public.gc_company_change_receipts), '0');
SELECT gcr.refused('a helper adds no receipt',
  $s$INSERT INTO public.gc_company_change_receipts (project_id, company_id, change_kind, change_id, told_on) VALUES ('00000000-0000-0000-0000-0000000094a1', '00000000-0000-0000-0000-0000000094e2', 'rfi_answered', '00000000-0000-0000-0000-000000009452', public.app_today())$s$, 'row-level security');
RESET ROLE;

-- We saw it, from the portal: the service role, for the company the link turned into.
SET LOCAL ROLE service_role;
SELECT gcr.trade_refused('a change with no such id', $s$SELECT public.gc_trade_saw_change('00000000-0000-0000-0000-0000000094e1', '00000000-0000-0000-0000-00000000dead')$s$, 'notFound', 'No change with that id.');
SELECT gcr.trade_refused('another company''s change',
  $s$SELECT public.gc_trade_saw_change('00000000-0000-0000-0000-0000000094e2', gcr.receipt('change_order_signed', '00000000-0000-0000-0000-0000000094e1'))$s$, 'notYours', 'That company was not told of that change.');
SELECT public.gc_trade_saw_change('00000000-0000-0000-0000-0000000094e1', gcr.receipt('change_order_signed', '00000000-0000-0000-0000-0000000094e1'));
RESET ROLE;
SELECT gcr.same('Ridgeway''s change order is seen, and nothing else',
  gcr.receipts(),
  E'Ridgeway Concrete change_order_signed 9431 today true by Receipts Dev seen\n'
  || E'Ridgeway Concrete rfi_answered 9451 today true by Receipts Dev unseen\n'
  || 'Halverson Steel rfi_answered 9451 today true by Receipts Dev unseen');
-- The first press stands: the time is set back by hand, and a second press leaves it.
UPDATE public.gc_company_change_receipts SET seen_at = now() - interval '2 hours' WHERE id = gcr.receipt('change_order_signed', '00000000-0000-0000-0000-0000000094e1');
SET LOCAL ROLE service_role;
SELECT public.gc_trade_saw_change('00000000-0000-0000-0000-0000000094e1', gcr.receipt('change_order_signed', '00000000-0000-0000-0000-0000000094e1'));
RESET ROLE;
SELECT gcr.same('a second press keeps the first time',
  (gcr.seen_at(gcr.receipt('change_order_signed', '00000000-0000-0000-0000-0000000094e1')) < now() - interval '1 hour')::text, 'true');

DO $$ BEGIN RAISE NOTICE 'gc_building PASSED'; END $$;
ROLLBACK;
