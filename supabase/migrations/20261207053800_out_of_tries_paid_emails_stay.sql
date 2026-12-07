SET lock_timeout = '3s';

-- A paid email that ran out of tries stays on the queue as its record (finding 986 of run 24, v2.9432).
--
-- 20261207034500 made two triggers that delete a job's unsent paid-email rows when its last payment is removed
-- (kind 'payment') or when it leaves paid (kind 'paid_in_full'). Both tested sent_at IS NULL and the kind alone.
-- The sender, paid-job-email, stamps sent_at on a row it sends, skips, supersedes or finds no recipient for, so
-- those were always safe. A row that failed five times is different: the sender stops picking it
-- (attempts < 5 in its read) and leaves sent_at null. Such a row is the only record that the mail never went,
-- and the triggers would have deleted it on a later take-back.
--
-- This file narrows both deletes to the rows the sender would still pick: sent_at IS NULL AND attempts < 5.
-- The 5 is MAX_ATTEMPTS in supabase/functions/paid-job-email/index.ts. A row at five tries now stays.
--
-- Only the two function bodies change (CREATE OR REPLACE, which takes no lock on a table). The triggers
-- themselves, their WHEN clauses and every other function stay as they are. No table is created, so no fence
-- is called. Safe to run twice.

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
       AND q.attempts < 5
       AND q.kind = 'payment';
  END IF;
  RETURN OLD;
END;
$$;

COMMENT ON FUNCTION public.drop_payment_made_email() IS
  'Payment made stream, the take-back (v2.9422, finding 986; narrowed v2.9432): when a job''s last payment with a positive amount is deleted, its kind=payment rows the sender would still pick (sent_at null, attempts under 5) leave paid_job_email_queue. A row that ran out of tries stays as its record. The mirror of enqueue_payment_made_email.';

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
     AND q.attempts < 5
     AND q.kind = 'paid_in_full';
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.drop_paid_job_email() IS
  'Paid in full stream, the take-back (v2.9422, finding 986; narrowed v2.9432): when a job leaves status=paid, its kind=paid_in_full rows the sender would still pick (sent_at null, attempts under 5) leave paid_job_email_queue. A row that ran out of tries stays as its record. The mirror of enqueue_paid_job_email.';
