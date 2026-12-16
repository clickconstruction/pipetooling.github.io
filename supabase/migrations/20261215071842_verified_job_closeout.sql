SET lock_timeout = '3s';

-- Private journal. The only writer is the gated closeout transition below.
CREATE TABLE IF NOT EXISTS public.job_closeout_runs (
  plan_hash text PRIMARY KEY CHECK (plan_hash ~ '^[a-f0-9]{64}$'),
  job_id uuid NOT NULL REFERENCES public.jobs_ledger(id),
  actor uuid NOT NULL REFERENCES public.users(id),
  plan jsonb NOT NULL,
  facts_hash text NOT NULL,
  phase text NOT NULL CHECK (phase IN ('reserved','ledger','done')),
  created_at timestamptz NOT NULL DEFAULT now(),
  credit_id text,
  ledger_at timestamptz,
  finished_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS job_closeout_pending ON public.job_closeout_runs(job_id)
  WHERE phase <> 'done' AND plan->>'action' <> 'lien_hold';
ALTER TABLE public.job_closeout_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.job_closeout_runs FROM PUBLIC, anon, authenticated, service_role;
DROP POLICY IF EXISTS closeout_internal ON public.job_closeout_runs;
CREATE POLICY closeout_internal ON public.job_closeout_runs FOR ALL TO authenticated, anon
  USING (false) WITH CHECK (false);

-- Keep historical sends, waiver copies and delivery events readable. Only a new
-- dispatch is stopped. Combined envelopes must clear every job they cover.
CREATE OR REPLACE FUNCTION public.lien_dispatch_blocks(p_jobs uuid[], p_sources uuid[] DEFAULT '{}')
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH sources AS (
    SELECT s, coalesce(i.job_id, f.job_id) job_id
    FROM unnest(p_sources) s
    LEFT JOIN job_lien_desk_items i ON i.id=s AND i.voided_at IS NULL
    LEFT JOIN job_lien_filings f ON f.id=s AND f.voided_at IS NULL
  ), jobs AS (
    SELECT unnest(p_jobs) id UNION SELECT job_id FROM sources
  ), reasons AS (
    SELECT j.id,
      CASE WHEN j.id IS NULL OR NOT EXISTS (SELECT 1 FROM jobs_ledger WHERE id=j.id)
           THEN 'Check the job and paper again.'
           WHEN EXISTS (SELECT 1 FROM job_lien_releases w WHERE w.job_id=j.id AND w.voided_at IS NULL
             AND w.form_type='unconditional_final' AND (w.signed_at IS NOT NULL OR w.status='signed'))
           THEN 'A signed unconditional final waiver is on file. Stop and review it.'
           WHEN EXISTS (SELECT 1 FROM job_lien_desk_items i WHERE i.job_id=j.id AND i.voided_at IS NULL
             AND i.status='held' AND i.hold_reason='call_first' AND i.hold_until IS NULL
             AND (cardinality(p_sources)=0 OR i.id=ANY(p_sources)))
           THEN 'This paper is on hold for a closeout review.'
           WHEN EXISTS (SELECT 1 FROM job_closeout_runs r WHERE r.job_id=j.id AND r.phase <> 'done')
           THEN 'A closeout is in progress. Verify the balance before mailing.'
      END reason
    FROM jobs j
  )
  SELECT CASE WHEN auth.role()='service_role' OR EXISTS (SELECT 1 FROM users WHERE id=auth.uid()
      AND role IN ('dev','master_technician','assistant','controller') AND archived_at IS NULL)
    THEN coalesce(jsonb_object_agg(coalesce(id::text,'unknown'),reason) FILTER (WHERE reason IS NOT NULL),'{}')
    ELSE '{"unknown":"Office access required."}'::jsonb END FROM reasons
$$;
REVOKE ALL ON FUNCTION public.lien_dispatch_blocks(uuid[],uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lien_dispatch_blocks(uuid[],uuid[]) TO authenticated, service_role;

-- Warnings stay separate from hard stops. A return or duplicate number
-- may be historical evidence and the office must still be able to record it.
CREATE OR REPLACE FUNCTION public.lien_run_review(p_jobs uuid[]) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public, pg_temp AS $$
  WITH jobs AS (SELECT DISTINCT unnest(p_jobs) j),
  warnings AS (
    SELECT j, concat_ws(' ',
      CASE WHEN EXISTS (SELECT FROM jobs_ledger_invoices b WHERE b.job_id=j AND b.stripe_invoice_id IS NOT NULL
        AND (b.stripe_invoice_status IN ('void','uncollectible') OR
          (b.stripe_invoice_status='paid') IS DISTINCT FROM (b.status='paid') OR
          (b.stripe_invoice_status='open' AND EXISTS (SELECT FROM jobs_ledger_payments p WHERE p.invoice_id=b.id))))
        THEN 'Check Stripe against the recorded payments.' END,
      CASE WHEN EXISTS (SELECT FROM mail_pieces m WHERE m.job_id=j AND m.kind LIKE 'lien_%'
        AND m.status='returned' AND m.resolved_at IS NULL)
        THEN 'Check returned mail before using this address.' END,
      CASE WHEN EXISTS (SELECT FROM job_lien_filings f CROSS JOIN LATERAL jsonb_array_elements(f.sends) s
        WHERE f.job_id=j AND f.voided_at IS NULL AND s->>'method'<>'email'
          AND nullif(btrim(s->>'tracking'),'') IS NOT NULL
        GROUP BY regexp_replace(upper(s->>'tracking'),'[^0-9A-Z]','','g') HAVING count(DISTINCT s->>'recipient')>1)
        THEN 'Two recipients have the same tracking number on file.' END
    ) message FROM jobs
  )
  SELECT jsonb_build_object('blocks',lien_dispatch_blocks(p_jobs,NULL),
    'warnings',coalesce(jsonb_object_agg(j,message) FILTER (WHERE message<>''),'{}')) FROM warnings
$$;
REVOKE ALL ON FUNCTION public.lien_run_review(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lien_run_review(uuid[]) TO authenticated, service_role;

-- Whitelist fields. Never return a contract link, signature, payment URL,
-- stored PDF or raw bank payload. Include both ends of a replaced deposit.
CREATE OR REPLACE FUNCTION public.job_closeout_facts(j uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE facts jsonb; owner_review jsonb;
BEGIN
  IF to_regprocedure('public.lien_owner_review(uuid)') IS NOT NULL THEN
    EXECUTE 'SELECT public.lien_owner_review($1)' INTO owner_review USING j;
  END IF;
  WITH RECURSIVE deposits(id) AS (
    SELECT mercury_transaction_id FROM jobs_ledger_payments WHERE job_id=j AND mercury_transaction_id IS NOT NULL
    UNION
    SELECT CASE WHEN r.mercury_transaction_id=d.id THEN r.replaced_by_mercury_transaction_id ELSE r.mercury_transaction_id END
    FROM deposits d JOIN mercury_transaction_ar_returned r
      ON (r.mercury_transaction_id=d.id OR r.replaced_by_mercury_transaction_id=d.id)
      AND r.replaced_by_mercury_transaction_id IS NOT NULL
  ), bank AS (
    SELECT t.id,t.status,t.posted_at,t.amount,t.currency,t.kind,t.counterparty_name,t.duplicate_of_transaction_id,
      mercury_bank_return_reason(t.status,t.posted_at,t.amount,t.kind,t.raw->>'reasonForFailure') bank_failure,
      r.returned,r.bank_reason,r.closed_reason,r.replaced_by_mercury_transaction_id,
      (SELECT coalesce(jsonb_agg(a ORDER BY a.id),'[]') FROM (
         SELECT id,job_id,invoice_id,amount,paid_on FROM jobs_ledger_payments WHERE mercury_transaction_id=t.id
       ) a) splits
    FROM deposits d JOIN mercury_transactions t ON t.id=d.id
    LEFT JOIN mercury_transaction_ar_returned r ON r.mercury_transaction_id=t.id
  ), bills AS (
    SELECT id,amount,status,stripe_invoice_id,stripe_mode,stripe_invoice_status,bill_to_stripe_customer_id,
      billed_at,agreed_write_down_at,lien_offer_pct,lien_offer_credit_note_id,fee_lines,retainage_release
    FROM jobs_ledger_invoices WHERE job_id=j
  ), payments AS (
    SELECT id,amount,invoice_id,paid_on,payment_type,reference_number,mercury_transaction_id,stripe_credit_note_id
    FROM jobs_ledger_payments WHERE job_id=j
  ), lines AS (
    SELECT id,name,count,line_unit_price,line_kind,invoice_id,source_estimate_id,discount_pct
    FROM jobs_ledger_fixtures WHERE job_id=j
  ), evidence AS (
    SELECT id,'contract' source,status::text,fields->'amount_cents' amount_cents,updated_at,
      (status='signed' AND voided_at IS NULL AND superseded_by IS NULL AND kind='contract'
       AND (signed_at IS NOT NULL OR paper_signed_on IS NOT NULL)) eligible
    FROM job_contracts WHERE job_id=j
    UNION ALL
    SELECT id,'estimate',status::text,to_jsonb(total_cents),updated_at,status='customer_accepted' AND doc_kind='estimate'
    FROM estimates WHERE job_ledger_id=j OR contract_job_id=j
  ), papers AS (
    SELECT id,kind,status,months,printed_at,signed_at,held_at,hold_reason,voided_at,sent_at,sent_filing_id,
      updated_at,mailed_copies <> '[]'::jsonb has_copies,
      (SELECT plan#>>'{request,reason}' FROM job_closeout_runs WHERE job_id=j AND plan->>'action'='lien_hold'
        AND plan#>>'{request,item_id}'=job_lien_desk_items.id::text AND phase='done'
        ORDER BY finished_at DESC LIMIT 1) last_review_reason,
      coalesce(fields#>>'{notice,claimAmount}',fields->>'claimAmount') claim,
      encode(sha256(convert_to(fields::text,'UTF8')),'hex') revision
    FROM job_lien_desk_items WHERE job_id=j
  ), filings AS (
    SELECT id,kind,months_covered,amount,printed_claim,filed_at,recording_number,served_at,serve_due,voided_at,
      document_url IS NOT NULL has_copy,
      (SELECT jsonb_agg(jsonb_build_object('recipient',s->>'recipient','tracking',s->>'tracking',
        'method',s->>'method','sent_on',s->>'sent_on','receipt',coalesce(s->>'receipt_url',s->>'receiptUrl','')<>''))
        FROM jsonb_array_elements(sends) s) sends
    FROM job_lien_filings WHERE job_id=j
  ), mail AS (
    SELECT id,source_ids,recipient,kind,status,usps_tracking,mailed_at,delivered_at,resolved_at,
      certification_path IS NOT NULL proof,provider_message_id IS NOT NULL submitted
    FROM mail_pieces WHERE kind LIKE 'lien_%' AND (job_id=j OR source_ids && ARRAY(SELECT id FROM papers)
      OR source_ids && ARRAY(SELECT id FROM filings))
  ), waivers AS (
    SELECT id,status,form_type,amount,signed_at,voided_at,through_date,invoice_ids FROM job_lien_releases WHERE job_id=j
  )
  SELECT jsonb_build_object(
    'job',jsonb_build_object('id',l.id,'name',l.job_name,'status',l.status,'revenue',l.revenue,'paid',l.payments_made,
      'customer_live',c.stripe_customer_id,'customer_test',c.stripe_customer_id_test,
      'uncollectible',l.uncollectible_at,'billing_only',l.billing_only,'last_work',l.lien_last_work_on,
      'contract_end',l.lien_contract_ended_on,'retained',l.lien_retainage_held,
      'consolidated',EXISTS(SELECT 1 FROM job_bill_consolidations WHERE job_id=j)),
    'property',jsonb_build_object('id',a.id,'address',l.job_address,'parcel',a.parcel_id,'county',a.county,
      'kind',a.property_kind,'owner',coalesce(o.owner_name,a.owner_name),'company',coalesce(o.company_name,a.owner_company),
      'mailing',coalesce(o.mailing_address,a.owner_mailing_address),'confirmed_at',a.owner_confirmed_at,
      'owner_review',owner_review,'override_at',o.updated_at,'updated_at',a.updated_at),
    'deadlines',(SELECT jsonb_agg(jsonb_build_object('month',m,'notice',lien_notice_deadline(m,a.property_kind),
      'filing',lien_filing_deadline(m,a.property_kind)) ORDER BY m) FROM
      (SELECT DISTINCT unnest(months) m FROM papers) mm WHERE m ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    'claim_correction',(SELECT to_jsonb(q) FROM job_lien_claim_corrections q WHERE job_id=j),
    'bank',(SELECT coalesce(jsonb_agg(x ORDER BY x.id),'[]') FROM bank x),
    'bills',(SELECT coalesce(jsonb_agg(x ORDER BY x.id),'[]') FROM bills x),
    'payments',(SELECT coalesce(jsonb_agg(x ORDER BY x.id),'[]') FROM payments x),
    'lines',(SELECT coalesce(jsonb_agg(x ORDER BY x.id),'[]') FROM lines x),
    'evidence',(SELECT coalesce(jsonb_agg(x ORDER BY x.id),'[]') FROM evidence x),
    'papers',(SELECT coalesce(jsonb_agg(x ORDER BY x.id),'[]') FROM papers x),
    'filings',(SELECT coalesce(jsonb_agg(x ORDER BY x.id),'[]') FROM filings x),
    'mail',(SELECT coalesce(jsonb_agg(x ORDER BY x.id),'[]') FROM mail x),
    'waivers',(SELECT coalesce(jsonb_agg(x ORDER BY x.id),'[]') FROM waivers x)
  ) INTO facts
  FROM jobs_ledger l LEFT JOIN customer_addresses a ON a.id=l.customer_address_id
  LEFT JOIN job_property_owners o ON o.job_id=l.id
  LEFT JOIN customers c ON c.id=CASE WHEN l.bill_to_party='gc' THEN l.gc_customer_id ELSE l.customer_id END
  WHERE l.id=j;
  IF facts IS NULL THEN RAISE EXCEPTION 'Job not found'; END IF;
  RETURN facts;
END $$;
REVOKE ALL ON FUNCTION public.job_closeout_facts(uuid) FROM PUBLIC, anon, authenticated, service_role;


-- The signed webhook can update the cached Stripe status between the paid
-- mark and finish. Ignore only that transition on that invoice. The edge
-- verifies the actual Stripe invoice at every step.
CREATE OR REPLACE FUNCTION public.closeout_revision(f jsonb, paid_bill uuid DEFAULT NULL) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT encode(sha256(convert_to((CASE WHEN paid_bill IS NULL THEN f ELSE
    jsonb_set(f,'{bills}',(SELECT jsonb_agg(CASE WHEN b->>'id'=paid_bill::text
      AND b->>'stripe_invoice_status' IN ('open','paid') THEN b-'stripe_invoice_status' ELSE b END ORDER BY b->>'id')
      FROM jsonb_array_elements(f->'bills') b)) END)::text,'UTF8')),'hex')
$$;
REVOKE ALL ON FUNCTION public.closeout_revision(jsonb,uuid) FROM PUBLIC, anon, authenticated, service_role;

-- No generic UPDATE or user-provided SQL. Every transition re-reads the
-- actor and compares the entire reviewed snapshot under the same job lock.
CREATE OR REPLACE FUNCTION public.dev_closeout_step(
  p_job uuid, p_actor uuid, p_step text, p_hash text DEFAULT NULL,
  p_plan jsonb DEFAULT NULL, p_credit text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  r job_closeout_runs%rowtype;
  f jsonb;
  x jsonb;
  rev text;
  actor_name text;
  bill uuid;
  item uuid;
  cut numeric;
  previous_mail uuid[];
  target numeric;
  it job_lien_desk_items%rowtype;
BEGIN
  SELECT name INTO actor_name FROM users WHERE id=p_actor AND role='dev' AND archived_at IS NULL
    AND NOT coalesce(is_digital_twin,false) AND NOT coalesce(is_sample,false) AND NOT coalesce(read_only,false);
  IF NOT FOUND THEN RAISE EXCEPTION 'An active developer is required'; END IF;
  IF p_step <> 'read' THEN
    PERFORM 1 FROM jobs_ledger WHERE id=p_job FOR UPDATE;
    PERFORM 1 FROM jobs_ledger_invoices WHERE job_id=p_job ORDER BY id FOR UPDATE;
    PERFORM 1 FROM jobs_ledger_fixtures WHERE job_id=p_job ORDER BY id FOR UPDATE;
    PERFORM 1 FROM mercury_transactions WHERE id IN (SELECT mercury_transaction_id FROM jobs_ledger_payments
      WHERE job_id=p_job) ORDER BY id FOR UPDATE;
    PERFORM 1 FROM jobs_ledger_payments WHERE job_id=p_job OR mercury_transaction_id IN
      (SELECT mercury_transaction_id FROM jobs_ledger_payments WHERE job_id=p_job) ORDER BY id FOR UPDATE;
    PERFORM 1 FROM job_lien_desk_items WHERE job_id=p_job ORDER BY id FOR UPDATE;
    PERFORM 1 FROM job_contracts WHERE job_id=p_job ORDER BY id FOR SHARE;
    PERFORM 1 FROM estimates WHERE job_ledger_id=p_job OR contract_job_id=p_job ORDER BY id FOR SHARE;
  END IF;
  f:=job_closeout_facts(p_job);
  SELECT * INTO r FROM job_closeout_runs WHERE plan_hash=p_hash;
  IF FOUND AND (r.actor<>p_actor OR r.job_id<>p_job OR (p_step<>'read' AND r.plan IS DISTINCT FROM p_plan)) THEN
    RAISE EXCEPTION 'Different actor, job or payload';
  END IF;
  rev:=closeout_revision(f,CASE WHEN r.phase='ledger' THEN (r.plan#>>'{request,invoice_id}')::uuid END);
  IF p_step='read' THEN
    RETURN jsonb_build_object('facts',f,'revision',rev,'run',CASE WHEN r.phase IS NOT NULL THEN to_jsonb(r) END,
      'pending',(SELECT jsonb_build_object('phase',phase,'started',created_at,'action',plan->>'action',
        'credit_id',credit_id,'ledger_at',ledger_at,'actor',actor) FROM job_closeout_runs
        WHERE job_id=p_job AND phase<>'done' ORDER BY created_at LIMIT 1));
  END IF;
  IF r.phase='done' THEN RETURN to_jsonb(r); END IF;
  IF r.phase IS NULL THEN
    IF p_step<>'reserve' OR p_plan->>'revision' IS DISTINCT FROM rev OR p_plan#>>'{request,job_id}' IS DISTINCT FROM p_job::text
      OR p_plan->>'action' NOT IN ('job_closeout','billing_correction','stripe_reconciliation','lien_close_paid','lien_hold')
      THEN RAISE EXCEPTION 'Stale closeout. Preview again'; END IF;
    INSERT INTO job_closeout_runs(plan_hash,job_id,actor,plan,facts_hash,phase)
      VALUES(p_hash,p_job,p_actor,p_plan,rev,'reserved') RETURNING * INTO r;
  END IF;
  IF r.facts_hash<>rev THEN RAISE EXCEPTION 'The closeout evidence changed. Stop for review'; END IF;
  -- No external hop for a hold or a paper-only close. Commit that change with its reservation.
  IF p_step='reserve' THEN
    IF r.plan->>'action' IN ('lien_hold','lien_close_paid') THEN p_step:='finish';
    ELSE RETURN to_jsonb(r); END IF;
  END IF;
  x:=r.plan->'request';
  bill:=(x->>'invoice_id')::uuid;
  item:=(x->>'item_id')::uuid;
  cut:=coalesce((x->>'reduce_cents')::numeric,0)/100;
  target:=(x->>'agreed_cents')::numeric/100;

  IF item IS NOT NULL THEN
    SELECT * INTO it FROM job_lien_desk_items WHERE job_id=p_job AND id=item AND voided_at IS NULL
      AND sent_at IS NULL AND sent_filing_id IS NULL AND status IN ('drafted','awaiting_approval','approved','held')
      AND kind IN ('notice_53_056','retainage_53_057','affidavit') AND mailed_copies='[]'::jsonb;
    IF NOT FOUND OR EXISTS (SELECT FROM mail_pieces WHERE item=ANY(source_ids)
        AND (status NOT IN ('prepared','failed') OR provider_message_id IS NOT NULL OR mailed_at IS NOT NULL))
      OR EXISTS (SELECT FROM job_lien_filings WHERE job_id=p_job AND voided_at IS NULL AND kind=it.kind
        AND (kind='affidavit' OR coalesce(cardinality(months_covered),0)=0 OR coalesce(cardinality(it.months),0)=0
          OR months_covered && it.months)) THEN RAISE EXCEPTION 'Missing, mailed, filed or inactive paper'; END IF;
  END IF;

  IF p_step='ledger' THEN
    IF r.phase='ledger' THEN RETURN to_jsonb(r); END IF;
    IF bill IS NULL OR x->'approve_ledger' IS DISTINCT FROM 'true'::jsonb OR target IS NULL
      OR NOT EXISTS (SELECT 1 FROM jobs_ledger WHERE id=p_job AND revenue-cut=target AND payments_made=target
          AND status IN ('billed','paid') AND uncollectible_at IS NULL)
      OR NOT EXISTS (SELECT 1 FROM jobs_ledger_invoices b WHERE id=bill AND job_id=p_job
          AND (status='billed' OR (status='paid' AND cut=0))
          AND amount-cut=(SELECT sum(amount) FROM jobs_ledger_payments WHERE job_id=p_job AND invoice_id=bill))
      OR EXISTS (SELECT FROM jobs_ledger_invoices WHERE job_id=p_job AND id<>bill AND status<>'paid')
      OR EXISTS (SELECT FROM jobs_ledger_payments p LEFT JOIN mercury_transactions t ON t.id=p.mercury_transaction_id
         LEFT JOIN mercury_transaction_ar_returned a ON a.mercury_transaction_id=t.id WHERE p.job_id=p_job
         AND (t.id IS NULL OR t.duplicate_of_transaction_id IS NOT NULL OR t.posted_at IS NULL OR t.posted_at>now()
           OR t.status NOT IN ('sent','posted') OR upper(t.currency) IS DISTINCT FROM 'USD' OR a.returned
           OR t.amount < (SELECT sum(amount) FROM jobs_ledger_payments WHERE mercury_transaction_id=t.id)))
    THEN RAISE EXCEPTION 'Ledger or verified deposit conflict'; END IF;
    IF cut>0 THEN
      IF NOT EXISTS (SELECT FROM jsonb_array_elements(f->'evidence') e WHERE e->>'id'=x->>'evidence_id'
        AND e->>'eligible'='true' AND (e->>'amount_cents')::numeric=target*100)
        THEN RAISE EXCEPTION 'Agreement evidence required'; END IF;
      UPDATE jobs_ledger_fixtures SET line_unit_price=line_unit_price-cut WHERE id=(x->>'line_id')::uuid
        AND job_id=p_job AND count=1 AND line_unit_price>=cut AND line_kind='work'
        AND (invoice_id=bill OR invoice_id IS NULL);
      IF NOT FOUND THEN RAISE EXCEPTION 'Source line changed'; END IF;
    END IF;
    UPDATE jobs_ledger_invoices SET amount=amount-cut,status='paid',
      agreed_write_down_previous_amount=CASE WHEN cut>0 THEN amount ELSE agreed_write_down_previous_amount END,
      agreed_write_down_at=CASE WHEN cut>0 THEN now() ELSE agreed_write_down_at END,
      agreed_write_down_by=CASE WHEN cut>0 THEN p_actor ELSE agreed_write_down_by END,
      agreed_write_down_note=CASE WHEN cut>0 THEN x->>'reason' ELSE agreed_write_down_note END,
      agreed_write_down_stripe_credit_note_id=coalesce(p_credit,agreed_write_down_stripe_credit_note_id)
      WHERE id=bill AND job_id=p_job AND (status<>'paid' OR p_credit IS NOT NULL);
    SELECT array_agg(id) INTO previous_mail FROM paid_job_email_queue WHERE job_ledger_id=p_job;
    UPDATE jobs_ledger SET revenue=target,status='paid' WHERE id=p_job AND (status<>'paid' OR revenue<>target);
    -- Remove only the queue entry just generated in this transaction.
    DELETE FROM paid_job_email_queue WHERE job_ledger_id=p_job AND kind='paid_in_full' AND sent_at IS NULL
      AND queued_at=now() AND id<>ALL(coalesce(previous_mail,'{}'));
    f:=job_closeout_facts(p_job);
    IF (f#>>'{job,paid}')::numeric<>target OR (f#>>'{job,revenue}')::numeric<>target
      OR EXISTS (SELECT FROM jobs_ledger_invoices WHERE job_id=p_job AND status<>'paid')
      THEN RAISE EXCEPTION 'Ledger did not settle exactly'; END IF;
    UPDATE job_closeout_runs SET phase='ledger',ledger_at=now(),facts_hash=closeout_revision(f,bill),credit_id=p_credit
      WHERE plan_hash=p_hash RETURNING * INTO r;
  ELSIF p_step='finish' THEN
    IF bill IS NOT NULL THEN
      IF r.phase<>'ledger' THEN RAISE EXCEPTION 'Ledger verification required'; END IF;
      UPDATE jobs_ledger_invoices SET stripe_invoice_status='paid'
        WHERE id=bill AND job_id=p_job AND stripe_invoice_id IS NOT NULL AND stripe_invoice_status IS DISTINCT FROM 'paid';
    END IF;
    IF r.plan->>'action'='lien_hold' THEN
      UPDATE job_lien_desk_items SET status='held',hold_reason='call_first',
        held_by=p_actor,held_at=now(),hold_until=NULL WHERE id=item AND job_id=p_job;
    ELSIF item IS NOT NULL THEN
      IF NOT EXISTS (SELECT FROM jobs_ledger WHERE id=p_job AND revenue=payments_made AND revenue>0)
         OR EXISTS (SELECT FROM jobs_ledger_invoices WHERE job_id=p_job AND status<>'paid')
         THEN RAISE EXCEPTION 'Outstanding balance'; END IF;
      UPDATE job_lien_desk_items SET voided_at=now(), fields=fields || jsonb_build_object('runClosedPaid',
        jsonb_build_object('at',now(),'by',p_actor,'byName',actor_name,'printedAt',printed_at,
          'paperClaim',r.plan->'claim','reason',x->>'reason','plan',p_hash)) WHERE id=item AND job_id=p_job;
    END IF;
    UPDATE job_closeout_runs SET phase='done',finished_at=now() WHERE plan_hash=p_hash RETURNING * INTO r;
  ELSE RAISE EXCEPTION 'Unknown transition'; END IF;
  RETURN to_jsonb(r);
END $$;
REVOKE ALL ON FUNCTION public.dev_closeout_step(uuid,uuid,text,text,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.dev_closeout_step(uuid,uuid,text,text,jsonb,text) TO service_role;

-- Protect the existing desk button too. Only a new paid close is checked.
-- Old evidence may be read, annotated or corrected without running this test.
CREATE OR REPLACE FUNCTION public.guard_paid_paper_close() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF OLD.status NOT IN ('drafted','awaiting_approval','approved','held') OR OLD.sent_at IS NOT NULL
    OR OLD.sent_filing_id IS NOT NULL OR OLD.mailed_copies<>'[]'::jsonb
    OR NEW.job_id IS DISTINCT FROM OLD.job_id OR NEW.kind IS DISTINCT FROM OLD.kind
    OR NEW.fields-'runClosedPaid' IS DISTINCT FROM OLD.fields-'runClosedPaid'
    OR NOT EXISTS (SELECT FROM jobs_ledger WHERE id=OLD.job_id AND payments_made>=revenue AND revenue>0)
    OR EXISTS (SELECT FROM jobs_ledger_invoices b WHERE b.job_id=OLD.job_id AND b.status<>'paid'
      AND b.amount>coalesce((SELECT sum(amount) FROM jobs_ledger_payments WHERE invoice_id=b.id),0))
    OR EXISTS (SELECT FROM mail_pieces WHERE OLD.id=ANY(source_ids)
      AND (status NOT IN ('prepared','failed') OR provider_message_id IS NOT NULL OR mailed_at IS NOT NULL))
    OR EXISTS (SELECT FROM job_lien_filings WHERE job_id=OLD.job_id AND voided_at IS NULL AND kind=OLD.kind
      AND (kind='affidavit' OR coalesce(cardinality(months_covered),0)=0 OR coalesce(cardinality(OLD.months),0)=0
        OR months_covered && OLD.months))
    THEN RAISE EXCEPTION 'Check the balance and mailing or filing history before closing this paper'; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_paid_paper_close() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS guard_paid_paper_close ON public.job_lien_desk_items;
CREATE TRIGGER guard_paid_paper_close BEFORE UPDATE ON public.job_lien_desk_items
  FOR EACH ROW WHEN (OLD.voided_at IS NULL AND NEW.voided_at IS NOT NULL AND NEW.fields ? 'runClosedPaid')
  EXECUTE FUNCTION public.guard_paid_paper_close();

SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
