SET lock_timeout = '3s';

-- A held check is counted when the bank makes it good (punch list #437, piece 3, the second half).
--
-- *_held_check_tables made the record of a hold. This file is what the bank's answer does to one:
--
--   cleared      the bank posted the deposit and its day has come: one payment a held line, dated that day and tied
--                to the deposit as Accounts Receivable's apply ties one, the bill and the job marked paid as the
--                apply marks them, and the hold ended as counted.
--   came back    the paying bank refused the check before it was counted: the hold ends, and nothing was counted.
--   unread       the bank failed the deposit with no reason from the paying bank: the check goes back in the drawer
--                with its hold, and the row keeps which deposit failed.
--
-- It runs three ways. A trigger on mercury_transactions tries the count the moment the bank's row changes. A trigger
-- on held_checks tries it when a hold is made on, or paired with, a deposit that has already cleared. A cron job
-- tries every live hold once a day, for the usual check, whose day comes with no change at the bank. And a leader, a
-- controller or a dev may count a held check sooner with a typed reason (*Count it now…*).
--
-- THIS FILE WRITES MONEY AND ADDS A TRIGGER TO THE BANK'S TABLE. It is not purely additive:
--   - a new AFTER UPDATE trigger on public.mercury_transactions, on check deposits only. It reads one indexed row of
--     held_checks and returns unless the deposit has a live hold, and it swallows its own errors, as the
--     returned-check trigger beside it does, so a bank sync never fails over a hold.
--   - payments written to jobs_ledger_payments, and bills and jobs marked paid, by a run with nobody signed in.
--   - a new pg_cron job, count-held-checks.
-- No function, policy or trigger that exists is replaced. With no hold on record it writes nothing.
--
-- The day a check counts is one small function, _held_check_count_day, because which day that is has a call open on
-- the card: this card's rule (posted, and the bank's named day come) against punch list #477's seven days.
--
-- Safe to run twice.

-- ---------- the day a held check counts ----------

-- The later of the day the bank posted the deposit and the day the bank named. A deposit the bank gave no day waits
-- seven days from the day the bank shows it, as checkWaitEndsYmd does. Null while the bank has not posted it.
CREATE OR REPLACE FUNCTION public._held_check_count_day(p_deposited date, p_posted date, p_bank_day date)
RETURNS date
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_posted IS NULL THEN NULL
    ELSE greatest(p_posted, coalesce(p_bank_day, p_deposited + 7, p_posted))
  END
$$;

COMMENT ON FUNCTION public._held_check_count_day(date, date, date) IS
  'Punch list #437: the day a held check counts: the later of the day the bank posted the deposit and the day the bank named, or seven days from the deposit when the bank named none. Null while not posted.';

REVOKE ALL ON FUNCTION public._held_check_count_day(date, date, date) FROM PUBLIC;
REVOKE ALL ON FUNCTION public._held_check_count_day(date, date, date) FROM anon;
REVOKE ALL ON FUNCTION public._held_check_count_day(date, date, date) FROM authenticated;
GRANT EXECUTE ON FUNCTION public._held_check_count_day(date, date, date) TO service_role;

-- ---------- count one hold's lines ----------

