-- A change order holds its work (punch list #507, PR 1a): gc_change_order_holds and gc_change_order_hold_lifts, the
-- draft that may carry `holds`, the ticks changed through gc_set_change_order_holds, and Let it start through
-- gc_let_change_order_start. A draft with two holds keeps two rows; a line of another job is refused; the ticks are
-- replaced while it is a draft or sent and refused once it is signed or declined; Let it start keeps the reason and the
-- name, once, and refuses a blank reason and a change order that holds nothing; the office team reads and only the
-- money team writes; a deleted change order takes its holds and its lift with it. The fixture is made as postgres; the
-- presses run through RLS; everything runs inside one transaction that rolls back. Raises on the first failed
-- assertion; ends with "gc_owner_billing_change_order_holds PASSED". See scripts/pgtest-gc-owner-billing.sh. Never
-- against prod.
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000005070d1', 'controller@holds.test'),
  ('00000000-0000-0000-0000-0000005070d2', 'owner@holds.test'),
  ('00000000-0000-0000-0000-0000005070d3', 'estimator@holds.test'),
  ('00000000-0000-0000-0000-0000005070d4', 'trainee@holds.test'),
  ('00000000-0000-0000-0000-0000005070d5', 'twin@holds.test'),
  ('00000000-0000-0000-0000-0000005070d6', 'super@holds.test');
INSERT INTO public.users (id, email, name, role) VALUES
  ('00000000-0000-0000-0000-0000005070d1', 'controller@holds.test', 'Holds Controller', 'controller'),
  ('00000000-0000-0000-0000-0000005070d2', 'owner@holds.test', 'Holds Owner', 'master_technician'),
  ('00000000-0000-0000-0000-0000005070d3', 'estimator@holds.test', 'Holds Estimator', 'estimator'),
  ('00000000-0000-0000-0000-0000005070d4', 'trainee@holds.test', 'Holds Trainee', 'controller'),
  ('00000000-0000-0000-0000-0000005070d5', 'twin@holds.test', 'Holds Twin', 'controller'),
  ('00000000-0000-0000-0000-0000005070d6', 'super@holds.test', 'Holds Super', 'superintendent')
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name;
UPDATE public.users SET read_only = true WHERE id = '00000000-0000-0000-0000-0000005070d4';
UPDATE public.users SET is_digital_twin = true WHERE id = '00000000-0000-0000-0000-0000005070d5';

-- Two GC jobs being built for one customer. P has three scope lines on Plumbing; Q has one.
INSERT INTO public.customers (id, name, master_user_id) VALUES
  ('00000000-0000-0000-0000-0000005070c1', 'Holds Test Owner LLC', '00000000-0000-0000-0000-0000005070d2');
INSERT INTO public.projects (id, name, customer_id) VALUES
  ('00000000-0000-0000-0000-0000005070a1', 'Holds test P', '00000000-0000-0000-0000-0000005070c1'),
  ('00000000-0000-0000-0000-0000005070a2', 'Holds test Q', '00000000-0000-0000-0000-0000005070c1');
INSERT INTO public.gc_projects (project_id, stage) VALUES
  ('00000000-0000-0000-0000-0000005070a1', 'building'),
  ('00000000-0000-0000-0000-0000005070a2', 'building');
INSERT INTO public.gc_trade_packages (id, project_id, trade, position) VALUES
  ('00000000-0000-0000-0000-0000005070b1', '00000000-0000-0000-0000-0000005070a1', 'Plumbing', 0),
  ('00000000-0000-0000-0000-0000005070b2', '00000000-0000-0000-0000-0000005070a2', 'Plumbing', 0);
INSERT INTO public.gc_scope_items (id, package_id, position, label) VALUES
  ('00000000-0000-0000-0000-0000005070e1', '00000000-0000-0000-0000-0000005070b1', 0, 'Holds test: rough the hose bibs'),
  ('00000000-0000-0000-0000-0000005070e2', '00000000-0000-0000-0000-0000005070b1', 1, 'Holds test: set the hose bibs'),
  ('00000000-0000-0000-0000-0000005070e3', '00000000-0000-0000-0000-0000005070b1', 2, 'Holds test: set the water heater'),
  ('00000000-0000-0000-0000-0000005070e9', '00000000-0000-0000-0000-0000005070b2', 0, 'Holds test: another job''s line');

CREATE SCHEMA gch;
CREATE FUNCTION gch.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
-- A statement refused with words that hold `want`. Its own writes go with the refusal (a subtransaction), as a
-- refused press's do.
CREATE FUNCTION gch.refused(label text, stmt text, want text) RETURNS void LANGUAGE plpgsql AS $$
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
-- A direct write as the caller, undone whatever it did: 'stopped' when a policy, a fence or a grant refused it or it
-- reached no row, else 'went'.
CREATE FUNCTION gch.direct(stmt text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN
  BEGIN
    EXECUTE stmt;
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE EXCEPTION 'gch_undo %', n;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'gch_undo %' THEN
      RETURN CASE WHEN substr(SQLERRM, 10)::integer > 0 THEN 'went' ELSE 'stopped' END;
    END IF;
    RETURN 'stopped';
  END;
END $$;
CREATE FUNCTION gch.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
END $$;
-- What a change order holds, whoever asks: the last four characters of each line's id, in order.
CREATE FUNCTION gch.held(p_id uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(string_agg(right(scope_item_id::text, 4), ' ' ORDER BY scope_item_id), 'none')
  FROM public.gc_change_order_holds WHERE change_order_id = p_id $$;
-- Its lift, whoever asks: the day against today, the name, the reason, and whose account.
CREATE FUNCTION gch.lift(p_id uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT concat_ws(' | ', CASE WHEN lifted_on = public.app_today() THEN 'today' ELSE lifted_on::text END,
                                    lifted_by_name, reason, coalesce(right(lifted_by::text, 4), 'no one'))
                   FROM public.gc_change_order_hold_lifts WHERE change_order_id = p_id), 'none') $$;
-- The change orders on job P, whoever asks.
CREATE FUNCTION gch.orders() RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::text FROM public.gc_change_orders WHERE project_id = '00000000-0000-0000-0000-0000005070a1' $$;
GRANT USAGE ON SCHEMA gch TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA gch TO authenticated;
CREATE TEMP TABLE ids (k text PRIMARY KEY, id uuid) ON COMMIT DROP;
GRANT ALL ON ids TO authenticated;
CREATE FUNCTION gch.id(p_k text) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT id FROM ids WHERE k = p_k $$;
GRANT EXECUTE ON FUNCTION gch.id(text) TO authenticated;

-- 0 · The migration: two tables behind row security, each key letting go with its change order and its line, the
-- three functions with the caller's rights, and nothing for anon.
SELECT gch.same('both tables have row security',
  (SELECT string_agg(relname || ' ' || relrowsecurity::text, ', ' ORDER BY relname) FROM pg_class
   WHERE oid IN ('public.gc_change_order_holds'::regclass, 'public.gc_change_order_hold_lifts'::regclass)),
  'gc_change_order_hold_lifts true, gc_change_order_holds true');
SELECT gch.same('a hold goes with its change order and with its line',
  (SELECT string_agg(confrelid::regclass::text || ' ' || confdeltype::text, ', ' ORDER BY confrelid::regclass::text) FROM pg_constraint
   WHERE conrelid = 'public.gc_change_order_holds'::regclass AND contype = 'f'),
  'gc_change_orders c, gc_scope_items c');
SELECT gch.same('a lift goes with its change order, and outlives the account',
  (SELECT string_agg(confrelid::regclass::text || ' ' || confdeltype::text, ', ' ORDER BY confrelid::regclass::text) FROM pg_constraint
   WHERE conrelid = 'public.gc_change_order_hold_lifts'::regclass AND contype = 'f'),
  'gc_change_orders c, users n');
SELECT gch.same('each table has the money team''s policy and the office team''s read',
  (SELECT string_agg(tablename || '.' || policyname || ' ' || cmd, ', ' ORDER BY tablename, policyname) FROM pg_policies
   WHERE schemaname = 'public' AND policyname IN ('gc_change_order_holds_money', 'gc_change_order_holds_office_read',
     'gc_change_order_hold_lifts_money', 'gc_change_order_hold_lifts_office_read')),
  'gc_change_order_hold_lifts.gc_change_order_hold_lifts_money ALL, gc_change_order_hold_lifts.gc_change_order_hold_lifts_office_read SELECT, '
  || 'gc_change_order_holds.gc_change_order_holds_money ALL, gc_change_order_holds.gc_change_order_holds_office_read SELECT');
SELECT gch.same('a lift takes an insert from the signed in and no update or delete',
  has_table_privilege('authenticated', 'public.gc_change_order_hold_lifts', 'INSERT')::text || ' ' ||
  has_table_privilege('authenticated', 'public.gc_change_order_hold_lifts', 'UPDATE')::text || ' ' ||
  has_table_privilege('authenticated', 'public.gc_change_order_hold_lifts', 'DELETE')::text,
  'true false false');
SELECT gch.same('anon reads neither table',
  has_table_privilege('anon', 'public.gc_change_order_holds', 'SELECT')::text || ' ' ||
  has_table_privilege('anon', 'public.gc_change_order_hold_lifts', 'SELECT')::text,
  'false false');
SELECT gch.same('the three functions run with the caller''s rights, one of each',
  (SELECT string_agg(f.proname || ' ' || f.n::text || ' ' || f.inv::text, ', ' ORDER BY f.proname)
   FROM (SELECT proname, count(*) AS n, bool_and(NOT prosecdef) AS inv FROM pg_proc
         WHERE pronamespace = 'public'::regnamespace
           AND proname IN ('gc_draft_change_order', 'gc_set_change_order_holds', 'gc_let_change_order_start')
         GROUP BY proname) f),
  'gc_draft_change_order 1 true, gc_let_change_order_start 1 true, gc_set_change_order_holds 1 true');
SELECT gch.same('the two new ones are for the signed in, not anon',
  has_function_privilege('authenticated', 'public.gc_set_change_order_holds(uuid, uuid[])', 'EXECUTE')::text || ' ' ||
  has_function_privilege('anon', 'public.gc_set_change_order_holds(uuid, uuid[])', 'EXECUTE')::text || ' ' ||
  has_function_privilege('authenticated', 'public.gc_let_change_order_start(uuid, text)', 'EXECUTE')::text || ' ' ||
  has_function_privilege('anon', 'public.gc_let_change_order_start(uuid, text)', 'EXECUTE')::text,
  'true false true false');

-- 1 · As the controller: a draft with two holds keeps two rows, each line once. A draft with none keeps none.
SELECT gch.as_user('00000000-0000-0000-0000-0000005070d1');
SET LOCAL ROLE authenticated;
INSERT INTO ids SELECT 'co1', public.gc_draft_change_order('00000000-0000-0000-0000-0000005070a1',
  '{"description": "Holds test: two added hose bibs", "reason": "owner", "cost": 400, "price": 520, "holds": ["00000000-0000-0000-0000-0000005070e1", "00000000-0000-0000-0000-0000005070e2", " 00000000-0000-0000-0000-0000005070e1 ", " "]}');
SELECT gch.same('a draft with two holds keeps two rows', gch.held(gch.id('co1')), '70e1 70e2');
SELECT gch.same('and the controller reads them through the table',
  (SELECT count(*)::text FROM public.gc_change_order_holds WHERE change_order_id = gch.id('co1')), '2');
INSERT INTO ids SELECT 'co2', public.gc_draft_change_order('00000000-0000-0000-0000-0000005070a1',
  '{"description": "Holds test: a larger water heater", "reason": "owner", "cost": 700, "price": 900, "holds": ["00000000-0000-0000-0000-0000005070e3"]}');
INSERT INTO ids SELECT 'co3', public.gc_draft_change_order('00000000-0000-0000-0000-0000005070a1',
  '{"description": "Holds test: a floor drain", "reason": "field", "cost": 300, "price": 390, "holds": ["00000000-0000-0000-0000-0000005070e3"]}');
INSERT INTO ids SELECT 'co4', public.gc_draft_change_order('00000000-0000-0000-0000-0000005070a1',
  '{"description": "Holds test: a credit for the cleanout", "reason": "owner", "cost": -100, "price": -100}');
SELECT gch.same('a draft with no holds keeps none, as the live client sends it', gch.held(gch.id('co4')), 'none');
INSERT INTO ids SELECT 'co5', public.gc_draft_change_order('00000000-0000-0000-0000-0000005070a1',
  '{"description": "Holds test: a paper change", "reason": "plans", "cost": 50, "price": 50, "holds": null}');
INSERT INTO ids SELECT 'co6', public.gc_draft_change_order('00000000-0000-0000-0000-0000005070a1',
  '{"description": "Holds test: another paper change", "reason": "plans", "cost": 50, "price": 50, "holds": []}');
SELECT gch.same('nor one whose holds are null or an empty list', gch.held(gch.id('co5')) || ' ' || gch.held(gch.id('co6')), 'none none');
SELECT gch.same('six change orders on the job', gch.orders(), '6');

-- 2 · A line of another job is refused, and the draft goes with the refusal.
SELECT gch.refused('a draft holding another job''s line',
  $q$SELECT public.gc_draft_change_order('00000000-0000-0000-0000-0000005070a1',
    '{"description": "Holds test: refused", "reason": "owner", "cost": 100, "price": 130, "holds": ["00000000-0000-0000-0000-0000005070e1", "00000000-0000-0000-0000-0000005070e9"]}')$q$,
  'A change order holds only this job''s work.');
SELECT gch.refused('a draft holding a line that is no id',
  $q$SELECT public.gc_draft_change_order('00000000-0000-0000-0000-0000005070a1',
    '{"description": "Holds test: refused", "reason": "owner", "cost": 100, "price": 130, "holds": ["the hose bibs"]}')$q$,
  'A change order holds only this job''s work.');
SELECT gch.same('the refused drafts left no change order', gch.orders(), '6');

-- 3 · The ticks: replaced while it is a draft or sent, refused once it is signed or declined.
SELECT public.gc_set_change_order_holds(gch.id('co1'), ARRAY['00000000-0000-0000-0000-0000005070e2', '00000000-0000-0000-0000-0000005070e3', '00000000-0000-0000-0000-0000005070e3', NULL]::uuid[]);
SELECT gch.same('the set replaces what a draft holds', gch.held(gch.id('co1')), '70e2 70e3');
SELECT gch.refused('a set with another job''s line',
  format($q$SELECT public.gc_set_change_order_holds(%L, ARRAY['00000000-0000-0000-0000-0000005070e9']::uuid[])$q$, gch.id('co1')),
  'A change order holds only this job''s work.');
SELECT gch.same('and it holds what it held', gch.held(gch.id('co1')), '70e2 70e3');
SELECT public.gc_set_change_order_holds(gch.id('co1'), '{}'::uuid[]);
SELECT gch.same('an empty set clears them', gch.held(gch.id('co1')), 'none');
SELECT public.gc_set_change_order_holds(gch.id('co1'), ARRAY['00000000-0000-0000-0000-0000005070e1']::uuid[]);
SELECT public.gc_set_change_order_holds(gch.id('co1'), NULL);
SELECT gch.same('and so does no list at all', gch.held(gch.id('co1')), 'none');
SELECT public.gc_send_change_order(id, public.app_today()) FROM ids WHERE k IN ('co1', 'co2', 'co3');
SELECT public.gc_set_change_order_holds(gch.id('co1'), ARRAY['00000000-0000-0000-0000-0000005070e1', '00000000-0000-0000-0000-0000005070e2']::uuid[]);
SELECT gch.same('a sent change order still takes its ticks', gch.held(gch.id('co1')), '70e1 70e2');
SELECT public.gc_answer_change_order(gch.id('co2'), true, public.app_today());
SELECT public.gc_answer_change_order(gch.id('co3'), false, public.app_today());
SELECT gch.refused('the ticks of a signed change order',
  format($q$SELECT public.gc_set_change_order_holds(%L, '{}'::uuid[])$q$, gch.id('co2')),
  'Change order 2 is signed, so it holds no work now.');
SELECT gch.refused('the ticks of a declined change order',
  format($q$SELECT public.gc_set_change_order_holds(%L, ARRAY['00000000-0000-0000-0000-0000005070e1']::uuid[])$q$, gch.id('co3')),
  'Change order 3 was declined, so it holds no work now.');
SELECT gch.same('and each keeps the line it held, on its record', gch.held(gch.id('co2')) || ' ' || gch.held(gch.id('co3')), '70e3 70e3');
SELECT gch.refused('the ticks of a change order that is not there',
  $q$SELECT public.gc_set_change_order_holds('00000000-0000-0000-0000-0000005070ff', '{}'::uuid[])$q$,
  'That change order is not there.');

-- 4 · Let it start: the reason and the name are kept, once.
SELECT gch.refused('letting it start with no reason',
  format($q$SELECT public.gc_let_change_order_start(%L, '   ')$q$, gch.id('co1')),
  'Say why the work may start before the customer signs.');
SELECT gch.refused('letting it start with a null reason',
  format($q$SELECT public.gc_let_change_order_start(%L, NULL)$q$, gch.id('co1')),
  'Say why the work may start before the customer signs.');
SELECT gch.refused('letting a change order start that holds nothing',
  format($q$SELECT public.gc_let_change_order_start(%L, 'They said yes by phone.')$q$, gch.id('co4')),
  'Change order 4 holds no work, so there is nothing to let start.');
SELECT gch.refused('letting a signed change order start',
  format($q$SELECT public.gc_let_change_order_start(%L, 'They said yes by phone.')$q$, gch.id('co2')),
  'Change order 2 is signed, so its work is free to start.');
SELECT gch.refused('letting a declined change order start',
  format($q$SELECT public.gc_let_change_order_start(%L, 'They said yes by phone.')$q$, gch.id('co3')),
  'Change order 3 was declined, so it holds no work.');
SELECT gch.refused('letting a change order start that is not there',
  $q$SELECT public.gc_let_change_order_start('00000000-0000-0000-0000-0000005070ff', 'They said yes by phone.')$q$,
  'That change order is not there.');
SELECT gch.same('no refusal kept a lift', gch.lift(gch.id('co1')) || ' ' || gch.lift(gch.id('co4')), 'none none');
SELECT public.gc_let_change_order_start(gch.id('co1'), '  They said yes by phone.  ');
SELECT gch.same('the lift keeps the day, the name, the reason trimmed, and the account',
  gch.lift(gch.id('co1')), 'today | Holds Controller | They said yes by phone. | 70d1');
SELECT gch.same('and it still holds its lines: the lift is read beside them', gch.held(gch.id('co1')), '70e1 70e2');
SELECT gch.refused('a second press',
  format($q$SELECT public.gc_let_change_order_start(%L, 'Again.')$q$, gch.id('co1')),
  'Change order 1 was let start already');
SELECT gch.same('the lift stays as it was written: no update, no delete',
  gch.direct(format($q$UPDATE public.gc_change_order_hold_lifts SET reason = 'Changed.' WHERE change_order_id = %L$q$, gch.id('co1'))) || ' ' ||
  gch.direct(format($q$DELETE FROM public.gc_change_order_hold_lifts WHERE change_order_id = %L$q$, gch.id('co1'))) || ' ' ||
  gch.lift(gch.id('co1')),
  'stopped stopped today | Holds Controller | They said yes by phone. | 70d1');
RESET ROLE;

-- 5 · Who may. The owner ticks as the controller does. An estimator reads both tables and writes neither. A
-- superintendent outside the office reads none. A training account and a digital twin are refused in words.
SELECT gch.as_user('00000000-0000-0000-0000-0000005070d2');
SET LOCAL ROLE authenticated;
SELECT public.gc_set_change_order_holds(gch.id('co1'), ARRAY['00000000-0000-0000-0000-0000005070e1', '00000000-0000-0000-0000-0000005070e2', '00000000-0000-0000-0000-0000005070e3']::uuid[]);
SELECT gch.same('the owner ticks a third line', gch.held(gch.id('co1')), '70e1 70e2 70e3');
RESET ROLE;
SELECT gch.as_user('00000000-0000-0000-0000-0000005070d3');
SET LOCAL ROLE authenticated;
SELECT gch.same('an estimator reads the holds and the lift',
  (SELECT count(*)::text FROM public.gc_change_order_holds WHERE change_order_id = gch.id('co1')) || ' ' ||
  (SELECT count(*)::text FROM public.gc_change_order_hold_lifts WHERE change_order_id = gch.id('co1')), '3 1');
SELECT gch.refused('an estimator''s ticks',
  format($q$SELECT public.gc_set_change_order_holds(%L, '{}'::uuid[])$q$, gch.id('co1')),
  'Only the money team says what a change order holds.');
SELECT gch.refused('an estimator letting it start',
  format($q$SELECT public.gc_let_change_order_start(%L, 'They said yes by phone.')$q$, gch.id('co6')),
  'Only the money team lets a change order''s work start before it is signed.');
SELECT gch.same('an estimator writes neither table directly',
  gch.direct(format($q$INSERT INTO public.gc_change_order_holds (change_order_id, scope_item_id) VALUES (%L, '00000000-0000-0000-0000-0000005070e1')$q$, gch.id('co6'))) || ' ' ||
  gch.direct(format($q$DELETE FROM public.gc_change_order_holds WHERE change_order_id = %L$q$, gch.id('co1'))) || ' ' ||
  gch.direct(format($q$INSERT INTO public.gc_change_order_hold_lifts (change_order_id, lifted_by_name, reason) VALUES (%L, 'Holds Estimator', 'Mine.')$q$, gch.id('co6'))),
  'stopped stopped stopped');
RESET ROLE;
SELECT gch.as_user('00000000-0000-0000-0000-0000005070d6');
SET LOCAL ROLE authenticated;
SELECT gch.same('a superintendent outside the office reads neither',
  (SELECT count(*)::text FROM public.gc_change_order_holds) || ' ' || (SELECT count(*)::text FROM public.gc_change_order_hold_lifts), '0 0');
RESET ROLE;
SELECT gch.as_user('00000000-0000-0000-0000-0000005070d4');
SET LOCAL ROLE authenticated;
SELECT gch.refused('a training account''s ticks',
  format($q$SELECT public.gc_set_change_order_holds(%L, '{}'::uuid[])$q$, gch.id('co1')),
  'A training account cannot say what a change order holds.');
SELECT gch.refused('a training account letting it start',
  format($q$SELECT public.gc_let_change_order_start(%L, 'They said yes by phone.')$q$, gch.id('co6')),
  'A training account cannot let a change order''s work start.');
SELECT gch.same('a training account writes no hold directly',
  gch.direct(format($q$INSERT INTO public.gc_change_order_holds (change_order_id, scope_item_id) VALUES (%L, '00000000-0000-0000-0000-0000005070e1')$q$, gch.id('co6'))),
  'stopped');
RESET ROLE;
SELECT gch.as_user('00000000-0000-0000-0000-0000005070d5');
SET LOCAL ROLE authenticated;
SELECT gch.refused('a digital twin''s ticks',
  format($q$SELECT public.gc_set_change_order_holds(%L, '{}'::uuid[])$q$, gch.id('co1')),
  'A digital twin cannot say what a change order holds.');
SELECT gch.refused('a digital twin letting it start',
  format($q$SELECT public.gc_let_change_order_start(%L, 'They said yes by phone.')$q$, gch.id('co6')),
  'A digital twin cannot let a change order''s work start.');
SELECT gch.same('a digital twin writes no hold directly',
  gch.direct(format($q$INSERT INTO public.gc_change_order_holds (change_order_id, scope_item_id) VALUES (%L, '00000000-0000-0000-0000-0000005070e1')$q$, gch.id('co6'))),
  'stopped');
RESET ROLE;
SELECT gch.same('after every refusal the holds are as the owner left them', gch.held(gch.id('co1')) || ' / ' || gch.held(gch.id('co6')), '70e1 70e2 70e3 / none');

-- 6 · A deleted change order takes its holds and its lift with it. Only a draft can be deleted.
SELECT gch.as_user('00000000-0000-0000-0000-0000005070d1');
SET LOCAL ROLE authenticated;
SELECT public.gc_set_change_order_holds(gch.id('co6'), ARRAY['00000000-0000-0000-0000-0000005070e3']::uuid[]);
SELECT public.gc_let_change_order_start(gch.id('co6'), 'The crew is on site today.');
SELECT gch.same('a draft may be let start too', gch.held(gch.id('co6')) || ' / ' || gch.lift(gch.id('co6')), '70e3 / today | Holds Controller | The crew is on site today. | 70d1');
DELETE FROM public.gc_change_orders WHERE id = gch.id('co6');
RESET ROLE;
SELECT gch.same('the draft deleted: its hold and its lift went with it',
  gch.held(gch.id('co6')) || ' / ' || gch.lift(gch.id('co6')) || ' / ' || gch.orders(), 'none / none / 5');
SELECT gch.same('and the others keep theirs', gch.held(gch.id('co1')) || ' / ' || gch.lift(gch.id('co1')),
  '70e1 70e2 70e3 / today | Holds Controller | They said yes by phone. | 70d1');

DO $$ BEGIN RAISE NOTICE 'gc_owner_billing_change_order_holds PASSED'; END $$;
ROLLBACK;
