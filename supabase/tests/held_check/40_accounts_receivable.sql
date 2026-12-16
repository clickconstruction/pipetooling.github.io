-- Accounts Receivable's half of a held check, and the bill's own payment press (punch list #437, piece 3,
-- migration *_held_check_accounts_receivable). Every name, job, check number and amount here is made up.
--
-- Rosa the assistant and Mo the leader. Three jobs, three deposits, each posted with its day still ahead.
--   D1  600, check 4001, held for both bills of job 1 in full.
--   D2  500, check 4002, never held: the deposit Accounts Receivable matches by hand.
--   D3  400, check 4003, held for 250 of job 3's one bill of 400.
-- What is asked: a held deposit leaves the list and the count and shows again with the hidden ones; the apply refuses
-- a held deposit, a bill a hold keeps in full and a job whose bills a hold keeps, each in words that name the check;
-- a payment that fits in what is open past a hold is taken, by the apply and by the bill's own press, and one that
-- does not is refused; no refusal writes anything; and once the hold is let go, everything is open again.
-- Everything rolls back. Raises on the first failed assertion; ends with "held_check PASSED". See
-- scripts/pgtest-held-check.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-000004372a01', 'rosa@heldar.test'),
  ('00000000-0000-0000-0000-000004372a03', 'mo@heldar.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin) VALUES
  ('00000000-0000-0000-0000-000004372a01', 'rosa@heldar.test', 'Desk Rosa', 'assistant', false, false),
  ('00000000-0000-0000-0000-000004372a03', 'mo@heldar.test', 'Desk Mo', 'master_technician', false, false)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;

INSERT INTO public.service_types (id, name) VALUES ('00000000-0000-0000-0000-000004372b01', 'Held Desk Plumbing');
INSERT INTO public.customers (id, master_user_id, name) VALUES ('00000000-0000-0000-0000-000004372c01', '00000000-0000-0000-0000-000004372a03', 'Imani Castellanos');
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, hcp_number, job_name, customer_name, customer_id, bill_to_party, revenue, payments_made, status)
SELECT ('00000000-0000-0000-0000-000004372f0' || n)::uuid, '00000000-0000-0000-0000-000004372a03', '00000000-0000-0000-0000-000004372b01',
       '4372' || n, 'Held desk job ' || n, 'Imani Castellanos', '00000000-0000-0000-0000-000004372c01', 'customer', rev, 0, 'billed'
FROM (VALUES (1, 600), (2, 500), (3, 400)) v(n, rev);
INSERT INTO public.jobs_ledger_invoices (id, job_id, sequence_order, status, amount) VALUES
  ('00000000-0000-0000-0000-000004372101', '00000000-0000-0000-0000-000004372f01', 0, 'billed', 300),
  ('00000000-0000-0000-0000-000004372102', '00000000-0000-0000-0000-000004372f01', 1, 'billed', 300),
  ('00000000-0000-0000-0000-000004372201', '00000000-0000-0000-0000-000004372f02', 0, 'billed', 500),
  ('00000000-0000-0000-0000-000004372301', '00000000-0000-0000-0000-000004372f03', 0, 'billed', 400);
