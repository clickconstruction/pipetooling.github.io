-- Trade partners' table takes no direct delete (20261128213100, punch list #449): DELETE and TRUNCATE revoked from
-- the signed-in role on gc_companies, and gc_companies_team (FOR ALL) replaced by three policies for SELECT, INSERT
-- and UPDATE. Here, with made-up companies: the privilege list and the policies as the file leaves them; an office
-- teammate's hand-written delete refused in the same words whatever the company holds; the same teammate still reads,
-- adds and changes; a field role still reads and writes nothing; the Remove press's function still takes off a
-- company with no history and refuses one with an ask; a privilege given back by mistake deletes no row; and the
-- mutant, the old policy and privilege put back inside a savepoint, where the delete takes the company and its ask.
-- Fixtures made as postgres; the statements run as signed-in users, inside one transaction that rolls back. Raises on
-- the first failed assertion; ends with "gc_companies_no_direct_delete PASSED".
-- See scripts/pgtest-gc-companies-no-direct-delete.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA gnd;
CREATE FUNCTION gnd.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION '% — got %, wanted %', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
-- How a statement is answered: its SQLSTATE and words when refused, else the number of rows it touched.
CREATE FUNCTION gnd.answer(stmt text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  n bigint;
BEGIN
  BEGIN
    EXECUTE stmt;
    GET DIAGNOSTICS n = ROW_COUNT;
  EXCEPTION WHEN OTHERS THEN
    RETURN SQLSTATE || ' ' || SQLERRM;
  END;
  RETURN 'allowed, ' || n || ' row(s)';
END $$;
CREATE FUNCTION gnd.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
-- The bench as the caller reads it, through the row policies: how many of the bed's companies.
CREATE FUNCTION gnd.reads() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT count(*)::text FROM public.gc_companies WHERE name LIKE 'ZZ Test Door %' $$;
-- What the bed reads past RLS: whether a company is still on the bench, its address, and how many asks it holds.
CREATE FUNCTION gnd.on_bench(p uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.gc_companies c WHERE c.id = p)::text $$;
CREATE FUNCTION gnd.address(p uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT c.address FROM public.gc_companies c WHERE c.id = p), 'no row') $$;
CREATE FUNCTION gnd.asks(p uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::text FROM public.gc_invites i WHERE i.company_id = p $$;
-- The signed-in role's and anon's privileges on the table, in one line.
CREATE FUNCTION gnd.privileges() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT string_agg(r || ' ' || (SELECT COALESCE(string_agg(p, ',' ORDER BY p), 'none') FROM unnest(ARRAY['DELETE', 'INSERT', 'SELECT', 'TRUNCATE', 'UPDATE']) p
    WHERE has_table_privilege(r, 'public.gc_companies', p)), ' / ' ORDER BY r)
  FROM unnest(ARRAY['anon', 'authenticated']) r $$;
GRANT USAGE ON SCHEMA gnd TO authenticated, anon;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA gnd TO authenticated, anon;

-- Who: a dev, an assistant and a helper.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000449d001', 'dev@door.test'),
  ('00000000-0000-0000-0000-00000449d002', 'assistant@door.test'),
  ('00000000-0000-0000-0000-00000449d003', 'helper@door.test');
INSERT INTO public.users (id, email, name, role) VALUES
  ('00000000-0000-0000-0000-00000449d001', 'dev@door.test', 'Door dev', 'dev'),
  ('00000000-0000-0000-0000-00000449d002', 'assistant@door.test', 'Door assistant', 'assistant'),
  ('00000000-0000-0000-0000-00000449d003', 'helper@door.test', 'Door helper', 'helpers')
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name;

-- A made-up project with one trade, and the companies: two with no history, two with an ask alone, one with a work order.
INSERT INTO public.customers (id, name, master_user_id) VALUES ('00000000-0000-0000-0000-00000449e001', 'ZZ Test Door Owner', '00000000-0000-0000-0000-00000449d001');
INSERT INTO public.projects (id, name, customer_id) VALUES ('00000000-0000-0000-0000-00000449a001', 'ZZ Test Door Clinic', '00000000-0000-0000-0000-00000449e001');
INSERT INTO public.gc_projects (project_id, stage) VALUES ('00000000-0000-0000-0000-00000449a001', 'bidding');
INSERT INTO public.gc_trade_packages (id, project_id, trade, position, budget, ours) VALUES ('00000000-0000-0000-0000-00000449b001', '00000000-0000-0000-0000-00000449a001', 'Electrical', 0, 100, false);
INSERT INTO public.gc_companies (id, name, trades) VALUES
  ('00000000-0000-0000-0000-00000449c001', 'ZZ Test Door None', ARRAY['Electrical']),
  ('00000000-0000-0000-0000-00000449c002', 'ZZ Test Door An Ask', ARRAY['Electrical']),
  ('00000000-0000-0000-0000-00000449c003', 'ZZ Test Door A Work Order', ARRAY['Electrical']),
  ('00000000-0000-0000-0000-00000449c004', 'ZZ Test Door None Too', ARRAY['Electrical']);
INSERT INTO public.gc_invites (id, package_id, company_id, status) VALUES
  ('00000000-0000-0000-0000-00000449f002', '00000000-0000-0000-0000-00000449b001', '00000000-0000-0000-0000-00000449c002', 'invited'),
  ('00000000-0000-0000-0000-00000449f003', '00000000-0000-0000-0000-00000449b001', '00000000-0000-0000-0000-00000449c003', 'bid');
INSERT INTO public.gc_sows (package_id, invite_id, company_id, price) VALUES ('00000000-0000-0000-0000-00000449b001', '00000000-0000-0000-0000-00000449f003', '00000000-0000-0000-0000-00000449c003', 100);

-- ── what the file leaves on the table ────────────────────────────────────────────────────────────
SELECT gnd.same('the signed-in role reads, adds and changes and holds no delete or truncate, and anon holds nothing',
  gnd.privileges(), 'anon none / authenticated INSERT,SELECT,UPDATE');
SELECT gnd.same('three permissive policies, one a verb, and none for DELETE or for every verb',
  (SELECT string_agg(policyname || ' ' || cmd, ', ' ORDER BY policyname) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'gc_companies' AND permissive = 'PERMISSIVE'),
  'gc_companies_team_insert INSERT, gc_companies_team_select SELECT, gc_companies_team_update UPDATE');
SELECT gnd.same('each of the three asks the office team, once a statement',
  (SELECT count(*)::text FROM pg_policies WHERE schemaname = 'public' AND tablename = 'gc_companies' AND permissive = 'PERMISSIVE' AND roles = ARRAY['authenticated']::name[]
     AND COALESCE(qual, with_check) LIKE '%gc_office_team()%' AND COALESCE(with_check, qual) LIKE '%gc_office_team()%'), '3');
SELECT gnd.same('the Remove press''s function is a definer''s, owned by the table''s owner, and the table does not force row security on that owner',
  (SELECT p.prosecdef::text || ' ' || (p.proowner = c.relowner)::text || ' ' || c.relrowsecurity::text || ' ' || c.relforcerowsecurity::text
     FROM pg_proc p, pg_class c WHERE p.oid = 'public.gc_remove_bench_company(uuid)'::regprocedure AND c.oid = 'public.gc_companies'::regclass),
  'true true true false');

SET LOCAL ROLE authenticated;

-- ── a delete written by hand, as the office ──────────────────────────────────────────────────────
SELECT gnd.as_user('00000000-0000-0000-0000-00000449d002');
SELECT gnd.same('an assistant''s delete of a company with no history is refused', gnd.answer($q$DELETE FROM public.gc_companies WHERE id = '00000000-0000-0000-0000-00000449c001'$q$), '42501 permission denied for table gc_companies');
SELECT gnd.same('and of a company with an ask alone, in the same words', gnd.answer($q$DELETE FROM public.gc_companies WHERE id = '00000000-0000-0000-0000-00000449c002'$q$), '42501 permission denied for table gc_companies');
SELECT gnd.same('and of a company with a work order, in the same words', gnd.answer($q$DELETE FROM public.gc_companies WHERE id = '00000000-0000-0000-0000-00000449c003'$q$), '42501 permission denied for table gc_companies');
SELECT gnd.same('a delete of every row is refused the same way', gnd.answer($q$DELETE FROM public.gc_companies$q$), '42501 permission denied for table gc_companies');
SELECT gnd.same('and so is a truncate', gnd.answer($q$TRUNCATE public.gc_companies CASCADE$q$), '42501 permission denied for table gc_companies');
SELECT gnd.as_user('00000000-0000-0000-0000-00000449d001');
SELECT gnd.same('a dev''s delete is refused in the same words', gnd.answer($q$DELETE FROM public.gc_companies WHERE id = '00000000-0000-0000-0000-00000449c001'$q$), '42501 permission denied for table gc_companies');
SELECT gnd.same('all four stand, and the ask with them',
  gnd.on_bench('00000000-0000-0000-0000-00000449c001') || ' ' || gnd.on_bench('00000000-0000-0000-0000-00000449c002') || ' ' || gnd.on_bench('00000000-0000-0000-0000-00000449c003') || ' ' || gnd.on_bench('00000000-0000-0000-0000-00000449c004')
  || ' / ' || gnd.asks('00000000-0000-0000-0000-00000449c002'), 'true true true true / 1');

-- ── the office still reads, adds and changes ─────────────────────────────────────────────────────
SELECT gnd.as_user('00000000-0000-0000-0000-00000449d002');
SELECT gnd.same('the assistant reads the bench', gnd.reads(), '4');
SELECT gnd.same('adds a company', gnd.answer($q$INSERT INTO public.gc_companies (id, name, trades) VALUES ('00000000-0000-0000-0000-00000449c005', 'ZZ Test Door Added', ARRAY['Electrical'])$q$), 'allowed, 1 row(s)');
SELECT gnd.same('and changes its address', gnd.answer($q$UPDATE public.gc_companies SET address = '1 Made Up Way' WHERE id = '00000000-0000-0000-0000-00000449c005'$q$), 'allowed, 1 row(s)');
SELECT gnd.same('the row reads back with the address, and the bench is five', gnd.address('00000000-0000-0000-0000-00000449c005') || ' / ' || gnd.reads(), '1 Made Up Way / 5');

-- ── a field role is where it was ─────────────────────────────────────────────────────────────────
SELECT gnd.as_user('00000000-0000-0000-0000-00000449d003');
SELECT gnd.same('a helper reads no company', gnd.reads(), '0');
SELECT gnd.same('adds none', gnd.answer($q$INSERT INTO public.gc_companies (name, trades) VALUES ('ZZ Test Door Helper', ARRAY['Electrical'])$q$), '42501 new row violates row-level security policy for table "gc_companies"');
SELECT gnd.same('changes none', gnd.answer($q$UPDATE public.gc_companies SET address = '2 Made Up Way' WHERE id = '00000000-0000-0000-0000-00000449c005'$q$), 'allowed, 0 row(s)');
SELECT gnd.same('the address stands as the assistant wrote it', gnd.address('00000000-0000-0000-0000-00000449c005'), '1 Made Up Way');
SELECT gnd.same('and deletes none, refused as the office is', gnd.answer($q$DELETE FROM public.gc_companies WHERE id = '00000000-0000-0000-0000-00000449c005'$q$), '42501 permission denied for table gc_companies');

-- ── the Remove press's function is the one way out, by its own rule ──────────────────────────────
SELECT gnd.as_user('00000000-0000-0000-0000-00000449d002');
SELECT gnd.same('the function refuses a company with an ask, in its own words', gnd.answer($q$SELECT public.gc_remove_bench_company('00000000-0000-0000-0000-00000449c002')$q$), 'P0001 ZZ Test Door An Ask stays on the bench, since they were asked to quote.');
SELECT gnd.same('and takes off a company with no history', gnd.answer($q$SELECT public.gc_remove_bench_company('00000000-0000-0000-0000-00000449c004')$q$), 'allowed, 1 row(s)');
SELECT gnd.same('that company is off the bench, and the one with an ask stands', gnd.on_bench('00000000-0000-0000-0000-00000449c004') || ' ' || gnd.on_bench('00000000-0000-0000-0000-00000449c002'), 'false true');
SELECT gnd.as_user('00000000-0000-0000-0000-00000449d003');
SELECT gnd.same('a helper is still refused the function', gnd.answer($q$SELECT public.gc_remove_bench_company('00000000-0000-0000-0000-00000449c001')$q$), '42501 Only the office removes a company from the bench.');
RESET ROLE;

-- ── a privilege given back by mistake still deletes no row ───────────────────────────────────────
SAVEPOINT given_back;
GRANT DELETE ON TABLE public.gc_companies TO authenticated;
SET LOCAL ROLE authenticated;
SELECT gnd.as_user('00000000-0000-0000-0000-00000449d002');
SELECT gnd.same('with DELETE given back and no policy for it, the assistant''s delete touches no row',
  gnd.answer($q$DELETE FROM public.gc_companies WHERE id = '00000000-0000-0000-0000-00000449c002'$q$), 'allowed, 0 row(s)');
SELECT gnd.same('the company and its ask stand', gnd.on_bench('00000000-0000-0000-0000-00000449c002') || ' ' || gnd.asks('00000000-0000-0000-0000-00000449c002'), 'true 1');
RESET ROLE;
ROLLBACK TO SAVEPOINT given_back;

-- ── the mutant: the old policy and privilege put back ────────────────────────────────────────────
SAVEPOINT as_it_was;
GRANT DELETE, TRUNCATE ON TABLE public.gc_companies TO authenticated;
DROP POLICY gc_companies_team_select ON public.gc_companies;
DROP POLICY gc_companies_team_insert ON public.gc_companies;
DROP POLICY gc_companies_team_update ON public.gc_companies;
CREATE POLICY gc_companies_team ON public.gc_companies FOR ALL TO authenticated USING ((SELECT public.gc_office_team())) WITH CHECK ((SELECT public.gc_office_team()));
SET LOCAL ROLE authenticated;
SELECT gnd.as_user('00000000-0000-0000-0000-00000449d002');
SELECT gnd.same('as it was, the assistant''s hand-written delete of the company with an ask goes through',
  gnd.answer($q$DELETE FROM public.gc_companies WHERE id = '00000000-0000-0000-0000-00000449c002'$q$), 'allowed, 1 row(s)');
SELECT gnd.same('the company is gone and its ask went with it: the gap', gnd.on_bench('00000000-0000-0000-0000-00000449c002') || ' ' || gnd.asks('00000000-0000-0000-0000-00000449c002'), 'false 0');
SELECT gnd.same('as it was, only a foreign key held the company with a work order',
  left(gnd.answer($q$DELETE FROM public.gc_companies WHERE id = '00000000-0000-0000-0000-00000449c003'$q$), 5), '23503');
RESET ROLE;
ROLLBACK TO SAVEPOINT as_it_was;

SELECT gnd.same('with the file''s state back, the company and its ask stand and the privilege is gone',
  gnd.on_bench('00000000-0000-0000-0000-00000449c002') || ' ' || gnd.asks('00000000-0000-0000-0000-00000449c002') || ' / ' || gnd.privileges(),
  'true 1 / anon none / authenticated INSERT,SELECT,UPDATE');

DO $$ BEGIN RAISE NOTICE 'gc_companies_no_direct_delete PASSED'; END $$;
ROLLBACK;
