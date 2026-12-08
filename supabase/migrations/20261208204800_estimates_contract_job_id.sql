SET lock_timeout = '3s';

-- Punch list #491, PR 7: a change order names its job in one typed column.
--
-- Until now a change order (an estimates row of kind change_order) pointed at a job three ways: job_ledger_id
-- once it was on the job, the bid the job came from (bid_id), and the field wizard's marker
-- (field_write_up.job.id). estimates.contract_job_id is the one answer: the job this change order is for,
-- from the day it is written.
--
-- One trigger fills it, so every writer is covered without a change of its own: the Bids form, the field
-- wizard, the dev seat's apply_change_order, New change order in Estimates, and Apply to job.
--   1. A change order that is on a job (job_ledger_id) is that job's, whatever the column held.
--   2. A column somebody set is kept.
--   3. Else the job the wizard wrote it for, when that job exists.
--   4. Else the bid's job, when the bid has exactly one. A bid with two jobs leaves it empty for a person to say.
-- Additive: no reader is changed here, and a row of another kind is never touched.

ALTER TABLE public.estimates
  ADD COLUMN IF NOT EXISTS contract_job_id uuid REFERENCES public.jobs_ledger(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.estimates.contract_job_id IS
  'Punch list #491: the job a change order is for, from the day it is written. Filled by estimates_fill_contract_job (job_ledger_id, else the wizard marker, else the bid''s only job). NULL on every other kind of estimate, and on a change order whose job is not known yet.';

CREATE INDEX IF NOT EXISTS idx_estimates_contract_job_id
  ON public.estimates (contract_job_id)
  WHERE contract_job_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.estimates_fill_contract_job()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_marker text;
  v_job uuid;
  v_jobs integer;
BEGIN
  IF NEW.doc_kind IS DISTINCT FROM 'change_order' THEN
    RETURN NEW;
  END IF;

  -- 1. On a job: that job, whatever the column held.
  IF NEW.job_ledger_id IS NOT NULL THEN
    NEW.contract_job_id := NEW.job_ledger_id;
    RETURN NEW;
  END IF;

  -- 2. Somebody set it: keep it.
  IF NEW.contract_job_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  -- 3. The job the field wizard wrote it for, when that job exists.
  v_marker := NEW.field_write_up #>> '{job,id}';
  IF v_marker ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    SELECT j.id INTO v_job FROM public.jobs_ledger j WHERE j.id = v_marker::uuid;
    IF v_job IS NOT NULL THEN
      NEW.contract_job_id := v_job;
      RETURN NEW;
    END IF;
  END IF;

  -- 4. The bid's job, when the bid has exactly one.
  IF NEW.bid_id IS NOT NULL THEN
    SELECT count(*), (array_agg(j.id))[1] INTO v_jobs, v_job FROM public.jobs_ledger j WHERE j.bid_id = NEW.bid_id;
    IF v_jobs = 1 THEN
      NEW.contract_job_id := v_job;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.estimates_fill_contract_job() IS
  'Punch list #491: fills estimates.contract_job_id on a change order: job_ledger_id wins, a set value is kept, else the field wizard''s marker job, else the bid''s only job.';

DROP TRIGGER IF EXISTS estimates_fill_contract_job ON public.estimates;
CREATE TRIGGER estimates_fill_contract_job
  BEFORE INSERT OR UPDATE OF doc_kind, job_ledger_id, bid_id, field_write_up, contract_job_id ON public.estimates
  FOR EACH ROW
  EXECUTE FUNCTION public.estimates_fill_contract_job();

-- The change orders already written: one statement, through the trigger, so the rule is written once.
-- It names contract_job_id in its SET list, which is what fires the trigger. A row the rule leaves empty is unchanged.
UPDATE public.estimates e
   SET contract_job_id = e.contract_job_id
 WHERE e.doc_kind = 'change_order'
   AND e.contract_job_id IS NULL
   AND (e.job_ledger_id IS NOT NULL OR e.bid_id IS NOT NULL OR e.field_write_up IS NOT NULL);
