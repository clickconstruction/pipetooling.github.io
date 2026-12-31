SET lock_timeout = '3s';

-- Collections is an overlay, never an instruction to issue a bill or mark a job done.
-- A historic flag on an unbilled job stays dormant until the office chooses a process.
ALTER TABLE public.jobs_ledger ADD COLUMN IF NOT EXISTS collections_process text
  CHECK (collections_process IN ('lien','dispute','dispute_lien','dispute_queue'));
COMMENT ON COLUMN public.jobs_ledger.collections_process IS
  'Explicit review from Edit Job. Null keeps the existing Billed-only flag. Dispute suffix remembers which queue can resume.';
COMMENT ON COLUMN public.jobs_ledger.collections_at IS
  'Active on billed jobs or with an explicit collections_process. Clears on payment.';

-- A payment (including a webhook) and legacy unflagging clear the overlay in the same write.
-- Sort after jobs_ledger_clear_collections_on_paid, including when only status is in the SET list.
CREATE OR REPLACE FUNCTION matter_scope_private.sync_collections_process()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    IF NEW.collections_process IS NOT NULL THEN RAISE EXCEPTION 'Use Edit Job to start a Collections process.'; END IF;
    RETURN NEW;
  END IF;
  IF current_user IN ('authenticated','anon') AND
    (NEW.collections_process IS DISTINCT FROM OLD.collections_process OR
     (OLD.collections_process IS NOT NULL AND NEW.collections_at IS DISTINCT FROM OLD.collections_at))
    AND NOT (NEW.status IS NOT DISTINCT FROM 'paid' AND NEW.status IS DISTINCT FROM OLD.status AND NEW.collections_at IS NULL)
  THEN RAISE EXCEPTION 'Use Edit Job to change the Collections process.'; END IF;
  IF NEW.collections_at IS NULL THEN NEW.collections_process := NULL; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION matter_scope_private.sync_collections_process() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS jobs_ledger_sync_collections_process ON public.jobs_ledger;
CREATE TRIGGER jobs_ledger_sync_collections_process BEFORE INSERT OR UPDATE OF status,collections_at,collections_process
ON public.jobs_ledger FOR EACH ROW EXECUTE FUNCTION matter_scope_private.sync_collections_process();