-- Writes one payment a line that still fits, dated p_day, and leaves a line that does not with its reason. Ends the
-- hold as counted when no line is left. The caller holds the bank row's lock (when there is one) and the hold's.
-- Answers { payments, left }. Nobody calls this by hand.
CREATE OR REPLACE FUNCTION public._count_held_check_lines(p_held_check_id uuid, p_day date, p_by uuid, p_note text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_hold record;
  v_bank_id uuid;
  v_bank_amount numeric;
  v_bank_ref text;
  v_line record;
  v_inv record;
  v_paid numeric;
  v_cap numeric;
  v_next integer;
  v_payment_id uuid;
  v_reason text;
  v_payments integer := 0;
  v_left integer := 0;
BEGIN
  SELECT h.id, h.mercury_transaction_id, h.check_amount, h.held_by INTO v_hold
  FROM public.held_checks h
  WHERE h.id = p_held_check_id;

  IF v_hold.mercury_transaction_id IS NOT NULL THEN
    SELECT t.id, round(abs(t.amount)::numeric, 2), nullif(btrim(coalesce(t.mercury_id::text, '')), '')
      INTO v_bank_id, v_bank_amount, v_bank_ref
    FROM public.mercury_transactions t
    WHERE t.id = v_hold.mercury_transaction_id;
  END IF;

  FOR v_line IN
    SELECT l.id, l.invoice_id, l.amount
    FROM public.held_check_lines l
    WHERE l.held_check_id = p_held_check_id AND l.counted_at IS NULL
    ORDER BY l.created_at, l.id
  LOOP
    v_reason := NULL;
    -- One line that fails is left with its reason, and the rest are still counted.
    BEGIN
      SELECT i.id, i.job_id, i.amount, i.status INTO v_inv
      FROM public.jobs_ledger_invoices i
      WHERE i.id = v_line.invoice_id
      FOR UPDATE;

      SELECT coalesce(sum(p.amount), 0) INTO v_paid
      FROM public.jobs_ledger_payments p
      WHERE p.invoice_id = v_line.invoice_id;

      -- What the check still has: the deposit less what is applied from it, or the drawer check less its own counted lines.
      IF v_bank_id IS NOT NULL THEN
        SELECT v_bank_amount - coalesce(sum(p.amount), 0) INTO v_cap
        FROM public.jobs_ledger_payments p
        WHERE p.mercury_transaction_id = v_bank_id;
      ELSE
        SELECT v_hold.check_amount - coalesce(sum(l2.amount), 0) INTO v_cap
        FROM public.held_check_lines l2
        WHERE l2.held_check_id = p_held_check_id AND l2.counted_at IS NOT NULL;
      END IF;

      IF v_inv.id IS NULL THEN
        v_reason := 'The bill is gone';
      ELSIF v_inv.status IS DISTINCT FROM 'billed' THEN
        v_reason := 'The bill is no longer open';
      ELSIF v_line.amount > coalesce(v_inv.amount, 0) - v_paid + 0.0001 THEN
        v_reason := 'The bill has less open than this line';
      ELSIF v_line.amount > v_cap + 0.01 THEN
        v_reason := 'The check has less left than this line';
      ELSE
        SELECT coalesce(max(p.sequence_order), -1) + 1 INTO v_next
        FROM public.jobs_ledger_payments p
        WHERE p.job_id = v_inv.job_id;

        INSERT INTO public.jobs_ledger_payments (
          job_id, amount, sequence_order, paid_on, note, invoice_id, payment_type, reference_number, mercury_transaction_id, created_by
        )
        VALUES (
          v_inv.job_id, v_line.amount, v_next, p_day, NULL, v_line.invoice_id, 'Check',
          v_bank_ref, v_bank_id, coalesce(p_by, v_hold.held_by)
        )
        RETURNING id INTO v_payment_id;

        -- payments_made is trigger-maintained and already includes this payment, as in the apply.
        UPDATE public.jobs_ledger
           SET status = CASE WHEN coalesce(revenue, 0) <= coalesce(payments_made, 0) THEN 'paid' ELSE status END,
               updated_at = now()
         WHERE id = v_inv.job_id;

        IF v_paid + v_line.amount >= coalesce(v_inv.amount, 0) - 0.0001 THEN
          UPDATE public.jobs_ledger_invoices SET status = 'paid' WHERE id = v_line.invoice_id;
        END IF;

        UPDATE public.held_check_lines
           SET counted_at = now(), payment_id = v_payment_id, left_reason = NULL
         WHERE id = v_line.id;
        v_payments := v_payments + 1;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_reason := left('It could not be counted: ' || SQLERRM, 300);
    END;

    IF v_reason IS NOT NULL THEN
      UPDATE public.held_check_lines SET left_reason = v_reason WHERE id = v_line.id;
      v_left := v_left + 1;
    END IF;
  END LOOP;

  IF v_payments > 0 THEN
    -- The typed reason of an early count is kept on the hold, never on a payment.
    UPDATE public.held_checks
       SET counted_on = p_day, end_note = coalesce(nullif(left(btrim(coalesce(p_note, '')), 500), ''), end_note)
     WHERE id = p_held_check_id;
  END IF;
  -- Counted whole: every line has its payment. A hold with no line counted is never ended here.
  IF EXISTS (SELECT 1 FROM public.held_check_lines l WHERE l.held_check_id = p_held_check_id AND l.counted_at IS NOT NULL)
     AND NOT EXISTS (SELECT 1 FROM public.held_check_lines l WHERE l.held_check_id = p_held_check_id AND l.counted_at IS NULL) THEN
    UPDATE public.held_checks
       SET ended_at = now(), ended_by = p_by, end_reason = 'counted'
     WHERE id = p_held_check_id AND ended_at IS NULL;
  END IF;

  RETURN jsonb_build_object('payments', v_payments, 'left', v_left);
END;
$$;

COMMENT ON FUNCTION public._count_held_check_lines(uuid, date, uuid, text) IS
  'Punch list #437: counts one held check''s lines on p_day: one jobs_ledger_payments row a line that still fits, tied to the deposit, the bill and the job marked paid as Accounts Receivable''s apply marks them; a line that no longer fits is left with its reason. Ends the hold as counted when no line is left. Read by the run and by count_held_check_now only.';

REVOKE ALL ON FUNCTION public._count_held_check_lines(uuid, date, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public._count_held_check_lines(uuid, date, uuid, text) FROM anon;
REVOKE ALL ON FUNCTION public._count_held_check_lines(uuid, date, uuid, text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public._count_held_check_lines(uuid, date, uuid, text) TO service_role;

-- ---------- the run: what the bank's answer does to every live hold, or to one deposit's ----------

-- p_mercury_transaction_id narrows the run to one deposit's hold. Answers { ok, counted, payments, left, came_back,
-- unread, failed }. A hold that raises is skipped and counted under failed: the rest still run. Nobody calls this by
-- hand: count_held_checks() is the door.
CREATE OR REPLACE FUNCTION public._run_held_check_count(p_mercury_transaction_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := public.app_today();
  v_pick record;
  v_mt record;
  v_hold record;
  v_reason text;
  v_deposited date;
  v_posted date;
  v_bank_day date;
  v_day date;
  v_res jsonb;
  v_counted integer := 0;
  v_payments integer := 0;
  v_left integer := 0;
  v_came_back integer := 0;
  v_unread integer := 0;
  v_failed integer := 0;
BEGIN
  FOR v_pick IN
    SELECT h.id, h.mercury_transaction_id
    FROM public.held_checks h
    WHERE h.ended_at IS NULL
      AND h.mercury_transaction_id IS NOT NULL
      AND (p_mercury_transaction_id IS NULL OR h.mercury_transaction_id = p_mercury_transaction_id)
    ORDER BY h.held_at, h.id
  LOOP
    BEGIN
      -- The bank's row first, then the hold: the order every held-check press takes them in.
      SELECT t.id, t.amount, t.status, t.kind, t.posted_at, t.created_at, t.raw INTO v_mt
      FROM public.mercury_transactions t
      WHERE t.id = v_pick.mercury_transaction_id
      FOR UPDATE;

      SELECT h.id, h.ended_at, h.mercury_transaction_id, h.counted_on INTO v_hold
      FROM public.held_checks h
      WHERE h.id = v_pick.id
      FOR UPDATE;

      -- Ended, let go or paired elsewhere while this run waited its turn.
      IF v_hold.ended_at IS NOT NULL OR v_hold.mercury_transaction_id IS DISTINCT FROM v_pick.mercury_transaction_id OR v_mt.id IS NULL THEN
        CONTINUE;
      END IF;

      IF lower(coalesce(btrim(v_mt.status), '')) IN ('failed', 'cancelled')
         OR EXISTS (SELECT 1 FROM public.mercury_transaction_ar_returned r WHERE r.mercury_transaction_id = v_mt.id AND r.returned) THEN
        v_reason := public.mercury_bank_return_reason(v_mt.status, v_mt.posted_at, v_mt.amount, v_mt.kind, v_mt.raw->>'reasonForFailure');
        IF v_reason IS NULL AND EXISTS (SELECT 1 FROM public.mercury_transaction_ar_returned r WHERE r.mercury_transaction_id = v_mt.id AND r.returned) THEN
          v_reason := coalesce((SELECT r.bank_reason FROM public.mercury_transaction_ar_returned r WHERE r.mercury_transaction_id = v_mt.id), '');
        END IF;

        IF v_reason IS NOT NULL THEN
          -- The paying bank refused it. Nothing of this hold that is not yet counted ever will be.
          UPDATE public.held_checks
             SET ended_at = now(), ended_by = NULL, end_reason = 'came_back', end_note = nullif(left(btrim(v_reason), 500), '')
           WHERE id = v_hold.id;
          v_came_back := v_came_back + 1;
        ELSE
          -- The bank could not read it. Back in the drawer, with its hold.
          UPDATE public.held_checks
             SET mercury_transaction_id = NULL, deposited_on = NULL, bank_day = NULL,
                 unread_at = now(), unread_mercury_transaction_id = v_mt.id
           WHERE id = v_hold.id;
          v_unread := v_unread + 1;
        END IF;
        CONTINUE;
      END IF;

      v_deposited := (v_mt.created_at AT TIME ZONE 'America/Chicago')::date;
      v_posted := (v_mt.posted_at AT TIME ZONE 'America/Chicago')::date;
      v_bank_day := (public._ar_try_timestamptz(v_mt.raw->>'estimatedDeliveryDate') AT TIME ZONE 'America/Chicago')::date;

      -- The hold's copy of what the bank says follows the bank, which may move its day.
      UPDATE public.held_checks h
         SET deposited_on = v_deposited,
             bank_day = v_bank_day,
             check_number = coalesce(nullif(left(btrim(coalesce(v_mt.raw->>'checkNumber', '')), 60), ''), h.check_number)
       WHERE h.id = v_hold.id
         AND (h.deposited_on IS DISTINCT FROM v_deposited
              OR h.bank_day IS DISTINCT FROM v_bank_day
              OR h.check_number IS DISTINCT FROM coalesce(nullif(left(btrim(coalesce(v_mt.raw->>'checkNumber', '')), 60), ''), h.check_number));

      v_day := public._held_check_count_day(v_deposited, v_posted, v_bank_day);
      IF v_day IS NULL OR v_day > v_today THEN
        CONTINUE;
      END IF;

      v_res := public._count_held_check_lines(v_hold.id, v_day, NULL, NULL);
      v_payments := v_payments + (v_res->>'payments')::integer;
      v_left := v_left + (v_res->>'left')::integer;
      IF (v_res->>'payments')::integer > 0 THEN
        v_counted := v_counted + 1;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_failed := v_failed + 1;
    END;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'counted', v_counted, 'payments', v_payments, 'left', v_left,
    'came_back', v_came_back, 'unread', v_unread, 'failed', v_failed);
END;
$$;

COMMENT ON FUNCTION public._run_held_check_count(uuid) IS
  'Punch list #437: what the bank''s answer does to every live held check with a bank row, or to one deposit''s: counted when posted and its day has come, ended as came_back when the paying bank refused it, back in the drawer when the bank could not read it. A hold that raises is skipped and the rest still run. Called by the two triggers and by count_held_checks only.';

REVOKE ALL ON FUNCTION public._run_held_check_count(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public._run_held_check_count(uuid) FROM anon;
REVOKE ALL ON FUNCTION public._run_held_check_count(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public._run_held_check_count(uuid) TO service_role;

-- ---------- the door for the daily run ----------

-- Runs with nobody signed in (the cron, the service role) or as a dev. Anyone else is answered { ok: false, reason }.
CREATE OR REPLACE FUNCTION public.count_held_checks()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_dev() THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'The daily count runs by itself');
  END IF;
  RETURN public._run_held_check_count(NULL);
END;
$$;

COMMENT ON FUNCTION public.count_held_checks() IS
  'Punch list #437, piece 3: the daily count of held checks (cron count-held-checks). Every live hold whose deposit the bank has posted and whose day has come is counted: one payment a held line, dated that day. A deposit the bank failed ends its hold or puts the check back in the drawer. Runs with nobody signed in or as a dev; anyone else is answered { ok: false, reason }. Answers { ok, counted, payments, left, came_back, unread, failed }.';

REVOKE ALL ON FUNCTION public.count_held_checks() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.count_held_checks() FROM anon;
GRANT EXECUTE ON FUNCTION public.count_held_checks() TO authenticated;
GRANT EXECUTE ON FUNCTION public.count_held_checks() TO service_role;

-- ---------- Count it now ----------

-- A leader, a controller or a dev counts a live held check before the bank clears it, with a typed reason. The
-- payments are dated today. A deposit the bank failed, or a check that came back, is never counted this way.
-- Answers { ok, payments, left } or { error } with nothing written.
CREATE OR REPLACE FUNCTION public.count_held_check_now(p_held_check_id uuid, p_reason text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 500), '');
  v_bank uuid;
  v_status text;
  v_hold record;
  v_res jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'Not authenticated');
  END IF;
  IF NOT (public.is_master_or_dev() OR public.is_controller()) THEN
    RETURN jsonb_build_object('error', 'Only a leader, a controller or a dev counts a check before the bank clears it');
  END IF;
  IF v_reason IS NULL THEN
    RETURN jsonb_build_object('error', 'Say why the check is counted now');
  END IF;

  SELECT h.mercury_transaction_id INTO v_bank FROM public.held_checks h WHERE h.id = p_held_check_id;
  IF v_bank IS NOT NULL THEN
    SELECT t.status INTO v_status FROM public.mercury_transactions t WHERE t.id = v_bank FOR UPDATE;
  END IF;

  SELECT h.id, h.ended_at, h.mercury_transaction_id INTO v_hold
  FROM public.held_checks h
  WHERE h.id = p_held_check_id
  FOR UPDATE;

  IF v_hold.id IS NULL THEN
    RETURN jsonb_build_object('error', 'Held check not found');
  END IF;
  IF v_hold.ended_at IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'That hold has ended');
  END IF;
  IF v_hold.mercury_transaction_id IS DISTINCT FROM v_bank THEN
    RETURN jsonb_build_object('error', 'The check changed while this was pressed. Open it again');
  END IF;
  IF v_bank IS NOT NULL AND (
       lower(coalesce(btrim(v_status), '')) IN ('failed', 'cancelled')
       OR EXISTS (SELECT 1 FROM public.mercury_transaction_ar_returned r WHERE r.mercury_transaction_id = v_bank AND r.returned)
     ) THEN
    RETURN jsonb_build_object('error', 'The bank failed that deposit, so it cannot be counted');
  END IF;

  v_res := public._count_held_check_lines(p_held_check_id, public.app_today(), v_uid, v_reason);
  RETURN jsonb_build_object('ok', true) || v_res;