-- The bank's rows: each posted eight days ago, its named day three days ahead, so a hold on one counts nothing here.
INSERT INTO public.mercury_transactions (id, mercury_account_id, mercury_id, amount, created_at, posted_at, status, kind, counterparty_name, raw)
SELECT ('00000000-0000-0000-0000-000004372e0' || n)::uuid, '00000000-0000-0000-0000-000004372e0a', ('00000000-0000-0000-0000-000004372e1' || n)::uuid,
       amt, now() - interval '10 days', now() - interval '8 days', 'sent', 'checkDeposit', 'Imani Castellanos',
       jsonb_build_object('checkNumber', '400' || n, 'estimatedDeliveryDate', to_char(now() + interval '3 days', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
FROM (VALUES (1, 600), (2, 500), (3, 400)) v(n, amt);

CREATE SCHEMA har;
CREATE FUNCTION har.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION har.as_rosa() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-000004372a01', 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000004372a01', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
CREATE FUNCTION har.lines(VARIADIC p text[]) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_agg(jsonb_build_object('invoice_id', p[i], 'amount', p[i + 1]::numeric) ORDER BY i)
  FROM generate_series(1, array_length(p, 1), 2) i
$$;
-- Each press by Rosa, answered in its own words or "ok".
CREATE FUNCTION har.hold(p_deposit uuid, p_lines jsonb) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  PERFORM har.as_rosa();
  RETURN coalesce(public.hold_check_for_bills(p_deposit, p_lines, NULL)->>'error', 'ok');
END $$;
CREATE FUNCTION har.let_go(p_deposit uuid) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  PERFORM har.as_rosa();
  RETURN coalesce(public.let_held_check_go((SELECT h.id FROM public.held_checks h WHERE h.mercury_transaction_id = p_deposit AND h.ended_at IS NULL), 'held for the wrong bills')->>'error', 'ok');
END $$;
-- Accounts Receivable's apply of one amount to one bill (p_what 'invoice_id') or one job ('job_id').
CREATE FUNCTION har.apply(p_deposit uuid, p_what text, p_id uuid, p_amount numeric) RETURNS text LANGUAGE plpgsql AS $$
DECLARE j jsonb;
BEGIN
  PERFORM har.as_rosa();
  j := public.apply_mercury_bank_payment_allocations(p_deposit, NULL, 'check', NULL, jsonb_build_array(jsonb_build_object(p_what, p_id, 'amount', p_amount)), false);
  RETURN coalesce(j->>'error', 'ok') || CASE WHEN (j->>'held')::boolean THEN ' [held]' ELSE '' END;
END $$;
CREATE FUNCTION har.paid(p_invoice uuid, p_amount numeric) RETURNS text LANGUAGE plpgsql AS $$
DECLARE j jsonb;
BEGIN
  PERFORM har.as_rosa();
  j := public.mark_invoice_paid(p_invoice, p_amount, NULL, NULL, 'check', NULL);
  RETURN coalesce(j->>'error', 'ok') || CASE WHEN (j->>'held')::boolean THEN ' [held]' ELSE '' END;
END $$;
-- Which of this bed's three deposits Accounts Receivable lists for Rosa, and how many deposits it counts.
CREATE FUNCTION har.listed(p_hidden boolean) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  PERFORM har.as_rosa();
  SELECT coalesce(string_agg(right(l.mercury_transaction_id::text, 3), ' ' ORDER BY l.mercury_transaction_id), 'none') INTO v
  FROM public.list_mercury_transactions_for_bank_payments(CASE WHEN p_hidden THEN jsonb_build_object('includeHiddenArDeposits', true) END) l
  WHERE l.mercury_transaction_id::text LIKE '00000000-0000-0000-0000-000004372e0%';
  RETURN v;
END $$;
CREATE FUNCTION har.counted() RETURNS bigint LANGUAGE plpgsql AS $$
BEGIN
  PERFORM har.as_rosa();
  RETURN public.count_mercury_transactions_for_bank_payments(NULL);
END $$;
-- A job's money in a line: its status, its bills, and its payments by amount.
CREATE FUNCTION har.money(p_job uuid) RETURNS text LANGUAGE sql AS $$
  SELECT 'job ' || j.status || ' · bills ' || (SELECT string_agg(i.status, ' ' ORDER BY i.id) FROM public.jobs_ledger_invoices i WHERE i.job_id = j.id)
      || ' · payments ' || coalesce((SELECT string_agg(p.amount::numeric(12,2) || CASE WHEN p.mercury_transaction_id IS NULL THEN ' no bank row' ELSE ' bank ' || right(p.mercury_transaction_id::text, 3) END, ', ' ORDER BY p.amount DESC)
            FROM public.jobs_ledger_payments p WHERE p.job_id = j.id), 'none')
  FROM public.jobs_ledger j WHERE j.id = p_job
$$;

\set d1 '''00000000-0000-0000-0000-000004372e01'''
\set d2 '''00000000-0000-0000-0000-000004372e02'''
\set d3 '''00000000-0000-0000-0000-000004372e03'''
\set j1 '''00000000-0000-0000-0000-000004372f01'''
\set j2 '''00000000-0000-0000-0000-000004372f02'''
\set j3 '''00000000-0000-0000-0000-000004372f03'''
\set b11 '''00000000-0000-0000-0000-000004372101'''
\set b12 '''00000000-0000-0000-0000-000004372102'''
\set b21 '''00000000-0000-0000-0000-000004372201'''
\set b31 '''00000000-0000-0000-0000-000004372301'''
\set on_deposit_1 '''Check 4001 is held on this deposit for 2 bills. It is counted when the bank clears it. Let the hold go to match it another way. [held]'''
\set on_bill_1 '''Check 4001 is held for this bill. It is counted when the bank clears it. Let the hold go to record another payment. [held]'''
\set on_job_1 '''Check 4001 is held for this job''''s bills. It is counted when the bank clears it. Let the hold go to record another payment. [held]'''
\set on_bill_3 '''Check 4003 is held for this bill. It is counted when the bank clears it. Let the hold go to record another payment. [held]'''

-- ---------- with no hold, nothing differs ----------
SELECT har.counted() AS base \gset
SELECT har.same('with no hold, all three deposits are listed', har.listed(false), 'e01 e02 e03');

-- ---------- a held deposit leaves the list and the count ----------
SELECT har.same('D1 is held for both bills of job 1', har.hold(:d1::uuid, har.lines(:b11, '300', :b12, '300')), 'ok');
SELECT har.same('a held deposit is not listed', har.listed(false), 'e02 e03');
SELECT har.same('a held deposit shows with the hidden ones', har.listed(true), 'e01 e02 e03');
SELECT har.same('a held deposit is not counted as money to match', (har.counted() - :base)::text, '-1');

-- ---------- the apply refuses, and writes nothing ----------
SELECT har.same('a held deposit cannot be applied to another bill', har.apply(:d1::uuid, 'invoice_id', :b21::uuid, 500), :on_deposit_1);
SELECT har.same('a bill a hold keeps in full takes no other deposit', har.apply(:d2::uuid, 'invoice_id', :b11::uuid, 300), :on_bill_1);
SELECT har.same('a job whose bills a hold keeps takes no payment on the job', har.apply(:d2::uuid, 'job_id', :j1::uuid, 100), :on_job_1);
SELECT har.same('the bill''s own press refuses a second payment', har.paid(:b12::uuid, NULL), :on_bill_1);
SELECT har.same('no refusal wrote a payment', (SELECT count(*)::text FROM public.jobs_ledger_payments p WHERE p.job_id IN (:j1::uuid, :j2::uuid, :j3::uuid)), '0');
SELECT har.same('job 1 is as it was', har.money(:j1::uuid), 'job billed · bills billed billed · payments none');

-- ---------- what is open past a hold can still be paid ----------
SELECT har.same('D3 is held for 250 of a bill of 400', har.hold(:d3::uuid, har.lines(:b31, '250')), 'ok');
SELECT har.same('two held deposits are out of the count', (har.counted() - :base)::text, '-2');
SELECT har.same('the bill''s press takes 100 of the 150 open past the hold', har.paid(:b31::uuid, 100), 'ok');
SELECT har.same('the bill''s press refuses the rest of the bill', har.paid(:b31::uuid, NULL), :on_bill_3);
SELECT har.same('the bill''s press refuses 60 when 50 is open past the hold', har.paid(:b31::uuid, 60), :on_bill_3);
SELECT har.same('the apply takes the 50 open past the hold', har.apply(:d2::uuid, 'invoice_id', :b31::uuid, 50), 'ok');
SELECT har.same('the apply refuses 10 more', har.apply(:d2::uuid, 'invoice_id', :b31::uuid, 10), :on_bill_3);
SELECT har.same('job 3 holds the two payments and its bill stays open', har.money(:j3::uuid), 'job billed · bills billed · payments 100.00 no bank row, 50.00 bank e02');
SELECT har.same('a job with no hold takes a payment on the job as before', har.apply(:d2::uuid, 'job_id', :j2::uuid, 200), 'ok');
SELECT har.same('job 2 holds its payment', har.money(:j2::uuid), 'job billed · bills billed · payments 200.00 bank e02');

-- ---------- let go, and everything is open again ----------
SELECT har.same('D1''s hold is let go', har.let_go(:d1::uuid), 'ok');
SELECT har.same('the deposit is listed again', har.listed(false), 'e01 e02');
SELECT har.same('and counted again', (har.counted() - :base)::text, '-1');
SELECT har.same('the deposit can be applied', har.apply(:d1::uuid, 'invoice_id', :b11::uuid, 300), 'ok');
SELECT har.same('the bill''s press takes the other bill', har.paid(:b12::uuid, NULL), 'ok');
SELECT har.same('job 1 is paid', har.money(:j1::uuid), 'job paid · bills paid paid · payments 300.00 bank e01, 300.00 no bank row');

-- ---------- nobody calls the helpers from a screen ----------
SELECT har.same('the three helpers are shut to a signed-in user and to the anon key',
  (SELECT string_agg(p.proname || ' ' || has_function_privilege('authenticated', p.oid, 'EXECUTE') || ' ' || has_function_privilege('anon', p.oid, 'EXECUTE'), ', ' ORDER BY p.proname)
   FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname IN ('_held_open_amount', '_held_bill_words', '_held_deposit_words')),
  '_held_bill_words false false, _held_deposit_words false false, _held_open_amount false false');

DO $$ BEGIN RAISE NOTICE 'held_check PASSED'; END $$;
ROLLBACK;
