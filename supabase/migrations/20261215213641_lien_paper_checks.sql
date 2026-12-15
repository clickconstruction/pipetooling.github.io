SET lock_timeout = '3s';

-- Append-only evidence. A correction retains the previous per-copy record.
CREATE TABLE IF NOT EXISTS public.lien_paper_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES public.jobs_ledger(id) ON DELETE CASCADE,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor uuid DEFAULT auth.uid(),
  kind text NOT NULL CHECK (kind IN ('review','envelope')),
  detail jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS lien_paper_events_job ON public.lien_paper_events(job_id,kind,recorded_at DESC);
ALTER TABLE public.lien_paper_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.lien_paper_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.lien_paper_events TO authenticated;
DROP POLICY IF EXISTS office_read ON public.lien_paper_events;
CREATE POLICY office_read ON public.lien_paper_events FOR SELECT TO authenticated USING (
  public.is_dev() OR public.is_assistant() OR EXISTS (SELECT FROM public.users WHERE id=auth.uid() AND role='master_technician')
);
-- No direct writes for any role. Only the triggers and validated review can append.
DROP POLICY IF EXISTS no_direct_write ON public.lien_paper_events;
CREATE POLICY no_direct_write ON public.lien_paper_events FOR ALL TO authenticated USING (false) WITH CHECK (false);

CREATE OR REPLACE FUNCTION public.lien_number_key(s jsonb) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE WHEN s->>'method' IN ('certified_mail','traceable_courier')
    THEN nullif(regexp_replace(upper(s->>'tracking'),'[^A-Z0-9]','','g'),'') END
$$;

-- A packet replicated on several jobs is one envelope per recipient. A provider piece or
-- the normalized name and address on a single mailing day can also identify that envelope.
CREATE OR REPLACE FUNCTION public.lien_number_collision(f public.job_lien_filings, s jsonb)
RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT FROM public.job_lien_filings other
    CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(other.sends)='array' THEN other.sends ELSE '[]' END) t
    WHERE other.voided_at IS NULL AND public.lien_number_key(t)=public.lien_number_key(s)
    AND (other.id<>f.id OR (t->>'recipient',t->>'destination',t->>'sent_on',t->>'method',t->>'piece_id')
      IS DISTINCT FROM (s->>'recipient',s->>'destination',s->>'sent_on',s->>'method',s->>'piece_id'))
    AND NOT coalesce(t->>'recipient'=s->>'recipient' AND (
      (other.packet_id=f.packet_id AND other.kind=f.kind AND t->>'sent_on'=s->>'sent_on'
        AND t->>'method'=s->>'method' AND t->>'piece_id' IS NOT DISTINCT FROM s->>'piece_id'
        AND t->>'destination' IS NOT DISTINCT FROM s->>'destination')
      OR (nullif(t->>'piece_id','')=s->>'piece_id' AND EXISTS (
        SELECT FROM public.mail_pieces m WHERE m.id::text=s->>'piece_id' AND m.recipient=s->>'recipient'
          AND m.source_ids @> ARRAY[other.id,f.id]))
      OR (nullif(t->>'destination','')=s->>'destination' AND t->>'sent_on'=s->>'sent_on'
        AND t->>'method'=s->>'method' AND t->>'piece_id' IS NOT DISTINCT FROM s->>'piece_id')
    ),false)
  )
$$;
REVOKE ALL ON FUNCTION public.lien_number_collision(public.job_lien_filings,jsonb) FROM PUBLIC,anon,authenticated;

-- Only the local filing and recipient are returned, never data about a different job.
CREATE OR REPLACE FUNCTION public.lien_tracking_conflicts(p_job uuid)
RETURNS TABLE(filing_id uuid, recipient text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT f.id,s->>'recipient' FROM public.job_lien_filings f
  CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(f.sends)='array' THEN f.sends ELSE '[]' END) s
  WHERE f.job_id=p_job AND f.voided_at IS NULL AND public.lien_number_key(s) IS NOT NULL
    AND EXISTS (SELECT FROM public.users WHERE id=auth.uid() AND role IN ('dev','master_technician','assistant','controller')
      AND archived_at IS NULL AND NOT coalesce(is_digital_twin,false))
    AND public.lien_number_collision(f,s)
