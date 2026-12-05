SET lock_timeout = '3s';

-- A held check: its tables, and the three presses that write them (punch list #437, piece 3, the first half).
--
-- Today a paper check typed on a bill counts the moment it is saved. Card #437 holds a check for its bills from the
-- day it comes and counts it only once the bank has made it good. This migration is the record of a hold and nothing
-- else: the table of held checks, the table of the bills each is held for, and the functions that make a hold, let
-- one go and give a check in the drawer its bank row.
--
-- It is additive whole. No table, policy, trigger or function that exists is changed, and no screen calls these yet.
-- Nothing here counts a check: no payment is written, no bill or job is marked paid, and nothing reads a hold to
-- decide whether a bill is chased, a lien is released or a deposit is offered in Accounts Receivable. The count (a
-- trigger on the bank's table, a daily run, payments written) is a migration of its own.
--
-- held_checks: one row a check. A check at the bank names its bank row (mercury_transactions). A check in the drawer
-- has none yet and carries what the office typed. The check's number, the day the bank shows the deposit and the day
-- the bank names are copied off the bank's row when the hold is made, so a person who reads a bill and not the bank
-- can still read which check holds it and when it clears. A hold ends once, with its reason: counted, let go, or the
-- check came back. A check the bank could not read does not end its hold: it goes back in the drawer, and the row
-- keeps which deposit failed.
--
-- held_check_lines: one row a bill the check is held for, with the amount. When the check is counted a line keeps the
-- payment it made, or the reason it was left held.
--
-- Who reads: a line is read by whoever reads its bill, by the bill table's own rules, and a check by the office and by
-- whoever reads one of its lines. Nobody writes either table by hand. The three functions are the office's four: a
-- dev, a leader, an assistant and a controller, as Accounts Receivable's apply is.
--
-- Safe to run twice.

-- ---------- the tables ----------

CREATE TABLE IF NOT EXISTS public.held_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- The bank's row for the deposit. Null while the check is in the drawer.
  mercury_transaction_id uuid REFERENCES public.mercury_transactions(id) ON DELETE SET NULL,
  check_number text CHECK (check_number IS NULL OR length(check_number) <= 60),
  check_amount numeric(12, 2) NOT NULL CHECK (check_amount > 0),
  payer_name text CHECK (payer_name IS NULL OR length(payer_name) <= 200),
  -- The day the paper came, when the office said. The company's calendar.
  received_on date,
  -- Copied off the bank's row: the day the bank shows the deposit, and the day the bank names for it to clear.
  deposited_on date,
  bank_day date,
  held_by uuid NOT NULL REFERENCES public.users(id),
  held_at timestamptz NOT NULL DEFAULT now(),
  -- The bank could not read the check: when, and which deposit failed. The hold stands, back in the drawer.
  unread_at timestamptz,
  unread_mercury_transaction_id uuid REFERENCES public.mercury_transactions(id) ON DELETE SET NULL,
  -- The day its payments are dated, once counted.
  counted_on date,
  -- The end, once: when, why, and who when a person ended it. The bank's own answer ends a hold with nobody named.
  ended_at timestamptz,
  ended_by uuid REFERENCES public.users(id),
  end_reason text CHECK (end_reason IN ('counted', 'let_go', 'came_back')),
  end_note text CHECK (end_note IS NULL OR length(end_note) <= 500),
  CONSTRAINT held_checks_end_pair CHECK ((ended_at IS NULL) = (end_reason IS NULL))
);

COMMENT ON TABLE public.held_checks IS
  'A held check (punch list #437, piece 3): a check recorded the day it comes and counted only when the bank makes it good. One row a check, with its bank row (null while in the drawer), what the bank says of it as copied when held, who held it, and its one end: counted, let_go or came_back. Written only by hold_check_for_bills, let_held_check_go and pair_held_check. Read by the office and by whoever reads one of its lines.';

CREATE TABLE IF NOT EXISTS public.held_check_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  held_check_id uuid NOT NULL REFERENCES public.held_checks(id) ON DELETE CASCADE,
  job_id uuid NOT NULL REFERENCES public.jobs_ledger(id) ON DELETE CASCADE,
  -- A deleted bill takes its line with it: there is no bill left to hold a check for.
  invoice_id uuid NOT NULL REFERENCES public.jobs_ledger_invoices(id) ON DELETE CASCADE,
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  -- Once the check is counted: when, and the payment the line made. Or why the count left it held.
  counted_at timestamptz,
  payment_id uuid REFERENCES public.jobs_ledger_payments(id) ON DELETE SET NULL,
  left_reason text CHECK (left_reason IS NULL OR length(left_reason) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT held_check_lines_one_bill UNIQUE (held_check_id, invoice_id)
);

COMMENT ON TABLE public.held_check_lines IS
  'A held check''s bills (punch list #437, piece 3): one row a bill the check is held for, with the amount. counted_at and payment_id are set when the check is counted, left_reason when the count left the line held. Written only by hold_check_for_bills. Read by whoever reads the bill.';

-- One live hold a deposit.
CREATE UNIQUE INDEX IF NOT EXISTS held_checks_one_live_hold_a_deposit
  ON public.held_checks (mercury_transaction_id)
  WHERE ended_at IS NULL AND mercury_transaction_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS held_checks_bank_row ON public.held_checks (mercury_transaction_id);
CREATE INDEX IF NOT EXISTS held_checks_unread_bank_row ON public.held_checks (unread_mercury_transaction_id);
CREATE INDEX IF NOT EXISTS held_checks_live ON public.held_checks (held_at) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS held_check_lines_bill ON public.held_check_lines (invoice_id);
CREATE INDEX IF NOT EXISTS held_check_lines_job ON public.held_check_lines (job_id);
CREATE INDEX IF NOT EXISTS held_check_lines_payment ON public.held_check_lines (payment_id);

-- ---------- who reads ----------

ALTER TABLE public.held_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.held_check_lines ENABLE ROW LEVEL SECURITY;

-- A line is read by whoever reads its bill. The read of the bill inside this rule runs under the bill table's own
-- rules for the person asking, so a line never opens a bill's facts to anyone the bill is closed to.
DROP POLICY IF EXISTS held_check_lines_select_bill_readers ON public.held_check_lines;
CREATE POLICY held_check_lines_select_bill_readers
  ON public.held_check_lines FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.jobs_ledger_invoices i WHERE i.id = held_check_lines.invoice_id)
  );

