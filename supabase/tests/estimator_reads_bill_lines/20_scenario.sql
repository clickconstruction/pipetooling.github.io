-- An estimator reads What we buy (v2.8850, punch list #298 call 7, migration *_estimator_reads_bill_lines): who reads a
-- supply house paper and its lines, kind by kind, and what stays the office's. Fixtures are written as postgres; the
-- reads run as each account under RLS; everything rolls back. Raises on the first failed assertion; ends with
-- "estimator_reads_bill_lines PASSED". See scripts/pgtest-estimator-reads-bill-lines.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

-- Made-up people: Tess an assistant, Cole a controller, Edie an estimator, Rob a digital twin (an estimator by role),
-- Abe an estimator who left, Pru a primary, Hal a helper. A made-up house, two bills, a job.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000002981a1', 'tess@buy.test'),
  ('00000000-0000-0000-0000-0000002981a2', 'cole@buy.test'),
  ('00000000-0000-0000-0000-0000002981a3', 'edie@buy.test'),
  ('00000000-0000-0000-0000-0000002981a4', 'rob@buy.test'),
  ('00000000-0000-0000-0000-0000002981a5', 'abe@buy.test'),
  ('00000000-0000-0000-0000-0000002981a6', 'pru@buy.test'),
  ('00000000-0000-0000-0000-0000002981a7', 'hal@buy.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin, archived_at) VALUES
  ('00000000-0000-0000-0000-0000002981a1', 'tess@buy.test', 'Tess Office', 'assistant', false, false, NULL),
  ('00000000-0000-0000-0000-0000002981a2', 'cole@buy.test', 'Cole Controller', 'controller', false, false, NULL),
  ('00000000-0000-0000-0000-0000002981a3', 'edie@buy.test', 'Edie Estimator', 'estimator', false, false, NULL),
  ('00000000-0000-0000-0000-0000002981a4', 'rob@buy.test', 'Rob Twin', 'estimator', false, true, NULL),
  ('00000000-0000-0000-0000-0000002981a5', 'abe@buy.test', 'Abe Away', 'estimator', false, false, now()),
  ('00000000-0000-0000-0000-0000002981a6', 'pru@buy.test', 'Pru Primary', 'primary', false, false, NULL),
  ('00000000-0000-0000-0000-0000002981a7', 'hal@buy.test', 'Hal Helper', 'helpers', false, false, NULL)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, is_digital_twin = EXCLUDED.is_digital_twin, archived_at = EXCLUDED.archived_at;
INSERT INTO public.supply_houses (id, name) VALUES ('00000000-0000-0000-0000-0000002981f1', 'Ridgeway Supply');
INSERT INTO public.supply_house_invoices (id, supply_house_id, invoice_number, invoice_date, amount) VALUES
  ('00000000-0000-0000-0000-0000002981b1', '00000000-0000-0000-0000-0000002981f1', 'S200100', '2026-10-01', 86.20),
  ('00000000-0000-0000-0000-0000002981b2', '00000000-0000-0000-0000-0000002981f1', 'C200101', '2026-10-03', 12.00),
  ('00000000-0000-0000-0000-0000002981b3', '00000000-0000-0000-0000-0000002981f1', 'S200102', '2026-10-05', 40.00);

-- Five papers: a bill that adds up, a credit a person accepted, a bill whose sums are off, a ship ticket and a quote.
INSERT INTO public.supply_papers (id, supply_house_id, invoice_id, kind, number, dated_on, check_state) VALUES
  ('00000000-0000-0000-0000-0000002981c1', '00000000-0000-0000-0000-0000002981f1', '00000000-0000-0000-0000-0000002981b1', 'invoice', 'S200100', '2026-10-01', 'adds_up'),
  ('00000000-0000-0000-0000-0000002981c2', '00000000-0000-0000-0000-0000002981f1', '00000000-0000-0000-0000-0000002981b2', 'credit', 'C200101', '2026-10-03', 'accepted'),
  ('00000000-0000-0000-0000-0000002981c3', '00000000-0000-0000-0000-0000002981f1', '00000000-0000-0000-0000-0000002981b3', 'invoice', 'S200102', '2026-10-05', 'off'),
  ('00000000-0000-0000-0000-0000002981c4', '00000000-0000-0000-0000-0000002981f1', NULL, 'ship_ticket', 'T200103', '2026-10-05', 'off'),
  ('00000000-0000-0000-0000-0000002981c5', '00000000-0000-0000-0000-0000002981f1', NULL, 'quote', 'Q200104', '2026-10-06', 'off');
INSERT INTO public.supply_paper_lines (paper_id, line_no, line_kind, house_code, description, qty_shipped, unit_price, extended_cents) VALUES
  ('00000000-0000-0000-0000-0000002981c1', 1, 'part', 'PVC290', 'PVC 2 DWV 90', 20, 4.31, 8620),
  ('00000000-0000-0000-0000-0000002981c2', 1, 'part', 'PVC290', 'PVC 2 DWV 90', 2, 6.00, 1200),
  ('00000000-0000-0000-0000-0000002981c3', 1, 'part', 'CU34L', 'COPPER 3/4 L', 4, 10.00, 4000),
  ('00000000-0000-0000-0000-0000002981c4', 1, 'part', 'CU34L', 'COPPER 3/4 L', 4, NULL, NULL),
  ('00000000-0000-0000-0000-0000002981c5', 1, 'part', 'WH50G', 'WATER HEATER 50 GAL', 1, 612.00, 61200);
-- The sweep holds the third bill, as the service role writes it.
INSERT INTO public.supply_bill_holds (invoice_id, why, note) VALUES ('00000000-0000-0000-0000-0000002981b3', 'not_readable', 'A scan with no words.');

CREATE SCHEMA eb;
GRANT USAGE ON SCHEMA eb TO authenticated;
CREATE FUNCTION eb.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION eb.sign_in(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
END $$;
-- A write's outcome as a word: 'ok', or the sqlstate it raised. Runs as the caller, under RLS.
CREATE FUNCTION eb.try(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RETURN 'ok';
EXCEPTION WHEN OTHERS THEN
  RETURN SQLSTATE;
END $$;
-- The numbers of the papers the caller reads, and of the papers whose lines the caller reads, in order.
CREATE FUNCTION eb.papers() RETURNS text LANGUAGE sql AS $$
  SELECT COALESCE(string_agg(number, ',' ORDER BY number), '') FROM public.supply_papers WHERE supply_house_id = '00000000-0000-0000-0000-0000002981f1'
$$;
CREATE FUNCTION eb.lines() RETURNS text LANGUAGE sql AS $$
  SELECT COALESCE(string_agg(l.paper_id::text, ',' ORDER BY l.paper_id), '') FROM public.supply_paper_lines l
   WHERE l.paper_id::text LIKE '00000000-0000-0000-0000-0000002981c%'
$$;
-- What the page reads: the view's rows as number, signed quantity and signed cents.
CREATE FUNCTION eb.purchases() RETURNS text LANGUAGE sql AS $$
  SELECT COALESCE(string_agg(number || ' ' || quantity::numeric(12, 0) || ' ' || extended_cents, ' | ' ORDER BY number), '') FROM public.supply_purchase_lines
   WHERE supply_house_id = '00000000-0000-0000-0000-0000002981f1'
$$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA eb TO authenticated;

-- ---------- The policies as the file leaves them ----------

SELECT eb.same('the papers'' read policies', (
  SELECT string_agg(policyname || ' ' || cmd || ' ' || permissive, ', ' ORDER BY policyname) FROM pg_policies
   WHERE schemaname = 'public' AND tablename = 'supply_papers' AND policyname LIKE 'supply_papers_%'
), 'supply_papers_estimator_purchase_read SELECT PERMISSIVE, supply_papers_office_read SELECT PERMISSIVE, supply_papers_price_sheet_read SELECT PERMISSIVE');
SELECT eb.same('the lines'' read policies', (
  SELECT string_agg(policyname || ' ' || cmd || ' ' || permissive, ', ' ORDER BY policyname) FROM pg_policies
   WHERE schemaname = 'public' AND tablename = 'supply_paper_lines' AND policyname LIKE 'supply_paper_lines_%'
), 'supply_paper_lines_estimator_purchase_read SELECT PERMISSIVE, supply_paper_lines_office_read SELECT PERMISSIVE, supply_paper_lines_price_sheet_read SELECT PERMISSIVE');
SELECT eb.same('both tables keep the archived seal', (
  SELECT string_agg(tablename, ', ' ORDER BY tablename) FROM pg_policies
   WHERE schemaname = 'public' AND tablename IN ('supply_papers', 'supply_paper_lines') AND policyname = 'archived_fence' AND permissive = 'RESTRICTIVE'
), 'supply_paper_lines, supply_papers');
SELECT eb.same('no policy lets a signed-in person write either table', (
  SELECT count(*)::text FROM pg_policies
   WHERE schemaname = 'public' AND tablename IN ('supply_papers', 'supply_paper_lines') AND permissive = 'PERMISSIVE' AND cmd <> 'SELECT'
), '0');

SET LOCAL ROLE authenticated;

-- ---------- The office reads as before ----------

SELECT eb.sign_in('00000000-0000-0000-0000-0000002981a1');
SELECT eb.same('an assistant reads every paper', eb.papers(), 'C200101,Q200104,S200100,S200102,T200103');
SELECT eb.same('an assistant reads the purchases', eb.purchases(), 'C200101 -2 -1200 | S200100 20 8620');
SELECT eb.same('an assistant reads the hold', (SELECT count(*)::text FROM public.supply_bill_holds WHERE invoice_id = '00000000-0000-0000-0000-0000002981b3'), '1');
SELECT eb.sign_in('00000000-0000-0000-0000-0000002981a2');
SELECT eb.same('a controller reads every paper', eb.papers(), 'C200101,Q200104,S200100,S200102,T200103');
SELECT eb.same('a controller reads the purchases', eb.purchases(), 'C200101 -2 -1200 | S200100 20 8620');

-- ---------- The estimator ----------

SELECT eb.sign_in('00000000-0000-0000-0000-0000002981a3');
-- The quote was theirs already, under the parts book's policy. The ship ticket stays closed.
SELECT eb.same('an estimator reads the bills, the credit and the quote, and no ship ticket', eb.papers(), 'C200101,Q200104,S200100,S200102');
SELECT eb.same('an estimator reads the lines of the papers they read', eb.lines(),
  '00000000-0000-0000-0000-0000002981c1,00000000-0000-0000-0000-0000002981c2,00000000-0000-0000-0000-0000002981c3,00000000-0000-0000-0000-0000002981c5');
SELECT eb.same('an estimator reads the same purchases as the office', eb.purchases(), 'C200101 -2 -1200 | S200100 20 8620');
-- What stays the office's: the bills' own rows, and the sweep's holds.
SELECT eb.same('an estimator reads no bill''s own row', (SELECT count(*)::text FROM public.supply_house_invoices WHERE supply_house_id = '00000000-0000-0000-0000-0000002981f1'), '0');
SELECT eb.same('an estimator reads no hold', (SELECT count(*)::text FROM public.supply_bill_holds WHERE invoice_id = '00000000-0000-0000-0000-0000002981b3'), '0');
-- No write. An insert is refused outright; a change or a delete either is refused or finds no row it may touch, and
-- the rows are read back below as postgres, since which of the two depends on the privileges the table carries.
SELECT eb.same('an estimator adds no line', eb.try($$INSERT INTO public.supply_paper_lines (paper_id, line_no) VALUES ('00000000-0000-0000-0000-0000002981c1', 2)$$), '42501');
SELECT eb.try($$UPDATE public.supply_papers SET check_state = 'accepted' WHERE id = '00000000-0000-0000-0000-0000002981c3'$$);
SELECT eb.try($$UPDATE public.supply_paper_lines SET extended_cents = 1 WHERE paper_id = '00000000-0000-0000-0000-0000002981c1'$$);
SELECT eb.try($$DELETE FROM public.supply_paper_lines WHERE paper_id = '00000000-0000-0000-0000-0000002981c1'$$);
SELECT eb.try($$DELETE FROM public.supply_papers WHERE id = '00000000-0000-0000-0000-0000002981c2'$$);
RESET ROLE;
SELECT eb.same('after an estimator''s tries the papers and lines stand as written', (
  SELECT string_agg(p.number || ' ' || p.check_state || ' ' || COALESCE((SELECT sum(l.extended_cents)::text FROM public.supply_paper_lines l WHERE l.paper_id = p.id), 'none'), ' | ' ORDER BY p.number)
    FROM public.supply_papers p WHERE p.supply_house_id = '00000000-0000-0000-0000-0000002981f1'
), 'C200101 accepted 1200 | Q200104 off 61200 | S200100 adds_up 8620 | S200102 off 4000 | T200103 off none');
SET LOCAL ROLE authenticated;

-- ---------- Who the new policies do not name ----------

SELECT eb.sign_in('00000000-0000-0000-0000-0000002981a4');
SELECT eb.same('a digital twin reads the quote as before and no bill', eb.papers(), 'Q200104');
SELECT eb.same('a digital twin reads no purchase', eb.purchases(), '');
SELECT eb.sign_in('00000000-0000-0000-0000-0000002981a5');
SELECT eb.same('an estimator who left reads no paper', eb.papers(), '');
SELECT eb.same('an estimator who left reads no purchase', eb.purchases(), '');
SELECT eb.sign_in('00000000-0000-0000-0000-0000002981a6');
SELECT eb.same('a primary reads the quote as before and no bill', eb.papers(), 'Q200104');
SELECT eb.same('a primary reads no purchase', eb.purchases(), '');
SELECT eb.sign_in('00000000-0000-0000-0000-0000002981a7');
SELECT eb.same('a helper reads no paper', eb.papers(), '');
SELECT eb.same('a helper reads no line', eb.lines(), '');
RESET ROLE;

-- ---------- The mutant: without the two policies the estimator reads the quote alone ----------

SAVEPOINT mutant;
DROP POLICY supply_papers_estimator_purchase_read ON public.supply_papers;
DROP POLICY supply_paper_lines_estimator_purchase_read ON public.supply_paper_lines;
SET LOCAL ROLE authenticated;
SELECT eb.sign_in('00000000-0000-0000-0000-0000002981a3');
SELECT eb.same('the mutant: an estimator reads the quote alone', eb.papers(), 'Q200104');
SELECT eb.same('the mutant: an estimator reads no purchase', eb.purchases(), '');
RESET ROLE;
ROLLBACK TO SAVEPOINT mutant;

DO $$ BEGIN RAISE NOTICE 'estimator_reads_bill_lines PASSED'; END $$;
ROLLBACK;
