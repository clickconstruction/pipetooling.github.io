SET lock_timeout = '3s';

-- A collection instrument, never a new ledger receivable. The signed webhook
-- and the gated dev server are the only writers. No hosted URLs are stored.
CREATE TABLE IF NOT EXISTS public.job_bill_consolidations (
  job_id uuid PRIMARY KEY REFERENCES public.jobs_ledger(id),
  plan_hash text NOT NULL UNIQUE,
  created_by uuid NOT NULL REFERENCES public.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  replacement text NOT NULL UNIQUE CHECK (replacement ~ '^in_[A-Za-z0-9]+$'),
  plan jsonb NOT NULL,
  state text NOT NULL DEFAULT 'prepared' CHECK (state IN ('prepared','collecting','paid')),
  settled_at timestamptz
);
ALTER TABLE public.job_bill_consolidations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.job_bill_consolidations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.job_bill_consolidations TO service_role;
GRANT UPDATE(state,settled_at) ON public.job_bill_consolidations TO service_role;
DROP POLICY IF EXISTS consolidation_internal ON public.job_bill_consolidations;
CREATE POLICY consolidation_internal ON public.job_bill_consolidations FOR ALL TO anon, authenticated
  USING (false) WITH CHECK (false);

-- While the replacement can be paid, refuse a second allocation or a change
-- to the underlying charges. Let Stripe update the originals' display status.
CREATE OR REPLACE FUNCTION public.guard_job_bill_consolidation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  j uuid;
  current_state text;
BEGIN
  FOR j IN SELECT DISTINCT id FROM unnest(ARRAY[
    CASE WHEN TG_OP <> 'INSERT' THEN OLD.job_id END,
    CASE WHEN TG_OP <> 'DELETE' THEN NEW.job_id END
  ]) id WHERE id IS NOT NULL ORDER BY id LOOP
    SELECT state INTO current_state FROM public.job_bill_consolidations
      WHERE job_id = j AND state <> 'paid' FOR UPDATE;
    IF current_state = 'collecting' THEN
      RAISE EXCEPTION 'A consolidated Stripe invoice is collecting this balance. Reconcile that invoice first.';
    END IF;
  END LOOP;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_job_bill_consolidation() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS protect_combined_bills ON public.jobs_ledger_invoices;
CREATE TRIGGER protect_combined_bills BEFORE INSERT OR DELETE OR UPDATE OF job_id, amount, status, stripe_invoice_id, stripe_mode, lien_offer_pct, bill_to_stripe_customer_id
ON public.jobs_ledger_invoices FOR EACH ROW EXECUTE FUNCTION public.guard_job_bill_consolidation();
DROP TRIGGER IF EXISTS protect_combined_payments ON public.jobs_ledger_payments;
CREATE TRIGGER protect_combined_payments BEFORE INSERT OR DELETE OR UPDATE OF job_id, invoice_id, amount
ON public.jobs_ledger_payments FOR EACH ROW EXECUTE FUNCTION public.guard_job_bill_consolidation();

-- Cross the collecting boundary only after the server has verified every void.
-- Lock the job, bills and payment rows for the same check on webhook delivery.
CREATE OR REPLACE FUNCTION public.advance_job_bill_consolidation(
  p_replacement text, p_mode text, p_customer text, p_cents bigint, p_settle boolean
) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  c public.job_bill_consolidations%ROWTYPE;
  line jsonb;
  applied jsonb;
  cnt int;
  due bigint := 0;
BEGIN
  SELECT * INTO STRICT c FROM public.job_bill_consolidations WHERE replacement = p_replacement FOR UPDATE;
  IF p_mode IS DISTINCT FROM c.plan->>'mode' OR p_customer IS DISTINCT FROM c.plan->>'customer'
     OR p_cents IS DISTINCT FROM (c.plan->>'total')::bigint OR p_settle IS NULL THEN
    RAISE EXCEPTION 'Consolidation receipt mismatch';
  END IF;
  IF c.state = 'paid' THEN RETURN 'paid'; END IF;
  IF p_settle AND c.state <> 'collecting' THEN RAISE EXCEPTION 'Not collecting'; END IF;
  PERFORM 1 FROM public.jobs_ledger WHERE id = c.job_id AND status='billed'
    AND round(100*(revenue-payments_made))=p_cents FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Job changed'; END IF;
  PERFORM 1 FROM public.jobs_ledger_invoices WHERE job_id=c.job_id AND status='billed' ORDER BY id FOR UPDATE;
  GET DIAGNOSTICS cnt = ROW_COUNT;
  IF cnt NOT BETWEEN 2 AND 10 OR cnt <> jsonb_array_length(c.plan->'lines') THEN RAISE EXCEPTION 'Bill set changed'; END IF;
  PERFORM 1 FROM public.jobs_ledger_payments WHERE job_id=c.job_id ORDER BY id FOR UPDATE;
  FOR line IN SELECT value FROM jsonb_array_elements(c.plan->'lines') LOOP
    IF NOT EXISTS (
      SELECT FROM public.jobs_ledger_invoices i
      WHERE i.id=(line->>'id')::uuid AND i.job_id=c.job_id AND i.status='billed'
        AND i.stripe_invoice_id=line->>'stripe' AND i.stripe_mode=p_mode AND coalesce(i.lien_offer_pct,0)=0
        AND round(i.amount*100)=(line->>'gross')::bigint
        AND round(100*(i.amount-coalesce((SELECT sum(p.amount) FROM public.jobs_ledger_payments p WHERE p.invoice_id=i.id),0)))=(line->>'due')::bigint
    ) THEN RAISE EXCEPTION 'Balance changed'; END IF;
    due := due+(line->>'due')::bigint;
  END LOOP;
  IF due IS DISTINCT FROM p_cents THEN RAISE EXCEPTION 'Incorrect balance'; END IF;
  IF NOT p_settle THEN
    UPDATE public.job_bill_consolidations SET state='collecting' WHERE job_id=c.job_id;
    RETURN 'collecting';
  END IF;
  -- Flip inside this transaction to allow our own allocations. A failed line
  -- rolls back the entire receipt, including this marker.
  UPDATE public.job_bill_consolidations SET state='paid', settled_at=now() WHERE job_id=c.job_id;
  FOR line IN SELECT value FROM jsonb_array_elements(c.plan->'lines') LOOP
    applied := public.mark_invoice_paid_from_stripe((line->>'id')::uuid,
      p_internal_note => 'Stripe consolidated payment ' || p_replacement);
    IF applied->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Allocation refused'; END IF;
  END LOOP;
  RETURN 'paid';
END $$;
REVOKE ALL ON FUNCTION public.advance_job_bill_consolidation(text,text,text,bigint,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.advance_job_bill_consolidation(text,text,text,bigint,boolean) TO service_role;

SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