-- A check is read by the office, and by whoever reads one of its lines.
DROP POLICY IF EXISTS held_checks_select_office_and_line_readers ON public.held_checks;
CREATE POLICY held_checks_select_office_and_line_readers
  ON public.held_checks FOR SELECT TO authenticated
  USING (
    (SELECT public.is_office_staff())
    OR EXISTS (SELECT 1 FROM public.held_check_lines l WHERE l.held_check_id = held_checks.id)
  );

-- No policy writes: the functions below are the only way in, so who and when are the server's and never typed.
REVOKE ALL ON TABLE public.held_checks FROM anon;
REVOKE ALL ON TABLE public.held_checks FROM authenticated;
GRANT SELECT ON TABLE public.held_checks TO authenticated;
GRANT ALL ON TABLE public.held_checks TO service_role;

REVOKE ALL ON TABLE public.held_check_lines FROM anon;
REVOKE ALL ON TABLE public.held_check_lines FROM authenticated;
GRANT SELECT ON TABLE public.held_check_lines TO authenticated;
GRANT ALL ON TABLE public.held_check_lines TO service_role;

-- ---------- why a deposit cannot be held ----------

-- The reason a bank row cannot take a hold, or null when it can. p_but_hold names a hold to leave out of the
-- "already held" look, for the hold that is taking the row. Nobody calls this by hand.
CREATE OR REPLACE FUNCTION public._held_check_deposit_refusal(p_mercury_transaction_id uuid, p_but_hold uuid DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mt record;
BEGIN
  SELECT t.id, t.kind, t.amount, t.status INTO v_mt
  FROM public.mercury_transactions t
  WHERE t.id = p_mercury_transaction_id;

  IF v_mt.id IS NULL THEN
    RETURN 'Bank row not found';
  END IF;
  IF coalesce(btrim(v_mt.kind), '') <> 'checkDeposit' THEN
    RETURN 'That bank row is not a check deposit';
  END IF;
  IF coalesce(v_mt.amount, 0) <= 0 THEN
    RETURN 'That bank row is not money in';
  END IF;
  IF lower(coalesce(btrim(v_mt.status), '')) IN ('failed', 'cancelled') THEN
    RETURN 'The bank failed that deposit';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.mercury_transaction_ar_returned r
    WHERE r.mercury_transaction_id = v_mt.id AND r.returned
  ) THEN
    RETURN 'That check came back';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.mercury_transaction_ar_closed c
    WHERE c.mercury_transaction_id = v_mt.id
  ) THEN
    RETURN 'That deposit is closed in Accounts Receivable';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.held_checks h
    WHERE h.mercury_transaction_id = v_mt.id
      AND h.ended_at IS NULL
      AND (p_but_hold IS NULL OR h.id <> p_but_hold)
  ) THEN
    RETURN 'That check is already held';
  END IF;
  RETURN NULL;
