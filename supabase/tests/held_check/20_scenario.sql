-- A held check: its tables and its three presses (punch list #437, piece 3, migration *_held_check_tables).
-- Every name, job, check number and amount here is made up.
--
-- Rosa the assistant, Cal the controller, Mo the leader and Dee the dev are the office's four. Luis is a primary who
-- account-manages J1, Pat is a primary on nothing, Eve is an estimator, and Tess is an assistant in training mode.
-- J1 is Luis's job with one bill, B1. J3 is the office's with three: B2, B3 with a payment on it already, and B4,
-- which is paid. The bank holds check deposits: D1 pending with its number and its named day, D2 that came back, D3
-- closed in Accounts Receivable, D4 that is not a check, D5 the bank failed, D6 and D7 for the drawer check, and D8
-- with money already applied from it.
--
-- What is read back: who may press, every refusal with nothing written, what a hold writes and what it leaves alone
-- (no payment, no bill or job marked paid), one live hold a deposit, a bill's room shared between holds, who reads a
-- check and its lines (whoever reads the bill, and nobody else), that nobody writes either table by hand, Let it go
-- and the same press twice, a check in the drawer and the deposit it takes, and that training mode writes nothing.
-- Everything rolls back. Raises on the first failed assertion; ends with "held_check PASSED". See
-- scripts/pgtest-held-check.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-000004370a01', 'rosa@heldcheck.test'),
  ('00000000-0000-0000-0000-000004370a02', 'cal@heldcheck.test'),
  ('00000000-0000-0000-0000-000004370a03', 'mo@heldcheck.test'),
  ('00000000-0000-0000-0000-000004370a04', 'dee@heldcheck.test'),
  ('00000000-0000-0000-0000-000004370a05', 'luis@heldcheck.test'),
  ('00000000-0000-0000-0000-000004370a06', 'pat@heldcheck.test'),
  ('00000000-0000-0000-0000-000004370a07', 'eve@heldcheck.test'),
  ('00000000-0000-0000-0000-000004370a08', 'tess@heldcheck.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin) VALUES
  ('00000000-0000-0000-0000-000004370a01', 'rosa@heldcheck.test', 'Held Rosa', 'assistant', false, false),
  ('00000000-0000-0000-0000-000004370a02', 'cal@heldcheck.test', 'Held Cal', 'controller', false, false),
  ('00000000-0000-0000-0000-000004370a03', 'mo@heldcheck.test', 'Held Mo', 'master_technician', false, false),
  ('00000000-0000-0000-0000-000004370a04', 'dee@heldcheck.test', 'Held Dee', 'dev', false, false),
  ('00000000-0000-0000-0000-000004370a05', 'luis@heldcheck.test', 'Held Luis', 'primary', false, false),
  ('00000000-0000-0000-0000-000004370a06', 'pat@heldcheck.test', 'Held Pat', 'primary', false, false),
  ('00000000-0000-0000-0000-000004370a07', 'eve@heldcheck.test', 'Held Eve', 'estimator', false, false),
  ('00000000-0000-0000-0000-000004370a08', 'tess@heldcheck.test', 'Held Tess', 'assistant', true, false)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;

INSERT INTO public.service_types (id, name) VALUES ('00000000-0000-0000-0000-000004370b01', 'Held Check Plumbing');
INSERT INTO public.customers (id, master_user_id, name) VALUES ('00000000-0000-0000-0000-000004370c01', '00000000-0000-0000-0000-000004370a03', 'Dana Whitfield');
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, hcp_number, job_name, customer_name, customer_id, bill_to_party, revenue, payments_made, status, account_manager_user_id, account_manager_relationship) VALUES
  ('00000000-0000-0000-0000-000004370f01', '00000000-0000-0000-0000-000004370a03', '00000000-0000-0000-0000-000004370b01', '43701', 'Linda Lou vanity', 'Dana Whitfield', '00000000-0000-0000-0000-000004370c01', 'customer', 500, 0, 'billed', '00000000-0000-0000-0000-000004370a05', 'primary'),
  ('00000000-0000-0000-0000-000004370f03', '00000000-0000-0000-0000-000004370a03', '00000000-0000-0000-0000-000004370b01', '43703', 'Water heater removal', 'Dana Whitfield', '00000000-0000-0000-0000-000004370c01', 'customer', 1400, 100, 'billed', NULL, NULL);
INSERT INTO public.jobs_ledger_invoices (id, job_id, sequence_order, status, amount) VALUES
  ('00000000-0000-0000-0000-000004370101', '00000000-0000-0000-0000-000004370f01', 0, 'billed', 500),
  ('00000000-0000-0000-0000-000004370102', '00000000-0000-0000-0000-000004370f03', 0, 'billed', 400),
  ('00000000-0000-0000-0000-000004370103', '00000000-0000-0000-0000-000004370f03', 1, 'billed', 500),
  ('00000000-0000-0000-0000-000004370104', '00000000-0000-0000-0000-000004370f03', 2, 'paid', 100);
INSERT INTO public.mercury_transactions (id, mercury_account_id, mercury_id, amount, created_at, posted_at, status, kind, counterparty_name, raw) VALUES
  ('00000000-0000-0000-0000-000004370e01', '00000000-0000-0000-0000-000004370e0a', '00000000-0000-0000-0000-000004370e11', 1000, '2026-12-01T02:00:00Z', NULL, 'pending', 'checkDeposit', 'Dana Whitfield',
     jsonb_build_object('checkNumber', '1184', 'estimatedDeliveryDate', '2026-12-09T03:00:00Z')),
  ('00000000-0000-0000-0000-000004370e02', '00000000-0000-0000-0000-000004370e0a', '00000000-0000-0000-0000-000004370e12', 300, now(), now(), 'sent', 'checkDeposit', NULL, NULL),
  ('00000000-0000-0000-0000-000004370e03', '00000000-0000-0000-0000-000004370e0a', '00000000-0000-0000-0000-000004370e13', 40, now(), now(), 'sent', 'checkDeposit', NULL, NULL),
  ('00000000-0000-0000-0000-000004370e04', '00000000-0000-0000-0000-000004370e0a', '00000000-0000-0000-0000-000004370e14', 75, now(), now(), 'sent', 'other', NULL, NULL),
  ('00000000-0000-0000-0000-000004370e05', '00000000-0000-0000-0000-000004370e0a', '00000000-0000-0000-0000-000004370e15', 90, now(), NULL, 'failed', 'checkDeposit', NULL, NULL),
  ('00000000-0000-0000-0000-000004370e06', '00000000-0000-0000-0000-000004370e0a', '00000000-0000-0000-0000-000004370e16', 300, '2026-12-02T18:00:00Z', NULL, 'pending', 'checkDeposit', NULL,
     jsonb_build_object('checkNumber', '2208')),
  ('00000000-0000-0000-0000-000004370e07', '00000000-0000-0000-0000-000004370e0a', '00000000-0000-0000-0000-000004370e17', 250, now(), NULL, 'pending', 'checkDeposit', NULL, NULL),
  ('00000000-0000-0000-0000-000004370e08', '00000000-0000-0000-0000-000004370e0a', '00000000-0000-0000-0000-000004370e18', 300, now(), now(), 'sent', 'checkDeposit', NULL, NULL);
INSERT INTO public.mercury_transaction_ar_returned (mercury_transaction_id, returned, source) VALUES ('00000000-0000-0000-0000-000004370e02', true, 'hand')
  ON CONFLICT (mercury_transaction_id) DO UPDATE SET returned = true;
INSERT INTO public.mercury_transaction_ar_closed (mercury_transaction_id, reason) VALUES ('00000000-0000-0000-0000-000004370e03', 'bank_interest');
-- B3 has a hundred paid on it already, and fifty of D8 is applied to J3 with no bill named.
INSERT INTO public.jobs_ledger_payments (id, job_id, invoice_id, amount, paid_on) VALUES
  ('00000000-0000-0000-0000-000004370d01', '00000000-0000-0000-0000-000004370f03', '00000000-0000-0000-0000-000004370103', 100, current_date);
INSERT INTO public.jobs_ledger_payments (id, job_id, amount, paid_on, mercury_transaction_id) VALUES
  ('00000000-0000-0000-0000-000004370d02', '00000000-0000-0000-0000-000004370f03', 50, current_date, '00000000-0000-0000-0000-000004370e08');

CREATE SCHEMA hc;
CREATE FUNCTION hc.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION hc.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
CREATE FUNCTION hc.as_nobody() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', '{}', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
END $$;
-- A press's answer in a word: "ok", or its refusal, or "raised" with the first words of what it raised.
CREATE FUNCTION hc.ans(j jsonb) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(j->>'error', CASE WHEN (j->>'ok')::boolean THEN 'ok' END, 'nothing')
$$;
CREATE FUNCTION hc.lines(VARIADIC p text[]) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_agg(jsonb_build_object('invoice_id', p[i], 'amount', p[i + 1]::numeric) ORDER BY i)
  FROM generate_series(1, array_length(p, 1), 2) i
$$;
-- A hold as one caller, by name of the deposit.
CREATE FUNCTION hc.hold(p_user uuid, p_deposit uuid, p_lines jsonb, p_check jsonb DEFAULT NULL) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  IF p_user IS NULL THEN PERFORM hc.as_nobody(); ELSE PERFORM hc.as_user(p_user); END IF;
  RETURN hc.ans(public.hold_check_for_bills(p_deposit, p_lines, p_check));
EXCEPTION WHEN OTHERS THEN
  RETURN 'raised';
END $$;
-- What the caller reads straight off the two tables, beside the bills of those lines the caller reads.
CREATE FUNCTION hc.reads(p_user uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE out text;
BEGIN
  PERFORM hc.as_user(p_user);
  SELECT (SELECT count(*) FROM public.held_checks) || ' checks · '
      || (SELECT count(*) FROM public.held_check_lines) || ' lines · '
      || (SELECT count(*) FROM public.jobs_ledger_invoices WHERE id IN (
            '00000000-0000-0000-0000-000004370101', '00000000-0000-0000-0000-000004370102')) || ' of the two bills'
    INTO out;
  RETURN out;
END $$;
-- The money that must not move: payments, and the status of every bill and job in the bed.
CREATE FUNCTION hc.money() RETURNS text LANGUAGE sql AS $$
  SELECT (SELECT count(*) FROM public.jobs_ledger_payments WHERE job_id IN ('00000000-0000-0000-0000-000004370f01', '00000000-0000-0000-0000-000004370f03')) || ' payments · bills '
      || (SELECT string_agg(status, ' ' ORDER BY id) FROM public.jobs_ledger_invoices WHERE job_id IN ('00000000-0000-0000-0000-000004370f01', '00000000-0000-0000-0000-000004370f03')) || ' · jobs '
      || (SELECT string_agg(status, ' ' ORDER BY id) FROM public.jobs_ledger WHERE id IN ('00000000-0000-0000-0000-000004370f01', '00000000-0000-0000-0000-000004370f03'))
$$;
GRANT USAGE ON SCHEMA hc TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA hc TO authenticated;

\set rosa '''00000000-0000-0000-0000-000004370a01'''
\set cal  '''00000000-0000-0000-0000-000004370a02'''
\set mo   '''00000000-0000-0000-0000-000004370a03'''
\set dee  '''00000000-0000-0000-0000-000004370a04'''
\set luis '''00000000-0000-0000-0000-000004370a05'''
\set pat  '''00000000-0000-0000-0000-000004370a06'''
\set eve  '''00000000-0000-0000-0000-000004370a07'''
\set tess '''00000000-0000-0000-0000-000004370a08'''
\set b1 '''00000000-0000-0000-0000-000004370101'''
\set b2 '''00000000-0000-0000-0000-000004370102'''
\set b3 '''00000000-0000-0000-0000-000004370103'''
\set b4 '''00000000-0000-0000-0000-000004370104'''
\set d1 '''00000000-0000-0000-0000-000004370e01'''
\set d2 '''00000000-0000-0000-0000-000004370e02'''
\set d3 '''00000000-0000-0000-0000-000004370e03'''
\set d4 '''00000000-0000-0000-0000-000004370e04'''
\set d5 '''00000000-0000-0000-0000-000004370e05'''
\set d6 '''00000000-0000-0000-0000-000004370e06'''
\set d7 '''00000000-0000-0000-0000-000004370e07'''
\set d8 '''00000000-0000-0000-0000-000004370e08'''
\set nil '''00000000-0000-0000-0000-000000000000'''

SELECT hc.same('0. the bed starts with no held check, and its money as seeded',
  (SELECT count(*) FROM public.held_checks)::text || ' · ' || hc.money(),
  '0 · 2 payments · bills billed billed billed paid · jobs billed billed');

SET LOCAL ROLE authenticated;

-- ---------- 1. who may press ----------
SELECT hc.same('1a. nobody signed in is refused', hc.hold(NULL, :d1, hc.lines(:b1, '500')), 'Not authenticated');
SELECT hc.same('1b. a primary is refused, on a bill of their own job too', hc.hold(:luis, :d1, hc.lines(:b1, '500')), 'Not authorized to hold a check');
SELECT hc.same('1c. a primary on nothing is refused', hc.hold(:pat, :d1, hc.lines(:b1, '500')), 'Not authorized to hold a check');
SELECT hc.same('1d. an estimator is refused', hc.hold(:eve, :d1, hc.lines(:b1, '500')), 'Not authorized to hold a check');

-- ---------- 2. a deposit that cannot be held ----------
SELECT hc.same('2a. a bank row that is not there', hc.hold(:rosa, :nil, hc.lines(:b1, '500')), 'Bank row not found');
SELECT hc.same('2b. a bank row that is not a check', hc.hold(:rosa, :d4, hc.lines(:b1, '75')), 'That bank row is not a check deposit');
SELECT hc.same('2c. a deposit the bank failed', hc.hold(:rosa, :d5, hc.lines(:b1, '90')), 'The bank failed that deposit');
SELECT hc.same('2d. a check that came back', hc.hold(:rosa, :d2, hc.lines(:b1, '300')), 'That check came back');
SELECT hc.same('2e. a deposit closed in Accounts Receivable', hc.hold(:rosa, :d3, hc.lines(:b1, '40')), 'That deposit is closed in Accounts Receivable');

-- ---------- 3. lines that do not fit ----------
SELECT hc.same('3a. no lines', hc.hold(:rosa, :d1, '[]'::jsonb), 'Say which bills the check is for');
SELECT hc.same('3b. lines that are not a list', hc.hold(:rosa, :d1, '{}'::jsonb), 'Say which bills the check is for');
SELECT hc.same('3c. a bill that is not there', hc.hold(:rosa, :d1, hc.lines(:nil, '10')), 'Bill not found');
SELECT hc.same('3d. a bill that is paid', hc.hold(:rosa, :d1, hc.lines(:b4, '10')), 'A check is held for a bill that is sent and open');
SELECT hc.same('3e. more than the bill has open, with a payment on it', hc.hold(:rosa, :d1, hc.lines(:b3, '400.01')), 'A line is more than its bill has open');
SELECT hc.same('3f. the same bill twice', hc.hold(:rosa, :d1, hc.lines(:b1, '100', :b1, '100')), 'The same bill is listed twice');
SELECT hc.same('3g. a line with no amount', hc.hold(:rosa, :d1, hc.lines(:b1, '0')), 'Each line needs an amount');
SELECT hc.same('3h. lines that come to more than the check', hc.hold(:rosa, :d7, hc.lines(:b1, '260')), 'The lines come to more than the check');
SELECT hc.same('3i. lines that come to more than the deposit has left', hc.hold(:rosa, :d8, hc.lines(:b3, '260')), 'The lines come to more than the check');
SELECT hc.same('3j. every refusal wrote nothing', (SELECT count(*) FROM public.held_checks)::text || ' checks', '0 checks');

-- ---------- 4. a hold, and what it leaves alone ----------
SELECT hc.same('4a. the assistant holds the check for two bills, with a hundred left', hc.hold(:rosa, :d1, hc.lines(:b1, '500', :b2, '400')), 'ok');
SELECT hc.same('4b. the check is the bank''s: its number, amount, payer and days, each read as the company''s day',
  (SELECT check_number || ' · ' || check_amount || ' · ' || payer_name || ' · deposited ' || deposited_on || ' · clears ' || bank_day || ' · held by ' || held_by
       || ' · ' || CASE WHEN ended_at IS NULL THEN 'live' ELSE 'ended' END
   FROM public.held_checks WHERE mercury_transaction_id = :d1),
  '1184 · 1000.00 · Dana Whitfield · deposited 2026-11-30 · clears 2026-12-08 · held by 00000000-0000-0000-0000-000004370a01 · live');
SELECT hc.same('4c. its lines, each with its job',
  (SELECT string_agg(right(l.invoice_id::text, 3) || ' on ' || right(l.job_id::text, 3) || ' ' || l.amount, ' · ' ORDER BY l.invoice_id)
   FROM public.held_check_lines l),
  '101 on f01 500.00 · 102 on f03 400.00');
SELECT hc.same('4d. nothing is counted: no payment, and no bill or job marked paid', hc.money(),
  '2 payments · bills billed billed billed paid · jobs billed billed');
SELECT hc.same('4e-training. an assistant in training mode holds nothing, on a line that would fit',
  CASE WHEN hc.hold(:tess, :d7, hc.lines(:b3, '10')) = 'ok' THEN 'held' ELSE 'held nothing' END, 'held nothing');
SELECT hc.as_user(:dee);
SELECT hc.same('4e-training. and no row is theirs', (SELECT count(*) FROM public.held_checks WHERE held_by = :tess)::text, '0');
SELECT hc.same('4e. the same deposit is not held twice', hc.hold(:cal, :d1, hc.lines(:b3, '100')), 'That check is already held');
SELECT hc.same('4f. a bill held whole has no room for another check', hc.hold(:mo, :d7, hc.lines(:b2, '0.01')), 'A line is more than its bill has open');
SELECT hc.same('4g. a deposit with money applied holds what it has left', hc.hold(:cal, :d8, hc.lines(:b3, '250')), 'ok');
SELECT hc.same('4h. and that bill''s room is what the payment and the hold leave', hc.hold(:mo, :d7, hc.lines(:b3, '150.01')), 'A line is more than its bill has open');

-- ---------- 5. who reads ----------
SELECT hc.same('5a. the assistant reads both checks and every line', hc.reads(:rosa), '2 checks · 3 lines · 2 of the two bills');
SELECT hc.same('5b. the controller', hc.reads(:cal), '2 checks · 3 lines · 2 of the two bills');
SELECT hc.same('5c. the leader', hc.reads(:mo), '2 checks · 3 lines · 2 of the two bills');
SELECT hc.same('5d. the dev', hc.reads(:dee), '2 checks · 3 lines · 2 of the two bills');
SELECT hc.same('5e. a primary reads the line on the bill of their own job, and its check', hc.reads(:luis), '1 checks · 1 lines · 1 of the two bills');
SELECT hc.same('5f. a primary on nothing reads neither', hc.reads(:pat), '0 checks · 0 lines · 0 of the two bills');
SELECT hc.same('5g. an estimator reads neither', hc.reads(:eve), '0 checks · 0 lines · 0 of the two bills');
SELECT hc.as_nobody();
SELECT hc.same('5h. nobody signed in reads neither',
  (SELECT count(*) FROM public.held_checks)::text || ' · ' || (SELECT count(*) FROM public.held_check_lines)::text, '0 · 0');

-- ---------- 6. nobody writes by hand ----------
SELECT hc.as_user(:rosa);
DO $$
DECLARE w text := '';
BEGIN
  BEGIN
    INSERT INTO public.held_checks (check_amount, held_by) VALUES (10, '00000000-0000-0000-0000-000004370a01');
    w := w || 'insert open';
  EXCEPTION WHEN insufficient_privilege THEN w := w || 'insert shut';
  END;
  BEGIN
    UPDATE public.held_checks SET check_amount = 1;
    w := w || ' · update open';
  EXCEPTION WHEN insufficient_privilege THEN w := w || ' · update shut';
  END;
  BEGIN
    DELETE FROM public.held_check_lines;
    w := w || ' · delete open';
  EXCEPTION WHEN insufficient_privilege THEN w := w || ' · delete shut';
  END;
  BEGIN
    UPDATE public.held_check_lines SET amount = 1;
    w := w || ' · line update open';
  EXCEPTION WHEN insufficient_privilege THEN w := w || ' · line update shut';
  END;
  BEGIN
    PERFORM public._held_check_deposit_refusal('00000000-0000-0000-0000-000004370e01');
    w := w || ' · the helper open';
  EXCEPTION WHEN insufficient_privilege THEN w := w || ' · the helper shut';
  END;
  PERFORM hc.same('6. the office writes neither table by hand, and does not call the helper', w,
    'insert shut · update shut · delete shut · line update shut · the helper shut');
END $$;

-- ---------- 7. Let it go ----------
SELECT hc.as_user(:pat);
SELECT hc.same('7a. a primary cannot let a check go',
  hc.ans(public.let_held_check_go((SELECT id FROM public.held_checks LIMIT 1))), 'Not authorized to let a held check go');
SELECT hc.as_user(:cal);
SELECT hc.same('7b. a hold that is not there', hc.ans(public.let_held_check_go(:nil)), 'Held check not found');
SELECT id AS first_hold FROM public.held_checks WHERE mercury_transaction_id = :d1 \gset
SELECT hc.same('7c. the controller lets the first check go',
  (SELECT (j->>'ok') || ' changed ' || (j->>'changed') FROM (SELECT public.let_held_check_go(:'first_hold'::uuid, '  it is for another job  ') j) x), 'true changed true');
SELECT hc.same('7d. pressed twice it changes nothing',
  (SELECT (j->>'ok') || ' changed ' || (j->>'changed') || ' ' || (j->>'end_reason') FROM (SELECT public.let_held_check_go(:'first_hold'::uuid) j) x), 'true changed false let_go');
SELECT hc.same('7e. the hold keeps who, why and the note, and its lines',
  (SELECT h.end_reason || ' by ' || h.ended_by || ' · ' || h.end_note || ' · ' || (SELECT count(*) FROM public.held_check_lines l WHERE l.held_check_id = h.id) || ' lines'
   FROM public.held_checks h WHERE h.id = :'first_hold'::uuid),
  'let_go by 00000000-0000-0000-0000-000004370a02 · it is for another job · 2 lines');
SELECT hc.same('7f. the deposit can be held again, and its bills have their room back', hc.hold(:mo, :d1, hc.lines(:b2, '400', :b1, '500', :b3, '100')), 'ok');
SELECT hc.same('7g. letting go moved no money', hc.money(), '2 payments · bills billed billed billed paid · jobs billed billed');

-- ---------- 8. a check in the drawer ----------
SELECT hc.same('8a. a drawer check with no number', hc.hold(:dee, NULL, hc.lines(:b3, '50'), jsonb_build_object('amount', 300)), 'The check needs its number');
SELECT hc.same('8b. a drawer check with no amount', hc.hold(:dee, NULL, hc.lines(:b3, '50'), jsonb_build_object('check_number', '2207')), 'The check needs an amount');
SELECT hc.same('8c. neither a bank row nor a check', hc.hold(:dee, NULL, hc.lines(:b3, '50')), 'Name the bank row, or say what the check is');
SELECT hc.same('8d. a day that is not a day', hc.hold(:dee, NULL, hc.lines(:b3, '50'), jsonb_build_object('amount', 300, 'check_number', '2207', 'received_on', 'soon')), 'The check''s amount or its day could not be read');
SELECT hc.same('8e. the dev holds a check in the drawer', hc.hold(:dee, NULL, hc.lines(:b3, '50'),
  jsonb_build_object('amount', 300, 'check_number', ' 2207 ', 'payer_name', 'Dana Whitfield', 'received_on', '2026-12-01')), 'ok');
SELECT id AS drawer_hold FROM public.held_checks WHERE mercury_transaction_id IS NULL AND ended_at IS NULL \gset
SELECT hc.same('8f. it has no bank row and no bank day',
  (SELECT check_number || ' · ' || check_amount || ' · received ' || received_on || ' · bank row ' || coalesce(mercury_transaction_id::text, 'none') || ' · clears ' || coalesce(bank_day::text, 'no day')
   FROM public.held_checks WHERE id = :'drawer_hold'::uuid),
  '2207 · 300.00 · received 2026-12-01 · bank row none · clears no day');

-- ---------- 9. the drawer check takes its deposit ----------
SELECT hc.as_user(:luis);
SELECT hc.same('9a. a primary cannot pair', hc.ans(public.pair_held_check(:'drawer_hold'::uuid, :d6)), 'Not authorized to pair a held check');
SELECT hc.as_user(:rosa);
SELECT hc.same('9b. a deposit of another amount', hc.ans(public.pair_held_check(:'drawer_hold'::uuid, :d7)), 'That deposit is not the check''s amount');
SELECT hc.same('9c. a deposit another check holds', hc.ans(public.pair_held_check(:'drawer_hold'::uuid, :d1)), 'That check is already held');
SELECT hc.same('9d. a check that came back', hc.ans(public.pair_held_check(:'drawer_hold'::uuid, :d2)), 'That check came back');
SELECT hc.same('9e. a hold that has ended', hc.ans(public.pair_held_check(:'first_hold'::uuid, :d6)), 'That hold has ended');
SELECT hc.same('9f. a hold that has its bank row', hc.ans(public.pair_held_check((SELECT id FROM public.held_checks WHERE mercury_transaction_id = :d8), :d6)), 'That check already has its bank row');
SELECT hc.same('9g. the assistant pairs it with its deposit',
  (SELECT (j->>'ok') || ' changed ' || (j->>'changed') FROM (SELECT public.pair_held_check(:'drawer_hold'::uuid, :d6) j) x), 'true changed true');
SELECT hc.same('9h. pressed twice it changes nothing',
  (SELECT (j->>'ok') || ' changed ' || (j->>'changed') FROM (SELECT public.pair_held_check(:'drawer_hold'::uuid, :d6) j) x), 'true changed false');
SELECT hc.same('9i. the hold takes the bank''s number and days, and keeps the day the paper came',
  (SELECT check_number || ' · deposited ' || deposited_on || ' · clears ' || coalesce(bank_day::text, 'no day') || ' · received ' || received_on
   FROM public.held_checks WHERE id = :'drawer_hold'::uuid),
  '2208 · deposited 2026-12-02 · clears no day · received 2026-12-01');

-- ---------- 10. one live hold a deposit, by the table's own rule ----------
RESET ROLE;
SELECT hc.as_user(:dee);
DO $$
DECLARE w text;
BEGIN
  BEGIN
    INSERT INTO public.held_checks (mercury_transaction_id, check_amount, held_by)
    VALUES ('00000000-0000-0000-0000-000004370e01', 1000, '00000000-0000-0000-0000-000004370a04');
    w := 'a second live hold went in';
  EXCEPTION WHEN unique_violation THEN w := 'refused';
  END;
  PERFORM hc.same('10a. a second live hold on one deposit is refused by the table itself', w, 'refused');
  BEGIN
    INSERT INTO public.held_checks (mercury_transaction_id, check_amount, held_by, ended_at)
    VALUES ('00000000-0000-0000-0000-000004370e01', 1000, '00000000-0000-0000-0000-000004370a04', now());
    w := 'an end with no reason went in';
  EXCEPTION WHEN check_violation THEN w := 'refused';
  END;
  PERFORM hc.same('10b. an end with no reason is refused by the table itself', w, 'refused');
END $$;

SELECT hc.same('11. at the end: three live holds, one let go, and the money as seeded',
  (SELECT count(*) FILTER (WHERE ended_at IS NULL) || ' live · ' || count(*) FILTER (WHERE end_reason = 'let_go') || ' let go' FROM public.held_checks) || ' · ' || hc.money(),
  '3 live · 1 let go · 2 payments · bills billed billed billed paid · jobs billed billed');

DO $$ BEGIN RAISE NOTICE 'held_check PASSED'; END $$;
ROLLBACK;