-- The financial snapshot used to draw the modal is also its concurrency check.
-- No mail, referral, stage, invoice or payment writes. An exception rolls back the whole move.
CREATE OR REPLACE FUNCTION public.job_collections_resolution(
  p_job_id uuid, p_action text, p_expected jsonb DEFAULT NULL, p_note text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  actor uuid := auth.uid();
  j public.jobs_ledger%ROWTYPE;
  m public.legal_matters%ROWTYPE;
  key_ text;
  snapshot jsonb;
  prior text;
  target text;
  reason text := nullif(btrim(p_note),'');
  matter uuid;
  problem text;
  lien_blocked boolean;
  changed_at timestamptz := clock_timestamp();
BEGIN
  IF actor IS NULL OR public.legal_office_can_read() IS NOT TRUE OR NOT EXISTS (
    SELECT 1 FROM public.users u WHERE u.id=actor AND u.archived_at IS NULL AND NOT u.read_only AND NOT u.is_digital_twin AND NOT u.is_sample AND NOT u.is_walk_tester
  ) THEN RAISE EXCEPTION 'Office access required.' USING ERRCODE='42501'; END IF;
  IF p_action IS NULL OR p_action NOT IN ('preview','queue','lien','dispute','resume','return') OR length(reason)>500
    THEN RAISE EXCEPTION 'Check the action and note.'; END IF;

  SELECT * INTO j FROM public.jobs_ledger WHERE id=p_job_id FOR UPDATE;
  IF NOT FOUND OR public.can_read_job_activity(j.id,true) IS NOT TRUE OR
    (j.master_user_id=actor OR public.is_dev() OR public.is_office_or_estimator()
       OR public.assistants_share_master(actor,j.master_user_id)) IS NOT TRUE
    THEN RAISE EXCEPTION 'Job unavailable.' USING ERRCODE='42501'; END IF;
  IF j.uncollectible_at IS NOT NULL THEN RAISE EXCEPTION 'Restore this job from Uncollectible in the Pipeline first.'; END IF;
  IF coalesce(j.status,'working') NOT IN ('waiting','working','ready_to_bill','billed','paid')
    THEN RAISE EXCEPTION 'Review this job status in the Pipeline first.'; END IF;
  prior := CASE WHEN j.collections_at IS NOT NULL THEN coalesce(j.collections_process,CASE WHEN j.status='billed' THEN 'queue' END) END;
  lien_blocked := j.in_kind_arrangement_id IS NOT NULL OR coalesce(j.lien_path_answer='off_path',false);
  key_ := matter_scope_private.payer(j);
  IF p_action <> 'preview' THEN
    PERFORM 1 FROM public.jobs_ledger_invoices WHERE job_id=j.id ORDER BY id FOR SHARE;
    PERFORM 1 FROM public.jobs_ledger_payments WHERE job_id=j.id ORDER BY id FOR SHARE;
  END IF;
  SELECT jsonb_build_object(
    'id',j.id,'status',coalesce(j.status,'working'),'process',prior,'since',j.collections_at,
    'revenue',j.revenue,'payments_made',j.payments_made,'payer',key_,
    'name',j.job_name,'number',coalesce(nullif(j.click_number,''),j.hcp_number),
    'address',j.job_address,'last_work',coalesce(j.lien_last_work_on,j.last_work_date),
    'lien_blocked',lien_blocked,'note',j.collections_note,
    'reason',CASE WHEN prior LIKE 'dispute%' THEN (SELECT e.detail->>'note' FROM public.job_activity_events e
      WHERE e.job_id=j.id AND e.event_type='collections_change' ORDER BY e.occurred_at DESC LIMIT 1) END,
    'invoices',coalesce((SELECT jsonb_agg(jsonb_build_object('id',i.id,'job_id',i.job_id,'status',i.status,
      'amount',i.amount,'sequence_order',i.sequence_order,'billed_at',i.billed_at) ORDER BY i.sequence_order,i.id)
      FROM public.jobs_ledger_invoices i WHERE i.job_id=j.id),'[]'::jsonb),
    'payments',coalesce((SELECT jsonb_agg(jsonb_build_object('invoice_id',p.invoice_id,'job_id',p.job_id,
      'amount',p.amount) ORDER BY p.id) FROM public.jobs_ledger_payments p WHERE p.job_id=j.id),'[]'::jsonb)
  ) INTO snapshot;
  IF p_action='preview' THEN RETURN snapshot; END IF;
  IF snapshot IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'Job or billing changed. Refresh and review the move again.'; END IF;

  IF p_action='queue' THEN
    IF prior IS NOT NULL OR j.status IS DISTINCT FROM 'billed' OR coalesce(public.lien_billed_open(j.id,j.status,j.revenue,j.payments_made),0) <= 0
      THEN RAISE EXCEPTION 'Payment follow-up requires a billed job with a balance.'; END IF;
    RETURN public.set_job_collections_flag(j.id,true,reason);
  ELSIF p_action='lien' AND prior IS NULL THEN target := 'lien';
  ELSIF p_action='dispute' AND (prior IS NULL OR prior IN ('queue','lien')) THEN
    target := CASE prior WHEN 'queue' THEN 'dispute_queue' WHEN 'lien' THEN 'dispute_lien' ELSE 'dispute' END;
    IF key_ IS NULL OR key_='n:unnamed customer' THEN RAISE EXCEPTION 'Add a payer to this job before opening a dispute.'; END IF;
    SELECT * INTO m FROM public.legal_matters WHERE payer_key=key_ FOR UPDATE;
    IF m.id IS NOT NULL AND (m.closed_at IS NOT NULL OR m.stage NOT IN ('review','in_house','pulled')
        OR (m.claim_job_ids IS NOT NULL AND NOT j.id=ANY(m.claim_job_ids))
        OR (m.customer_id IS NOT NULL AND m.customer_id IS DISTINCT FROM coalesce(j.gc_customer_id,j.customer_id)))
      THEN RAISE EXCEPTION 'Review this payer in Legal Desk first. The existing case or job selection cannot be changed here.'; END IF;
    IF EXISTS (SELECT FROM public.legal_matter_jobs link JOIN public.legal_matters other ON other.id=link.matter_id
      WHERE link.job_id=j.id AND other.payer_key<>key_ AND other.closed_at IS NULL)
      THEN RAISE EXCEPTION 'Review the existing case for this job in Legal Desk.'; END IF;
    SELECT o_matter,o_error INTO matter,problem FROM public.legal_matter_ensure_open(key_,coalesce(j.gc_customer_id,j.customer_id),
      coalesce(nullif(m.payer_name,''),(SELECT name FROM public.customers WHERE id=coalesce(j.gc_customer_id,j.customer_id)),j.customer_name,''),ARRAY[j.id]);
    IF problem IS NOT NULL OR matter IS NULL OR (m.id IS NULL AND EXISTS (
      SELECT FROM public.legal_matters WHERE id=matter AND (stage<>'review' OR claim_job_ids IS NOT NULL)))
      THEN RAISE EXCEPTION 'The case changed. Review it in Legal Desk.'; END IF;
  ELSIF p_action='resume' AND prior IN ('dispute_queue','dispute_lien') THEN
    target := CASE WHEN prior='dispute_lien' THEN 'lien' ELSE 'queue' END;
    IF target='queue' AND (j.status IS DISTINCT FROM 'billed' OR coalesce(public.lien_billed_open(j.id,j.status,j.revenue,j.payments_made),0) <= 0) THEN RAISE EXCEPTION 'Return to the pipeline before changing billing.'; END IF;
  ELSIF p_action='return' AND prior IS NOT NULL THEN target := NULL;
  ELSE RAISE EXCEPTION 'Refresh this job and choose an available action.';
  END IF;
  IF target='lien' AND lien_blocked THEN RAISE EXCEPTION 'Review the in-kind or off-path decision in Lien Desk first.'; END IF;

  UPDATE public.jobs_ledger SET
    collections_at=CASE WHEN target IS NOT NULL THEN coalesce(CASE WHEN prior IS NOT NULL THEN j.collections_at END,changed_at) END,
    collections_by=CASE WHEN target IS NOT NULL THEN actor END,
    collections_process=nullif(target,'queue'),
    collections_note=CASE WHEN target IS NULL THEN NULL WHEN prior IS NULL THEN reason ELSE j.collections_note END,
    updated_at=changed_at WHERE id=j.id;
  INSERT INTO public.job_activity_events(job_id,event_type,occurred_at,actor_user_id,summary,detail,financial)
  VALUES (j.id,'collections_change',changed_at,actor,
    CASE WHEN target IS NULL THEN 'Returned from Collections to '||replace(coalesce(j.status,'working'),'_',' ')
      WHEN target='queue' THEN 'Resumed payment follow-up'
      WHEN target='lien' THEN 'Collections — lien or bond review'
      ELSE 'Collections — dispute opened in Legal Desk' END,
    jsonb_build_object('flagged',target IS NOT NULL,'prior',prior,'process',target,'note',reason,'matter_id',matter),true);
  RETURN jsonb_build_object('ok',true,'process',target,'matter_id',matter);
END $$;
REVOKE ALL ON FUNCTION public.job_collections_resolution(uuid,text,jsonb,text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.job_collections_resolution(uuid,text,jsonb,text) TO authenticated;

-- Manage jobs must start from the same automatic membership as the desk.
-- Preserve every existing archive, selection and plan-hash check.
DO $$
DECLARE
  existing text := pg_get_functiondef('public.legal_claim_jobs(text,jsonb)'::regprocedure);
  old_rule text := 'j.status=''billed'' AND j.collections_at IS NOT NULL AND j.uncollectible_at IS NULL';
  new_rule text := '((j.status=''billed'' AND j.collections_process IS NULL) OR j.collections_process LIKE ''dispute%'') AND j.collections_at IS NOT NULL AND j.uncollectible_at IS NULL';
BEGIN
  IF position(new_rule IN existing) > 0 THEN RETURN; END IF;
  IF array_length(string_to_array(existing,old_rule),1) <> 3 THEN RAISE EXCEPTION 'Review automatic claim membership first'; END IF;
  EXECUTE replace(existing,old_rule,new_rule);
END $$;

-- Match legalJobMoney on a review with no open bills, preserving existing money rules.
CREATE OR REPLACE FUNCTION matter_scope_private.balance(j public.jobs_ledger)
RETURNS numeric LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH payments AS (
    SELECT p.invoice_id, sum(p.amount) AS linked,
      sum(greatest(p.amount, 0)) AS positive, sum(greatest(-p.amount, 0)) AS refunds
    FROM public.jobs_ledger_payments p WHERE p.job_id = j.id GROUP BY p.invoice_id
  ), sent AS (
    SELECT i.*, greatest(i.amount - coalesce(p.linked, 0), 0) AS need,
      greatest(coalesce(p.linked, 0) - i.amount, 0) AS excess,
      CASE WHEN i.agreed_write_down_at IS NOT NULL
        THEN greatest(i.agreed_write_down_previous_amount - i.amount, 0) ELSE 0 END AS reduction
    FROM public.jobs_ledger_invoices i LEFT JOIN payments p ON p.invoice_id = i.id
    WHERE i.job_id = j.id AND i.status IN ('billed','paid')
  ), pool AS (
    SELECT coalesce(sum(reduction), 0) AS written_down,
      greatest(0, coalesce((SELECT positive FROM payments WHERE invoice_id IS NULL), 0)
        - greatest(0, j.revenue - sum(reduction + amount))) AS available,
      coalesce((SELECT refunds FROM payments WHERE invoice_id IS NULL), 0) AS refunds
    FROM sent
  ), rest AS (
    SELECT s.status, s.excess, s.need,
      greatest(0, s.need - greatest(0, p.available - coalesce(sum(s.need) OVER
        (ORDER BY s.sequence_order, s.billed_at, s.id ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0))) AS remaining
    FROM sent s CROSS JOIN pool p
  )
  SELECT CASE
    WHEN j.collections_process IS NOT NULL AND j.status='paid' THEN 0
    WHEN j.collections_process IS NOT NULL AND NOT EXISTS (SELECT FROM rest WHERE status='billed')
      AND (j.status IS DISTINCT FROM 'billed' OR EXISTS (SELECT FROM rest WHERE status='paid')) THEN 0
    WHEN EXISTS (SELECT FROM rest WHERE status = 'billed')
    THEN (SELECT sum(remaining) FROM rest WHERE status = 'billed')
      - greatest(0, available - (SELECT sum(need) FROM rest)) - (SELECT sum(excess) FROM rest) + refunds
    ELSE greatest(0, coalesce(j.revenue, 0) - written_down - coalesce(j.payments_made, 0)
      - coalesce((SELECT sum(remaining) FROM rest), 0)) END
  FROM pool
$$;