END;
$$;

COMMENT ON FUNCTION public._held_check_deposit_refusal(uuid, uuid) IS
  'Punch list #437: why a bank row cannot take a held check, or null when it can: not found, not a check deposit, not money in, failed, came back, closed in Accounts Receivable, or already held. Read by hold_check_for_bills and pair_held_check only.';

REVOKE ALL ON FUNCTION public._held_check_deposit_refusal(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public._held_check_deposit_refusal(uuid, uuid) FROM anon;
REVOKE ALL ON FUNCTION public._held_check_deposit_refusal(uuid, uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public._held_check_deposit_refusal(uuid, uuid) TO service_role;

-- ---------- hold a check for its bills ----------

-- p_lines: [{ "invoice_id": uuid, "amount": number }], one a bill.
-- p_mercury_transaction_id: the bank's row for a deposited check. Its facts are the bank's and none is typed.
-- p_check: for a check in the drawer, with no bank row yet: { "amount", "check_number", "payer_name", "received_on" }.
-- Answers { ok, held_check_id, lines, held } or { error } with nothing written.
CREATE OR REPLACE FUNCTION public.hold_check_for_bills(
  p_mercury_transaction_id uuid,
  p_lines jsonb,
  p_check jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_mt record;
  v_refusal text;
  v_amount numeric;
  v_number text;
  v_payer text;
  v_received date;
  v_deposited date;
  v_bank_day date;
  v_cap numeric;
  v_total numeric := 0;
  v_elem jsonb;
  v_invoice_id uuid;
  v_amt numeric;
  v_inv record;
  v_paid numeric;
  v_held numeric;
  v_seen jsonb := '{}'::jsonb;
  v_hold_id uuid;
  v_count integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'Not authenticated');
  END IF;
  IF NOT public.is_office_staff() THEN
    RETURN jsonb_build_object('error', 'Not authorized to hold a check');
  END IF;
  IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' THEN
    RETURN jsonb_build_object('error', 'Say which bills the check is for');
  END IF;
  IF jsonb_array_length(p_lines) = 0 THEN
    RETURN jsonb_build_object('error', 'Say which bills the check is for');
  END IF;

  IF p_mercury_transaction_id IS NOT NULL THEN
    -- The bank's row is locked first, as Accounts Receivable's apply locks it, so a hold and an apply take turns.
    SELECT t.id, t.amount, t.created_at, t.counterparty_name, t.raw INTO v_mt
    FROM public.mercury_transactions t
    WHERE t.id = p_mercury_transaction_id
    FOR UPDATE;

    v_refusal := public._held_check_deposit_refusal(p_mercury_transaction_id);
    IF v_refusal IS NOT NULL THEN
      RETURN jsonb_build_object('error', v_refusal);
    END IF;

    v_amount := round(abs(v_mt.amount)::numeric, 2);
    v_number := nullif(left(btrim(coalesce(v_mt.raw->>'checkNumber', '')), 60), '');
    v_payer := nullif(left(btrim(coalesce(v_mt.counterparty_name, '')), 200), '');
    v_deposited := (v_mt.created_at AT TIME ZONE 'America/Chicago')::date;
    v_bank_day := (public._ar_try_timestamptz(v_mt.raw->>'estimatedDeliveryDate') AT TIME ZONE 'America/Chicago')::date;
    v_received := NULL;

    -- What Accounts Receivable has already applied from this deposit is not there to hold.
    SELECT v_amount - coalesce(sum(p.amount), 0) INTO v_cap
    FROM public.jobs_ledger_payments p
    WHERE p.mercury_transaction_id = p_mercury_transaction_id;
    IF v_cap <= 0 THEN
      RETURN jsonb_build_object('error', 'Nothing is left on that deposit to hold');
    END IF;
  ELSE
    IF p_check IS NULL OR jsonb_typeof(p_check) <> 'object' THEN
      RETURN jsonb_build_object('error', 'Name the bank row, or say what the check is');
    END IF;
    BEGIN
      v_amount := round((p_check->>'amount')::numeric, 2);
      v_received := nullif(btrim(coalesce(p_check->>'received_on', '')), '')::date;
    EXCEPTION WHEN OTHERS THEN
      RETURN jsonb_build_object('error', 'The check''s amount or its day could not be read');
    END;
    IF v_amount IS NULL OR v_amount <= 0 THEN
      RETURN jsonb_build_object('error', 'The check needs an amount');
    END IF;
    v_number := nullif(left(btrim(coalesce(p_check->>'check_number', '')), 60), '');
    v_payer := nullif(left(btrim(coalesce(p_check->>'payer_name', '')), 200), '');
    IF v_number IS NULL THEN
      RETURN jsonb_build_object('error', 'The check needs its number');
    END IF;
    v_deposited := NULL;
    v_bank_day := NULL;
    v_cap := v_amount;
  END IF;

  -- Every line is read before anything is written: one that does not fit refuses the whole hold.
  FOR v_elem IN SELECT value FROM jsonb_array_elements(p_lines)
  LOOP
    BEGIN
      v_invoice_id := nullif(btrim(coalesce(v_elem->>'invoice_id', '')), '')::uuid;
      v_amt := round((v_elem->>'amount')::numeric, 2);
    EXCEPTION WHEN OTHERS THEN
      RETURN jsonb_build_object('error', 'A line could not be read');
    END;
    IF v_invoice_id IS NULL THEN
      RETURN jsonb_build_object('error', 'Each line needs its bill');
    END IF;
    IF v_amt IS NULL OR v_amt <= 0 THEN
      RETURN jsonb_build_object('error', 'Each line needs an amount');
    END IF;
    IF v_seen ? v_invoice_id::text THEN
      RETURN jsonb_build_object('error', 'The same bill is listed twice');
    END IF;
    v_seen := v_seen || jsonb_build_object(v_invoice_id::text, true);

    SELECT i.id, i.job_id, i.amount, i.status INTO v_inv
    FROM public.jobs_ledger_invoices i
    WHERE i.id = v_invoice_id
    FOR UPDATE;

    IF v_inv.id IS NULL THEN
      RETURN jsonb_build_object('error', 'Bill not found');
    END IF;
    IF v_inv.status IS DISTINCT FROM 'billed' THEN
      RETURN jsonb_build_object('error', 'A check is held for a bill that is sent and open', 'invoice_id', v_invoice_id);
    END IF;

    SELECT coalesce(sum(p.amount), 0) INTO v_paid
    FROM public.jobs_ledger_payments p
    WHERE p.invoice_id = v_invoice_id;

    -- What other live holds already keep for this bill is not open to hold twice.
    SELECT coalesce(sum(l.amount), 0) INTO v_held
    FROM public.held_check_lines l
    JOIN public.held_checks h ON h.id = l.held_check_id
    WHERE l.invoice_id = v_invoice_id
      AND h.ended_at IS NULL
      AND l.counted_at IS NULL;

    IF v_amt > coalesce(v_inv.amount, 0) - v_paid - v_held + 0.0001 THEN
      RETURN jsonb_build_object('error', 'A line is more than its bill has open', 'invoice_id', v_invoice_id);
    END IF;

    v_total := v_total + v_amt;
  END LOOP;

  IF v_total > v_cap + 0.01 THEN
    RETURN jsonb_build_object('error', 'The lines come to more than the check');
  END IF;

  INSERT INTO public.held_checks (
    mercury_transaction_id, check_number, check_amount, payer_name, received_on, deposited_on, bank_day, held_by, held_at
  )
  VALUES (
    p_mercury_transaction_id, v_number, v_amount, v_payer, v_received, v_deposited, v_bank_day, v_uid, now()
  )
  RETURNING id INTO v_hold_id;

  FOR v_elem IN SELECT value FROM jsonb_array_elements(p_lines)
  LOOP
    v_invoice_id := (v_elem->>'invoice_id')::uuid;
    v_amt := round((v_elem->>'amount')::numeric, 2);
    INSERT INTO public.held_check_lines (held_check_id, job_id, invoice_id, amount)
    SELECT v_hold_id, i.job_id, i.id, v_amt
    FROM public.jobs_ledger_invoices i
    WHERE i.id = v_invoice_id;
    v_count := v_count + 1;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'held_check_id', v_hold_id, 'lines', v_count, 'held', v_total);
END;
$$;

COMMENT ON FUNCTION public.hold_check_for_bills(uuid, jsonb, jsonb) IS
  'Punch list #437, piece 3: hold a check for its bills. p_mercury_transaction_id names a deposited check''s bank row (its facts are copied, none typed), or p_check carries a check in the drawer. p_lines is one { invoice_id, amount } a bill. Each bill must be sent and open with room for its line, and the lines may not come to more than the check has left. Writes the hold and its lines and nothing else: no payment, and no bill or job changes. The office''s four only.';

REVOKE ALL ON FUNCTION public.hold_check_for_bills(uuid, jsonb, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.hold_check_for_bills(uuid, jsonb, jsonb) FROM anon;
GRANT EXECUTE ON FUNCTION public.hold_check_for_bills(uuid, jsonb, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hold_check_for_bills(uuid, jsonb, jsonb) TO service_role;

-- ---------- let it go ----------

-- Ends a live hold. Lines already counted keep their payments: letting go takes nothing back.
-- Answers { ok, changed } or { error } with nothing written.
CREATE OR REPLACE FUNCTION public.let_held_check_go(p_held_check_id uuid, p_note text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_hold record;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'Not authenticated');
  END IF;
  IF NOT public.is_office_staff() THEN
    RETURN jsonb_build_object('error', 'Not authorized to let a held check go');
  END IF;

  SELECT h.id, h.ended_at, h.end_reason INTO v_hold
  FROM public.held_checks h
  WHERE h.id = p_held_check_id
  FOR UPDATE;

  IF v_hold.id IS NULL THEN
    RETURN jsonb_build_object('error', 'Held check not found');
  END IF;
  IF v_hold.ended_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', true, 'changed', false, 'end_reason', v_hold.end_reason);
  END IF;

  UPDATE public.held_checks
     SET ended_at = now(),
         ended_by = v_uid,
         end_reason = 'let_go',
         end_note = nullif(left(btrim(coalesce(p_note, '')), 500), '')
   WHERE id = p_held_check_id;

  RETURN jsonb_build_object('ok', true, 'changed', true, 'end_reason', 'let_go');
END;
$$;

COMMENT ON FUNCTION public.let_held_check_go(uuid, text) IS
  'Punch list #437, piece 3: Let it go. Ends a live held check, with who and when. Its bills read open again. A line already counted keeps its payment. Pressed twice it answers changed false. The office''s four only.';

REVOKE ALL ON FUNCTION public.let_held_check_go(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.let_held_check_go(uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.let_held_check_go(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.let_held_check_go(uuid, text) TO service_role;

-- ---------- a check in the drawer takes its bank row ----------

-- A live hold with no bank row takes the deposit that is this check: the same amount, to the cent, with nothing
-- applied from it yet. Answers { ok, changed } or { error } with nothing written.
CREATE OR REPLACE FUNCTION public.pair_held_check(p_held_check_id uuid, p_mercury_transaction_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_hold record;
  v_mt record;
  v_refusal text;
  v_applied numeric;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'Not authenticated');
  END IF;
  IF NOT public.is_office_staff() THEN
    RETURN jsonb_build_object('error', 'Not authorized to pair a held check');
  END IF;
  IF p_mercury_transaction_id IS NULL THEN
    RETURN jsonb_build_object('error', 'Name the bank row');
  END IF;

  -- The bank's row first, then the hold: the order hold_check_for_bills takes them in.
  SELECT t.id, t.amount, t.created_at, t.raw INTO v_mt
  FROM public.mercury_transactions t
  WHERE t.id = p_mercury_transaction_id
  FOR UPDATE;

  SELECT h.id, h.ended_at, h.mercury_transaction_id, h.check_amount INTO v_hold
  FROM public.held_checks h
  WHERE h.id = p_held_check_id
  FOR UPDATE;

  IF v_hold.id IS NULL THEN
    RETURN jsonb_build_object('error', 'Held check not found');
  END IF;
  IF v_hold.ended_at IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'That hold has ended');
  END IF;
  IF v_hold.mercury_transaction_id = p_mercury_transaction_id THEN
    RETURN jsonb_build_object('ok', true, 'changed', false);
  END IF;
  IF v_hold.mercury_transaction_id IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'That check already has its bank row');
  END IF;

  v_refusal := public._held_check_deposit_refusal(p_mercury_transaction_id, p_held_check_id);
  IF v_refusal IS NOT NULL THEN
    RETURN jsonb_build_object('error', v_refusal);
  END IF;
  IF round(abs(v_mt.amount)::numeric, 2) <> v_hold.check_amount THEN
    RETURN jsonb_build_object('error', 'That deposit is not the check''s amount');
  END IF;

  SELECT coalesce(sum(p.amount), 0) INTO v_applied
  FROM public.jobs_ledger_payments p
  WHERE p.mercury_transaction_id = p_mercury_transaction_id;
  IF v_applied > 0 THEN
    RETURN jsonb_build_object('error', 'Accounts Receivable has already applied money from that deposit');
  END IF;

  UPDATE public.held_checks
     SET mercury_transaction_id = p_mercury_transaction_id,
         check_number = coalesce(nullif(left(btrim(coalesce(v_mt.raw->>'checkNumber', '')), 60), ''), check_number),
         deposited_on = (v_mt.created_at AT TIME ZONE 'America/Chicago')::date,
         bank_day = (public._ar_try_timestamptz(v_mt.raw->>'estimatedDeliveryDate') AT TIME ZONE 'America/Chicago')::date,
         unread_at = NULL,
         unread_mercury_transaction_id = NULL
   WHERE id = p_held_check_id;

  RETURN jsonb_build_object('ok', true, 'changed', true);
END;
$$;

COMMENT ON FUNCTION public.pair_held_check(uuid, uuid) IS
  'Punch list #437, pieces 3 and 6: a held check in the drawer takes its bank row, once the deposit shows. The deposit must be a live check deposit of the check''s amount, held by no other check, with nothing applied from it. Copies the bank''s number and days onto the hold. The office''s four only.';

REVOKE ALL ON FUNCTION public.pair_held_check(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.pair_held_check(uuid, uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.pair_held_check(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.pair_held_check(uuid, uuid) TO service_role;

-- House rules: training mode writes nothing, a twin writes nothing here, an archived caller reads nothing.
SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