END;
$$;

COMMENT ON FUNCTION public.count_held_check_now(uuid, text) IS
  'Punch list #437: Count it now. A leader, a controller or a dev counts a live held check before the bank clears it, with a typed reason kept on the hold. Payments are dated today. Refused for a deposit the bank failed or a check that came back. Answers { ok, payments, left } or { error }.';

REVOKE ALL ON FUNCTION public.count_held_check_now(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.count_held_check_now(uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.count_held_check_now(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.count_held_check_now(uuid, text) TO service_role;

-- ---------- the triggers ----------

-- The bank's row changed. Check deposits only (the trigger's WHEN), and only one with a live hold goes further.
-- Never fails a bank sync: the daily run reads the same rule again.
CREATE OR REPLACE FUNCTION public.mercury_transactions_count_held_check()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  BEGIN
    IF EXISTS (
      SELECT 1 FROM public.held_checks h
      WHERE h.mercury_transaction_id = NEW.id AND h.ended_at IS NULL
    ) THEN
      PERFORM public._run_held_check_count(NEW.id);
    END IF;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.mercury_transactions_count_held_check() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mercury_transactions_count_held_check() FROM anon;
REVOKE ALL ON FUNCTION public.mercury_transactions_count_held_check() FROM authenticated;

DROP TRIGGER IF EXISTS mercury_transactions_count_held_check ON public.mercury_transactions;
CREATE TRIGGER mercury_transactions_count_held_check
  AFTER UPDATE ON public.mercury_transactions
  FOR EACH ROW
  WHEN (NEW.kind = 'checkDeposit')
  EXECUTE FUNCTION public.mercury_transactions_count_held_check();

-- A hold was made on, or paired with, a deposit. One that has already cleared is counted there, not a day later.
CREATE OR REPLACE FUNCTION public.held_checks_count_when_cleared()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  BEGIN
    PERFORM public._run_held_check_count(NEW.mercury_transaction_id);
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.held_checks_count_when_cleared() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.held_checks_count_when_cleared() FROM anon;
REVOKE ALL ON FUNCTION public.held_checks_count_when_cleared() FROM authenticated;

-- Deferred to the end of the transaction, so the hold's lines are written before the count reads them.
DROP TRIGGER IF EXISTS held_checks_count_when_cleared ON public.held_checks;
CREATE CONSTRAINT TRIGGER held_checks_count_when_cleared
  AFTER INSERT OR UPDATE OF mercury_transaction_id ON public.held_checks
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  WHEN (NEW.mercury_transaction_id IS NOT NULL AND NEW.ended_at IS NULL)
  EXECUTE FUNCTION public.held_checks_count_when_cleared();

-- ---------- the daily run ----------

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'count-held-checks';

SELECT cron.schedule(
  'count-held-checks',
  '20 12 * * *',
  $cmd$SELECT public.count_held_checks();$cmd$
);
