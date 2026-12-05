-- A held check is counted when the bank makes it good (punch list #437, piece 3, migration *_held_check_count).
-- Every name, job, check number and amount here is made up.
--
-- Rosa the assistant, Cal the controller, Mo the leader and Dee the dev. One job a check, each with its bills.
--   K1  three bills. Posted, its day ahead: nothing counted. Then its day comes with no change at the bank, and the
--       daily run counts three payments dated that day.
--   K2  two bills, one paid another way first: that line is left held with its reason, the other is counted.
--   K3  fails after posting and before its day: the hold ends as came back, with no payment.
--   K4  the bank could not read it: back in the drawer with its hold. It is paired with a new deposit, K4b, which the
--       bank posts after its named day: counted the day it posts, through the trigger on the bank's row.
--   K5  already cleared when it is held: counted as the hold is saved, dated the bank's day.
--   K6  Count it now, by a leader with a typed reason. An assistant is refused.
--   K7  money applied from the deposit another way: the line is left held, and nothing is counted twice.
--   a drawer check, counted now by the controller: a payment with no bank row.
-- Everything rolls back. Raises on the first failed assertion; ends with "held_check PASSED". See
-- scripts/pgtest-held-check.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-000004371a01', 'rosa@heldcount.test'),
  ('00000000-0000-0000-0000-000004371a02', 'cal@heldcount.test'),
  ('00000000-0000-0000-0000-000004371a03', 'mo@heldcount.test'),
  ('00000000-0000-0000-0000-000004371a04', 'dee@heldcount.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin) VALUES
  ('00000000-0000-0000-0000-000004371a01', 'rosa@heldcount.test', 'Count Rosa', 'assistant', false, false),
  ('00000000-0000-0000-0000-000004371a02', 'cal@heldcount.test', 'Count Cal', 'controller', false, false),
  ('00000000-0000-0000-0000-000004371a03', 'mo@heldcount.test', 'Count Mo', 'master_technician', false, false),
  ('00000000-0000-0000-0000-000004371a04', 'dee@heldcount.test', 'Count Dee', 'dev', false, false)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;

INSERT INTO public.service_types (id, name) VALUES ('00000000-0000-0000-0000-000004371b01', 'Held Count Plumbing');
INSERT INTO public.customers (id, master_user_id, name) VALUES ('00000000-0000-0000-0000-000004371c01', '00000000-0000-0000-0000-000004371a03', 'Dana Whitfield');
-- One job a check: f01 … f08, each billed for exactly what its bills come to.
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, hcp_number, job_name, customer_name, customer_id, bill_to_party, revenue, payments_made, status)
SELECT ('00000000-0000-0000-0000-000004371f0' || n)::uuid, '00000000-0000-0000-0000-000004371a03', '00000000-0000-0000-0000-000004371b01',
       '4371' || n, 'Held count job ' || n, 'Dana Whitfield', '00000000-0000-0000-0000-000004371c01', 'customer', rev, 0, 'billed'
FROM (VALUES (1, 900), (2, 700), (3, 400), (4, 250), (5, 150), (6, 100), (7, 300), (8, 80)) v(n, rev);
INSERT INTO public.jobs_ledger_invoices (id, job_id, sequence_order, status, amount) VALUES
  ('00000000-0000-0000-0000-000004371101', '00000000-0000-0000-0000-000004371f01', 0, 'billed', 300),
  ('00000000-0000-0000-0000-000004371102', '00000000-0000-0000-0000-000004371f01', 1, 'billed', 300),
  ('00000000-0000-0000-0000-000004371103', '00000000-0000-0000-0000-000004371f01', 2, 'billed', 300),
  ('00000000-0000-0000-0000-000004371201', '00000000-0000-0000-0000-000004371f02', 0, 'billed', 200),
  ('00000000-0000-0000-0000-000004371202', '00000000-0000-0000-0000-000004371f02', 1, 'billed', 500),
  ('00000000-0000-0000-0000-000004371301', '00000000-0000-0000-0000-000004371f03', 0, 'billed', 400),
  ('00000000-0000-0000-0000-000004371401', '00000000-0000-0000-0000-000004371f04', 0, 'billed', 250),
  ('00000000-0000-0000-0000-000004371501', '00000000-0000-0000-0000-000004371f05', 0, 'billed', 150),
  ('00000000-0000-0000-0000-000004371601', '00000000-0000-0000-0000-000004371f06', 0, 'billed', 100),
  ('00000000-0000-0000-0000-000004371701', '00000000-0000-0000-0000-000004371f07', 0, 'billed', 300),
  ('00000000-0000-0000-0000-000004371801', '00000000-0000-0000-0000-000004371f08', 0, 'billed', 80);
-- The bank's rows. "Ahead" is three days from now and "come" is yesterday, each as the bank writes an instant.
INSERT INTO public.mercury_transactions (id, mercury_account_id, mercury_id, amount, created_at, posted_at, status, kind, counterparty_name, raw) VALUES
  ('00000000-0000-0000-0000-000004371e01', '00000000-0000-0000-0000-000004371e0a', '00000000-0000-0000-0000-000004371e11', 900, now() - interval '10 days', now() - interval '8 days', 'sent', 'checkDeposit', 'Dana Whitfield',
     jsonb_build_object('checkNumber', '3001', 'estimatedDeliveryDate', to_char(now() + interval '3 days', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))),
  ('00000000-0000-0000-0000-000004371e02', '00000000-0000-0000-0000-000004371e0a', '00000000-0000-0000-0000-000004371e12', 700, now() - interval '10 days', now() - interval '8 days', 'sent', 'checkDeposit', 'Dana Whitfield',
     jsonb_build_object('checkNumber', '3002', 'estimatedDeliveryDate', to_char(now() + interval '3 days', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))),
  ('00000000-0000-0000-0000-000004371e03', '00000000-0000-0000-0000-000004371e0a', '00000000-0000-0000-0000-000004371e13', 400, now() - interval '5 days', now() - interval '3 days', 'sent', 'checkDeposit', 'Dana Whitfield',
     jsonb_build_object('checkNumber', '3003', 'estimatedDeliveryDate', to_char(now() + interval '3 days', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))),
  ('00000000-0000-0000-0000-000004371e04', '00000000-0000-0000-0000-000004371e0a', '00000000-0000-0000-0000-000004371e14', 250, now() - interval '1 day', NULL, 'pending', 'checkDeposit', 'Dana Whitfield',
     jsonb_build_object('checkNumber', '3004')),
  ('00000000-0000-0000-0000-000004371e4b', '00000000-0000-0000-0000-000004371e0a', '00000000-0000-0000-0000-000004371e1b', 250, now() - interval '9 days', NULL, 'pending', 'checkDeposit', 'Dana Whitfield',
     jsonb_build_object('checkNumber', '3004', 'estimatedDeliveryDate', to_char(now() - interval '2 days', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))),
  ('00000000-0000-0000-0000-000004371e05', '00000000-0000-0000-0000-000004371e0a', '00000000-0000-0000-0000-000004371e15', 150, now() - interval '10 days', now() - interval '9 days', 'sent', 'checkDeposit', 'Dana Whitfield',
     jsonb_build_object('checkNumber', '3005', 'estimatedDeliveryDate', to_char(now() - interval '2 days', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))),
  ('00000000-0000-0000-0000-000004371e06', '00000000-0000-0000-0000-000004371e0a', '00000000-0000-0000-0000-000004371e16', 100, now() - interval '1 day', NULL, 'pending', 'checkDeposit', 'Dana Whitfield',
     jsonb_build_object('checkNumber', '3006')),
  ('00000000-0000-0000-0000-000004371e07', '00000000-0000-0000-0000-000004371e0a', '00000000-0000-0000-0000-000004371e17', 300, now() - interval '10 days', now() - interval '8 days', 'sent', 'checkDeposit', 'Dana Whitfield',
     jsonb_build_object('checkNumber', '3007', 'estimatedDeliveryDate', to_char(now() + interval '3 days', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')));

CREATE SCHEMA hcc;
CREATE FUNCTION hcc.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION hcc.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
CREATE FUNCTION hcc.as_nobody() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', '{}', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
END $$;
CREATE FUNCTION hcc.lines(VARIADIC p text[]) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_agg(jsonb_build_object('invoice_id', p[i], 'amount', p[i + 1]::numeric) ORDER BY i)
  FROM generate_series(1, array_length(p, 1), 2) i
$$;
-- A hold by Rosa, answered in a word.
CREATE FUNCTION hcc.hold(p_deposit uuid, p_lines jsonb, p_check jsonb DEFAULT NULL) RETURNS text LANGUAGE plpgsql AS $$
DECLARE j jsonb;
BEGIN
  PERFORM hcc.as_user('00000000-0000-0000-0000-000004371a01');
  j := public.hold_check_for_bills(p_deposit, p_lines, p_check);
  RETURN coalesce(j->>'error', 'ok');
END $$;
-- The hold on a deposit, and one job's money, each in a line. Days are told against today in the company's calendar.
CREATE FUNCTION hcc.day(d date) RETURNS text LANGUAGE sql AS $$
  SELECT CASE WHEN d IS NULL THEN 'no day' WHEN d = public.app_today() THEN 'today'
              WHEN d < public.app_today() THEN (public.app_today() - d) || ' days ago' ELSE 'in ' || (d - public.app_today()) || ' days' END
$$;
CREATE FUNCTION hcc.hold_of(p_hold uuid) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(h.end_reason, 'live') || ' · counted ' || hcc.day(h.counted_on)
      || ' · by ' || coalesce(right(h.ended_by::text, 3), 'nobody')
      || ' · lines ' || (SELECT string_agg(CASE WHEN l.counted_at IS NOT NULL THEN 'counted' ELSE coalesce(l.left_reason, 'held') END, ', ' ORDER BY l.invoice_id)
                         FROM public.held_check_lines l WHERE l.held_check_id = h.id)
  FROM public.held_checks h WHERE h.id = p_hold
$$;
CREATE FUNCTION hcc.money(p_job uuid) RETURNS text LANGUAGE sql AS $$
  SELECT 'job ' || j.status || ' · bills ' || (SELECT string_agg(i.status, ' ' ORDER BY i.id) FROM public.jobs_ledger_invoices i WHERE i.job_id = j.id)
      || ' · payments ' || coalesce((SELECT string_agg(p.amount::numeric(12,2) || ' ' || hcc.day(p.paid_on) || ' ' || coalesce(p.payment_type, 'no type')
              || CASE WHEN p.mercury_transaction_id IS NULL THEN ' no bank row' ELSE ' bank ' || right(p.mercury_transaction_id::text, 3) END
              || ' by ' || coalesce(right(p.created_by::text, 3), 'nobody'), ', ' ORDER BY p.invoice_id, p.amount)
            FROM public.jobs_ledger_payments p WHERE p.job_id = j.id), 'none')
  FROM public.jobs_ledger j WHERE j.id = p_job
$$;
CREATE FUNCTION hcc.run(j jsonb) RETURNS text LANGUAGE sql AS $$
  SELECT CASE WHEN (j->>'ok')::boolean THEN 'counted ' || (j->>'counted') || ' · payments ' || (j->>'payments') || ' · left ' || (j->>'left')
           || ' · came back ' || (j->>'came_back') || ' · unread ' || (j->>'unread') || ' · failed ' || (j->>'failed')
         ELSE coalesce(j->>'reason', j->>'error', 'nothing') END
$$;
GRANT USAGE ON SCHEMA hcc TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA hcc TO authenticated;

\set rosa '''00000000-0000-0000-0000-000004371a01'''
\set cal  '''00000000-0000-0000-0000-000004371a02'''
\set mo   '''00000000-0000-0000-0000-000004371a03'''
\set dee  '''00000000-0000-0000-0000-000004371a04'''
\set j1 '''00000000-0000-0000-0000-000004371f01'''
\set j2 '''00000000-0000-0000-0000-000004371f02'''
\set j3 '''00000000-0000-0000-0000-000004371f03'''
\set j4 '''00000000-0000-0000-0000-000004371f04'''
\set j5 '''00000000-0000-0000-0000-000004371f05'''
\set j6 '''00000000-0000-0000-0000-000004371f06'''
\set j7 '''00000000-0000-0000-0000-000004371f07'''
\set j8 '''00000000-0000-0000-0000-000004371f08'''
\set k1 '''00000000-0000-0000-0000-000004371e01'''
\set k2 '''00000000-0000-0000-0000-000004371e02'''
\set k3 '''00000000-0000-0000-0000-000004371e03'''
\set k4 '''00000000-0000-0000-0000-000004371e04'''
\set k4b '''00000000-0000-0000-0000-000004371e4b'''
\set k5 '''00000000-0000-0000-0000-000004371e05'''
\set k6 '''00000000-0000-0000-0000-000004371e06'''
\set k7 '''00000000-0000-0000-0000-000004371e07'''

-- ---------- 1. held, posted, the day still ahead: nothing is counted ----------
SELECT hcc.same('1a. four checks are held', concat_ws(' ',
  hcc.hold(:k1, hcc.lines('00000000-0000-0000-0000-000004371101', '300', '00000000-0000-0000-0000-000004371102', '300', '00000000-0000-0000-0000-000004371103', '300')),
  hcc.hold(:k2, hcc.lines('00000000-0000-0000-0000-000004371201', '200', '00000000-0000-0000-0000-000004371202', '500')),
  hcc.hold(:k3, hcc.lines('00000000-0000-0000-0000-000004371301', '400')),
  hcc.hold(:k4, hcc.lines('00000000-0000-0000-0000-000004371401', '250')),
  hcc.hold(:k7, hcc.lines('00000000-0000-0000-0000-000004371701', '300'))), 'ok ok ok ok ok');
SELECT id AS h1 FROM public.held_checks WHERE mercury_transaction_id = :k1 \gset
SELECT id AS h2 FROM public.held_checks WHERE mercury_transaction_id = :k2 \gset
SELECT id AS h3 FROM public.held_checks WHERE mercury_transaction_id = :k3 \gset
SELECT id AS h4 FROM public.held_checks WHERE mercury_transaction_id = :k4 \gset
SELECT id AS h7 FROM public.held_checks WHERE mercury_transaction_id = :k7 \gset
-- What a saved hold queues is run here, as it runs when a press's own transaction ends.
SET CONSTRAINTS ALL IMMEDIATE;
SET CONSTRAINTS ALL DEFERRED;
SELECT hcc.same('1b. a hold on a posted check whose day is ahead counts nothing as it is saved', hcc.hold_of(:'h1'), 'live · counted no day · by nobody · lines held, held, held');
SELECT hcc.as_user(:rosa);
SELECT hcc.same('1c. the daily run is not an assistant''s to press', hcc.run(public.count_held_checks()), 'The daily count runs by itself');
SELECT hcc.as_nobody();
SELECT hcc.same('1d. the daily run, with nobody signed in, counts nothing while the day is ahead', hcc.run(public.count_held_checks()),
  'counted 0 · payments 0 · left 0 · came back 0 · unread 0 · failed 0');
SELECT hcc.same('1e. the job is as it was', hcc.money(:j1), 'job billed · bills billed billed billed · payments none');

-- ---------- 2. the day comes, with no change at the bank ----------
-- One bill of K2 is paid another way first, and a hundred of K7 is applied another way.
SELECT hcc.as_user(:dee);
INSERT INTO public.jobs_ledger_payments (job_id, invoice_id, amount, paid_on, payment_type, created_by)
  VALUES (:j2, '00000000-0000-0000-0000-000004371201', 200, public.app_today(), 'Cash', :dee);
UPDATE public.jobs_ledger_invoices SET status = 'paid' WHERE id = '00000000-0000-0000-0000-000004371201';
INSERT INTO public.jobs_ledger_payments (job_id, amount, paid_on, payment_type, mercury_transaction_id, created_by)
  VALUES (:j8, 100, public.app_today(), 'Check', :k7, :dee);
-- The day arrives by the calendar, which a bed cannot turn. So the bank's named day is moved to today with the
-- trigger on the bank's row held off, and the rows are then as they would be on the morning of the day.
ALTER TABLE public.mercury_transactions DISABLE TRIGGER mercury_transactions_count_held_check;
UPDATE public.mercury_transactions
   SET raw = jsonb_set(raw, '{estimatedDeliveryDate}', to_jsonb(to_char(now(), 'YYYY-MM-DD"T"HH24:MI:SS"Z"')))
 WHERE id IN (:k1, :k2, :k7);
ALTER TABLE public.mercury_transactions ENABLE TRIGGER mercury_transactions_count_held_check;
SELECT hcc.same('2a. held, posted and the day come, and still nothing is counted until the run', hcc.hold_of(:'h1'), 'live · counted no day · by nobody · lines held, held, held');
SELECT hcc.as_nobody();
SELECT hcc.same('2b. the daily run counts the two checks whose day has come, and leaves two lines', hcc.run(public.count_held_checks()),
  'counted 2 · payments 4 · left 2 · came back 0 · unread 0 · failed 0');
SELECT hcc.as_user(:dee);
SELECT hcc.same('2c. three payments dated the day, tied to the deposit, in the name of who held it, and the bills and the job paid', hcc.money(:j1),
  'job paid · bills paid paid paid · payments 300.00 today Check bank e01 by a01, 300.00 today Check bank e01 by a01, 300.00 today Check bank e01 by a01');
SELECT hcc.same('2d. the hold ended as counted, by nobody', hcc.hold_of(:'h1'), 'counted · counted today · by nobody · lines counted, counted, counted');
SELECT hcc.same('2e. the payment carries the bank''s own id as its reference, as the apply writes it',
  (SELECT string_agg(DISTINCT reference_number, ',') FROM public.jobs_ledger_payments WHERE job_id = :j1), '00000000-0000-0000-0000-000004371e11');
SELECT hcc.same('2f. a line whose bill was paid another way is left held with its reason, and the other is counted', hcc.hold_of(:'h2'),
  'live · counted today · by nobody · lines The bill is no longer open, counted');
SELECT hcc.same('2g. and its bill is not paid twice', hcc.money(:j2),
  'job paid · bills paid paid · payments 200.00 today Cash no bank row by a04, 500.00 today Check bank e02 by a01');
SELECT hcc.same('2h. a deposit applied another way leaves its line held, and nothing is counted twice', hcc.hold_of(:'h7') || ' | ' || hcc.money(:j7),
  'live · counted no day · by nobody · lines The check has less left than this line | job billed · bills billed · payments none');
SELECT hcc.as_nobody();
SELECT hcc.same('2i. the run again changes nothing', hcc.run(public.count_held_checks()),
  'counted 0 · payments 0 · left 2 · came back 0 · unread 0 · failed 0');

-- ---------- 3. it fails after posting and before its day ----------
SELECT hcc.as_nobody();
UPDATE public.mercury_transactions SET status = 'failed', raw = raw || jsonb_build_object('reasonForFailure', 'Insufficient funds') WHERE id = :k3;
SELECT hcc.as_user(:dee);
SELECT hcc.same('3a. the hold ends as came back the moment the bank says so, with the bank''s reason',
  hcc.hold_of(:'h3') || ' · ' || (SELECT end_note FROM public.held_checks WHERE id = :'h3'), 'came_back · counted no day · by nobody · lines held · Insufficient funds');
SELECT hcc.same('3b. and no payment was made', hcc.money(:j3), 'job billed · bills billed · payments none');

-- ---------- 4. the bank could not read it ----------
SELECT hcc.as_nobody();
UPDATE public.mercury_transactions SET status = 'failed' WHERE id = :k4;
SELECT hcc.as_user(:dee);
SELECT hcc.same('4a. the check is back in the drawer with its hold, and the row keeps which deposit failed',
  (SELECT coalesce(end_reason, 'live') || ' · bank row ' || coalesce(mercury_transaction_id::text, 'none') || ' · unread ' || (unread_at IS NOT NULL)::text || ' · failed deposit ' || right(unread_mercury_transaction_id::text, 3)
   FROM public.held_checks WHERE id = :'h4'), 'live · bank row none · unread true · failed deposit e04');
SELECT hcc.as_user(:rosa);
SELECT hcc.same('4b. it is paired with the new deposit', (public.pair_held_check(:'h4', :k4b)->>'changed'), 'true');
SET CONSTRAINTS ALL IMMEDIATE;
SET CONSTRAINTS ALL DEFERRED;
SELECT hcc.same('4c. which is not posted, so nothing is counted', hcc.money(:j4), 'job billed · bills billed · payments none');
-- The bank posts it now, after the day it named.
SELECT hcc.as_nobody();
UPDATE public.mercury_transactions SET posted_at = now(), status = 'sent' WHERE id = :k4b;
SELECT hcc.as_user(:dee);
SELECT hcc.same('4d. a check the bank posts after its day is counted the day it posts, through the bank''s row', hcc.money(:j4),
  'job paid · bills paid · payments 250.00 today Check bank e4b by a01');
SELECT hcc.same('4e. and its hold ended as counted', hcc.hold_of(:'h4'), 'counted · counted today · by nobody · lines counted');

-- ---------- 5. held after it has already cleared ----------
SELECT hcc.same('5a. a check that cleared two days ago is held', hcc.hold(:k5, hcc.lines('00000000-0000-0000-0000-000004371501', '150')), 'ok');
SET CONSTRAINTS ALL IMMEDIATE;
SET CONSTRAINTS ALL DEFERRED;
SELECT hcc.as_user(:dee);
SELECT hcc.same('5b. it is counted as the hold is saved, dated the bank''s day', hcc.money(:j5),
  'job paid · bills paid · payments 150.00 2 days ago Check bank e05 by a01');

-- ---------- 6. Count it now ----------
-- From here the presses run as a signed-in person does, under the role the app's calls carry.
SET LOCAL ROLE authenticated;
SELECT hcc.same('6a. a check still pending is held', hcc.hold(:k6, hcc.lines('00000000-0000-0000-0000-000004371601', '100')), 'ok');
SELECT id AS h6 FROM public.held_checks WHERE mercury_transaction_id = :k6 \gset
SET CONSTRAINTS ALL IMMEDIATE;
SET CONSTRAINTS ALL DEFERRED;
SELECT hcc.as_user(:rosa);
SELECT hcc.same('6b. an assistant cannot count it now', public.count_held_check_now(:'h6', 'a cashier''s check')->>'error',
  'Only a leader, a controller or a dev counts a check before the bank clears it');
SELECT hcc.as_user(:mo);
SELECT hcc.same('6c. a leader with no reason is refused', public.count_held_check_now(:'h6', '   ')->>'error', 'Say why the check is counted now');
SELECT hcc.same('6d. a hold that has ended is refused', public.count_held_check_now(:'h3', 'a cashier''s check')->>'error', 'That hold has ended');
SELECT hcc.same('6e. a leader counts it now, with a reason',
  (SELECT (j->>'ok') || ' payments ' || (j->>'payments') || ' left ' || (j->>'left') FROM (SELECT public.count_held_check_now(:'h6', 'a cashier''s check') j) x), 'true payments 1 left 0');
SELECT hcc.as_user(:dee);
SELECT hcc.same('6f. the payment is dated today, in the leader''s name, and carries no typed note',
  hcc.money(:j6) || ' · note ' || coalesce((SELECT note FROM public.jobs_ledger_payments WHERE job_id = :j6), 'none'),
  'job paid · bills paid · payments 100.00 today Check bank e06 by a03 · note none');
SELECT hcc.same('6g. the hold keeps who and why',
  hcc.hold_of(:'h6') || ' · ' || (SELECT end_note FROM public.held_checks WHERE id = :'h6'), 'counted · counted today · by a03 · lines counted · a cashier''s check');
SELECT hcc.same('6h. a drawer check is held', hcc.hold(NULL, hcc.lines('00000000-0000-0000-0000-000004371801', '80'), jsonb_build_object('amount', 80, 'check_number', '3008')), 'ok');
SELECT id AS h8 FROM public.held_checks WHERE check_number = '3008' \gset
SELECT hcc.as_user(:cal);
SELECT hcc.same('6i. the controller counts it now',
  (SELECT (j->>'ok') || ' payments ' || (j->>'payments') FROM (SELECT public.count_held_check_now(:'h8', 'the payer is always good') j) x), 'true payments 1');
SELECT hcc.as_user(:dee);
-- J8 also carries the hundred of K7 that was applied to it another way in section 2.
SELECT hcc.same('6j. a payment with no bank row, in the controller''s name', hcc.money(:j8),
  'job paid · bills paid · payments 80.00 today Check no bank row by a02, 100.00 today Check bank e07 by a04');

-- ---------- 7. the doors ----------
SELECT hcc.as_user(:rosa);
DO $$
DECLARE w text := '';
BEGIN
  BEGIN
    PERFORM public._run_held_check_count(NULL);
    w := w || 'the run open';
  EXCEPTION WHEN insufficient_privilege THEN w := w || 'the run shut';
  END;
  BEGIN
    PERFORM public._count_held_check_lines('00000000-0000-0000-0000-000000000000', current_date, NULL, NULL);
    w := w || ' · the lines open';
  EXCEPTION WHEN insufficient_privilege THEN w := w || ' · the lines shut';
  END;
  PERFORM hcc.same('7a. nobody signed in as the office calls the run or the count of a hold''s lines by hand', w, 'the run shut · the lines shut');
END $$;
RESET ROLE;
SELECT hcc.same('7b. one daily job, under its own name',
  (SELECT count(*) || ' · ' || min(schedule) FROM cron.job WHERE jobname = 'count-held-checks'), '1 · 20 12 * * *');

DO $$ BEGIN RAISE NOTICE 'held_check PASSED'; END $$;
ROLLBACK;
