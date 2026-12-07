SET lock_timeout = '3s';

-- A payment taken off drops its unsent paid emails (finding 986 of run 24, v2.9422; the second half of the person's
-- answer, "removing drops the queue: taking off a job's last payment deletes its unsent email rows").
--
-- Two triggers fill paid_job_email_queue: enqueue_payment_made_email_ai queues a 'payment' row when a payment lands
-- (20260803000000), and enqueue_paid_job_email_au queues a 'paid_in_full' row when a job turns paid
-- (20260722260000). Nothing took a row back. A payment typed on the wrong job and removed inside the timer's wait
-- left both rows queued. v2.9421 made the sender skip such a row when it runs. This file takes the rows off the
-- queue at the removal itself, so the queue says what will go.
--
-- Each new trigger is the mirror of the one that queues:
--
--   1. drop_payment_made_email_ad, AFTER DELETE on jobs_ledger_payments: when the job keeps no payment with a
--      positive amount, its unsent 'payment' rows are deleted. One payment of several taken off deletes nothing
--      here: the row may be another payment's, and the sender's own check judges it.
--   2. drop_paid_job_email_au, AFTER UPDATE OF status on jobs_ledger: when a job leaves 'paid', its unsent
--      'paid_in_full' rows are deleted. Taking off a job's last payment turns the job back to billed in the same
--      call (remove_jobs_ledger_payment_and_reconcile), so both kinds go. A job that still reads paid keeps its
--      paid_in_full row, which is right: that email is still true.
--
-- Only unsent rows go (sent_at IS NULL). A row that was sent, skipped or superseded is the record of what
-- happened and stays. Ready to Bill rows are never touched.
--
-- Both functions are SECURITY DEFINER with search_path = public, as the two that queue are: the queue takes no
-- write from a signed-in user (its one policy is a dev's read). No table is created, so no fence is called. No
-- existing function or trigger changes. Every statement is safe to run twice.

CREATE OR REPLACE FUNCTION public.drop_payment_made_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.jobs_ledger_payments p WHERE p.job_id = OLD.job_id AND p.amount > 0
  ) THEN
    DELETE FROM public.paid_job_email_queue q
     WHERE q.job_ledger_id = OLD.job_id
       AND q.sent_at IS NULL
       AND q.kind = 'payment';
  END IF;
  RETURN OLD;
END;
$$;

COMMENT ON FUNCTION public.drop_payment_made_email() IS
  'Payment made stream, the take-back (v2.9422, finding 986): when a job''s last payment with a positive amount is deleted, its unsent kind=payment rows leave paid_job_email_queue. The mirror of enqueue_payment_made_email.';

DROP TRIGGER IF EXISTS drop_payment_made_email_ad ON public.jobs_ledger_payments;

CREATE TRIGGER drop_payment_made_email_ad
AFTER DELETE ON public.jobs_ledger_payments
FOR EACH ROW
WHEN (OLD.amount > 0)
EXECUTE FUNCTION public.drop_payment_made_email();

CREATE OR REPLACE FUNCTION public.drop_paid_job_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.paid_job_email_queue q
   WHERE q.job_ledger_id = NEW.id
     AND q.sent_at IS NULL
     AND q.kind = 'paid_in_full';
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.drop_paid_job_email() IS
  'Paid in full stream, the take-back (v2.9422, finding 986): when a job leaves status=paid, its unsent kind=paid_in_full rows leave paid_job_email_queue. The mirror of enqueue_paid_job_email.';

DROP TRIGGER IF EXISTS drop_paid_job_email_au ON public.jobs_ledger;

CREATE TRIGGER drop_paid_job_email_au
AFTER UPDATE OF status ON public.jobs_ledger
FOR EACH ROW
WHEN (OLD.status = 'paid' AND NEW.status IS DISTINCT FROM OLD.status)
EXECUTE FUNCTION public.drop_paid_job_email();