$$;
REVOKE ALL ON FUNCTION public.lien_tracking_conflicts(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.lien_tracking_conflicts(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_lien_envelopes() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s jsonb; previous jsonb := '[]'; k text;
BEGIN
  IF TG_OP='UPDATE' AND jsonb_typeof(OLD.sends)='array' THEN previous:=OLD.sends; END IF;
  IF NEW.voided_at IS NULL AND jsonb_typeof(NEW.sends)='array' THEN
    FOR s IN SELECT x FROM jsonb_array_elements(NEW.sends) x WHERE public.lien_number_key(x) IS NOT NULL ORDER BY public.lien_number_key(x)
    LOOP
      k:=public.lien_number_key(s);
      -- Receipt-only edits on an old conflict must not erase history or prevent accurate recording.
      IF TG_OP='UPDATE' AND OLD.voided_at IS NULL AND NEW.packet_id IS NOT DISTINCT FROM OLD.packet_id
        AND NEW.job_id=OLD.job_id AND EXISTS (SELECT FROM jsonb_array_elements(previous) t
          WHERE public.lien_number_key(t)=k AND t->>'recipient'=s->>'recipient'
          AND t->>'destination' IS NOT DISTINCT FROM s->>'destination' AND t->>'piece_id' IS NOT DISTINCT FROM s->>'piece_id'
          AND t->>'method'=s->>'method' AND t->>'sent_on' IS NOT DISTINCT FROM s->>'sent_on') THEN CONTINUE; END IF;
      PERFORM pg_advisory_xact_lock(hashtextextended('lien-envelope-'||k,0));
      IF public.lien_number_collision(NEW,s) THEN
        RAISE EXCEPTION 'Tracking ending % already belongs to another envelope. Check each receipt or leave this number blank and add it later.',right(k,4);
      END IF;
    END LOOP;
  END IF;
  IF NEW.sends IS DISTINCT FROM previous AND (NEW.sends <> '[]' OR previous <> '[]') THEN
    INSERT INTO public.lien_paper_events(job_id,kind,detail)
      VALUES (NEW.job_id,'envelope',jsonb_build_object('filing',NEW.id,'packet',NEW.packet_id,'before',previous,'after',NEW.sends));
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS lien_envelopes_guard ON public.job_lien_filings;
CREATE TRIGGER lien_envelopes_guard AFTER INSERT OR UPDATE OF sends,packet_id,voided_at,job_id ON public.job_lien_filings
FOR EACH ROW EXECUTE FUNCTION public.guard_lien_envelopes();

-- One server snapshot for the comparison, its signed-off version and the write-time guard.
CREATE OR REPLACE FUNCTION public.lien_paper_facts(jid uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'first', j.first_work_date, 'last', j.last_work_date, 'hand', j.lien_last_work_on, 'note', j.lien_last_work_note,
    'sub',j.gc_customer_id IS NOT NULL, 'paid',j.payments_made, 'price',j.revenue,
    'amount',round((public.lien_billed_open(j.id,j.status,j.revenue,j.payments_made)-coalesce(c.amount_off,0))::numeric,2),
    'filed',EXISTS (SELECT FROM public.job_lien_filings f WHERE f.job_id=j.id AND f.kind='affidavit' AND f.filed_at IS NOT NULL AND f.voided_at IS NULL),
    'notices',coalesce((SELECT jsonb_agg(jsonb_build_object('id',f.id,'amount',f.amount,'printed',f.printed_claim,
      'packet',f.packet_id,'months',f.months_covered,'fields',f.fields,'sends',f.sends,'url',f.document_url,
      'conflict',EXISTS (SELECT FROM jsonb_array_elements(CASE WHEN jsonb_typeof(f.sends)='array' THEN f.sends ELSE '[]' END) s
        WHERE public.lien_number_key(s) IS NOT NULL AND public.lien_number_collision(f,s)),
      'copies',(SELECT jsonb_agg(i.mailed_copies ORDER BY i.id) FROM public.job_lien_desk_items i WHERE i.sent_filing_id=f.id),
      'pieces',(SELECT jsonb_agg(jsonb_build_array(m.id,m.recipient,m.status,m.delivery_status,m.usps_tracking,m.pdf_path,m.resolved_at) ORDER BY m.id)
        FROM public.mail_pieces m WHERE m.source_ids @> ARRAY[f.id])) ORDER BY f.id)
      FROM public.job_lien_filings f WHERE f.job_id=j.id AND f.kind='notice_53_056' AND f.voided_at IS NULL),'[]'::jsonb),
    'basis',md5(jsonb_build_array(j.job_address,j.customer_id,j.gc_customer_id,j.customer_address_id,j.service_type_id,
      to_jsonb(a),to_jsonb(o),gc.name,gc.address,to_jsonb(c),to_jsonb(h),
      (SELECT jsonb_agg(to_jsonb(b) ORDER BY b.id) FROM public.jobs_ledger_invoices b WHERE b.job_id=j.id))::text))
  FROM public.jobs_ledger j LEFT JOIN public.customer_addresses a ON a.id=j.customer_address_id
  LEFT JOIN public.job_property_owners o ON o.job_id=j.id LEFT JOIN public.customers gc ON gc.id=j.gc_customer_id
  LEFT JOIN public.job_lien_claim_corrections c ON c.job_id=j.id LEFT JOIN public.job_lien_affidavit_months h ON h.job_id=j.id
  WHERE j.id=jid
$$;
REVOKE ALL ON FUNCTION public.lien_paper_facts(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.lien_paper_check(p_job uuid, p_paper jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE facts jsonb; review jsonb; token text;
BEGIN
  IF NOT EXISTS (SELECT FROM public.users WHERE id=auth.uid() AND role IN ('dev','master_technician','assistant','controller')
    AND archived_at IS NULL AND NOT coalesce(is_digital_twin,false)) THEN RAISE EXCEPTION 'Office review required'; END IF;
  facts:=public.lien_paper_facts(p_job);
  IF facts IS NULL THEN RAISE EXCEPTION 'Reload the job'; END IF;
  token:=md5(facts::text);
  SELECT detail INTO review FROM public.lien_paper_events WHERE job_id=p_job AND kind='review' ORDER BY recorded_at DESC LIMIT 1;
  RETURN facts || jsonb_build_object('token',token,'review',review,
    'current',coalesce(review->>'token'=token AND review->'paper'=p_paper AND NOT (facts->>'filed')::boolean,false));
END $$;

CREATE OR REPLACE FUNCTION public.record_lien_paper_review(p_job uuid, p_paper jsonb, p_token text, p_scope text, p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE facts jsonb; actual date; first_day date;
BEGIN
  PERFORM 1 FROM public.jobs_ledger WHERE id=p_job FOR UPDATE;
  facts:=public.lien_paper_check(p_job,p_paper);
  actual:=coalesce(facts->>'hand',facts->>'last')::date;
  first_day:=(facts->>'first')::date;
  IF facts->>'token' IS DISTINCT FROM p_token OR (facts->>'filed')::boolean THEN RAISE EXCEPTION 'Paper changed or already filed. Refresh and compare again.'; END IF;
  IF p_scope IS NULL OR p_scope NOT IN ('original','additional','separate','repair') OR length(btrim(coalesce(p_reason,'')))<20
    OR EXISTS (SELECT FROM public.users WHERE id=auth.uid() AND (read_only OR is_sample)) THEN RAISE EXCEPTION 'Document the scope, sources and resolution first.'; END IF;
  IF actual IS NULL OR actual>public.app_today() OR first_day>actual
    OR (p_paper->>'workStart') IS NULL OR (p_paper->>'workStart')::date>actual
    OR (facts->>'sub')::boolean AND p_paper->>'form'='short' AND nullif(btrim(p_paper->>'workMonthsWords'),'') IS NULL OR actual IS DISTINCT FROM (p_paper->>'workEnd')::date
    OR (first_day IS NOT NULL AND first_day IS DISTINCT FROM (p_paper->>'workStart')::date)
    OR (p_scope IN ('separate','repair') AND (facts->>'hand' IS NULL OR actual >= (facts->>'last')::date))
    THEN RAISE EXCEPTION 'Verify actual work days. Set the last day for this scope before proceeding.'; END IF;
  IF NOT coalesce((facts->>'amount')::numeric>0 AND (p_paper->>'unpaidAmount')::numeric=(facts->>'amount')::numeric,false)
    OR ((facts->>'sub')::boolean AND (jsonb_array_length(facts->'notices')=0 OR EXISTS
       (SELECT FROM jsonb_array_elements(facts->'notices') n WHERE (n->>'conflict')::boolean)))
    THEN RAISE EXCEPTION 'Refresh the claim and resolve missing notices or duplicate tracking before approval.'; END IF;
  INSERT INTO public.lien_paper_events(job_id,kind,detail) VALUES
    (p_job,'review',jsonb_build_object('token',p_token,'paper',p_paper,'scope',p_scope,'reason',btrim(p_reason),'facts',facts-'review'-'current'));
END $$;
REVOKE ALL ON FUNCTION public.lien_paper_check(uuid,jsonb), public.record_lien_paper_review(uuid,jsonb,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.lien_paper_check(uuid,jsonb), public.record_lien_paper_review(uuid,jsonb,text,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_lien_paper_review() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE facts jsonb; review jsonb;
BEGIN
  IF NEW.kind<>'affidavit' OR NEW.voided_at IS NOT NULL OR NEW.status='sent' THEN RETURN NEW; END IF;
  -- Voiding a filing can restore an existing approval by hand or by trigger.
  IF TG_OP='UPDATE' AND OLD.status='sent' AND NEW.status='approved' AND OLD.approved_at IS NOT NULL
    AND (NEW.job_id,NEW.kind,NEW.fields,NEW.months,NEW.approved_at,NEW.approved_by,NEW.approval_mode,NEW.signed_at,NEW.printed_at)
      IS NOT DISTINCT FROM (OLD.job_id,OLD.kind,OLD.fields,OLD.months,OLD.approved_at,OLD.approved_by,OLD.approval_mode,OLD.signed_at,OLD.printed_at)
    AND EXISTS (SELECT FROM public.job_lien_filings WHERE id=OLD.sent_filing_id AND voided_at IS NOT NULL)
    THEN RETURN NEW; END IF;
  IF (NEW.status='approved' AND (TG_OP='INSERT' OR OLD.status IS DISTINCT FROM NEW.status OR OLD.job_id<>NEW.job_id OR OLD.kind<>NEW.kind
        OR OLD.fields IS DISTINCT FROM NEW.fields OR OLD.months IS DISTINCT FROM NEW.months))
    OR (NEW.signed_at IS NOT NULL AND (TG_OP='INSERT' OR OLD.signed_at IS DISTINCT FROM NEW.signed_at))
    OR (NEW.printed_at IS NOT NULL AND (TG_OP='INSERT' OR OLD.printed_at IS DISTINCT FROM NEW.printed_at)) THEN
    facts:=public.lien_paper_facts(NEW.job_id);
    SELECT detail INTO review FROM public.lien_paper_events WHERE job_id=NEW.job_id AND kind='review' ORDER BY recorded_at DESC LIMIT 1;
    IF (facts->>'filed')::boolean OR review IS NULL OR review->>'token' IS DISTINCT FROM md5(facts::text)
       OR coalesce(NEW.fields->>'affidavitForm','long')<>coalesce(review->'paper'->>'form','long')
       OR (NEW.fields->'notice'->>'claimAmount' IS NOT NULL AND
           round((NEW.fields->'notice'->>'claimAmount')::numeric,2) IS DISTINCT FROM (facts->>'amount')::numeric)
       OR (cardinality(NEW.months)>0 AND NOT (to_char((review->'paper'->>'workEnd')::date,'YYYY-MM')=ANY(NEW.months))) THEN
      RAISE EXCEPTION 'Open this affidavit and review work dates and mailed copies again before approval, signing or printing.';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS lien_paper_review_guard ON public.job_lien_desk_items;
CREATE TRIGGER lien_paper_review_guard BEFORE INSERT OR UPDATE ON public.job_lien_desk_items
FOR EACH ROW EXECUTE FUNCTION public.guard_lien_paper_review();

SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
