SET lock_timeout = '3s';

-- Private append-only review trail. No direct grants, including to the dev.
CREATE TABLE IF NOT EXISTS public.lien_packet_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  at timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor uuid,
  job_id uuid NOT NULL,
  property_id uuid,
  item_id uuid,
  action text NOT NULL CHECK (action IN ('approval','property_verification','lien_recipients')),
  plan_hash text UNIQUE,
  review jsonb NOT NULL
);
ALTER TABLE public.lien_packet_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.lien_packet_reviews FROM PUBLIC, anon, authenticated;
CREATE INDEX IF NOT EXISTS lien_packet_reviews_item ON public.lien_packet_reviews(item_id,at DESC);
CREATE INDEX IF NOT EXISTS lien_packet_reviews_property ON public.lien_packet_reviews(property_id,at DESC);

-- Common sources for the live envelope and its approval baseline. Only called inside the gated functions.
CREATE OR REPLACE FUNCTION public.lien_packet_sources(p_job uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
  SELECT jsonb_build_object(
    'job',jsonb_build_object('id',j.id,'job_name',j.job_name,'job_address',j.job_address,'click_number',j.click_number,
      'hcp_number',j.hcp_number,'customer_address_id',j.customer_address_id,'gc_customer_id',j.gc_customer_id,
      'master_user_id',j.master_user_id,'lien_retainage_held',j.lien_retainage_held,
      'lien_contract_ended_on',j.lien_contract_ended_on,'lien_contract_ended_how',j.lien_contract_ended_how,
      'lien_payment_bond',j.lien_payment_bond,'trade',t.name),
    'property',to_jsonb(a),'owner',to_jsonb(o),
    'gc',jsonb_build_object('id',c.id,'name',btrim(c.name),'address',btrim(c.address),'email',btrim(c.contact_info::jsonb->>'email')))
  FROM jobs_ledger j LEFT JOIN customer_addresses a ON a.id=j.customer_address_id
    LEFT JOIN job_property_owners o ON o.job_id=j.id LEFT JOIN customers c ON c.id=j.gc_customer_id
    LEFT JOIN service_types t ON t.id=j.service_type_id WHERE j.id=p_job
$$;
REVOKE ALL ON FUNCTION public.lien_packet_sources(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.lien_packet_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  -- Reject stale autosaves and attempts to transplant an override to another notice.
  IF (NEW.fields->'noticeRecipients' IS DISTINCT FROM OLD.fields->'noticeRecipients'
      OR (OLD.fields ? 'noticeRecipients' AND (NEW.job_id,NEW.kind) IS DISTINCT FROM (OLD.job_id,OLD.kind)))
     AND (TG_OP='INSERT' OR current_setting('lien.review_item',true) IS DISTINCT FROM NEW.id::text OR NOT public.is_dev()) THEN
    RAISE EXCEPTION 'Notice destinations changed. Reload the draft and review them again.';
  END IF;
  IF NEW.kind IN ('notice_53_056','retainage_53_057') AND NEW.status='approved'
      AND (TG_OP='INSERT' OR OLD.status NOT IN ('approved','sent')) THEN
    INSERT INTO lien_packet_reviews(actor,job_id,item_id,action,review)
    VALUES(auth.uid(),NEW.job_id,NEW.id,'approval',lien_packet_sources(NEW.job_id) ||
      jsonb_build_object('fields',NEW.fields,'months',NEW.months,'cover_note',NEW.cover_note,
        'offer_pct',NEW.offer_pct,'offer_by',NEW.offer_by,'approved_at',NEW.approved_at));
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.lien_packet_guard() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS lien_packet_guard ON public.job_lien_desk_items;
CREATE TRIGGER lien_packet_guard AFTER INSERT OR UPDATE ON public.job_lien_desk_items
 FOR EACH ROW EXECUTE FUNCTION public.lien_packet_guard();

-- One transaction. A plan is a read. Apply locks the sources before constructing the same review again.
CREATE OR REPLACE FUNCTION public.dev_lien_packet_review(p_action text,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp SET lock_timeout = '3s' AS $$
DECLARE
  actor_id uuid := auth.uid();
  applying boolean := p_action LIKE 'apply_%';
  reading boolean := p_action IN ('get_lien_recipients','preview_lien_packet');
  verifying boolean := p_action IN ('plan_property_verification','apply_property_verification');
  j jobs_ledger%ROWTYPE;
  it job_lien_desk_items%ROWTYPE;
  a customer_addresses%ROWTYPE;
  world jsonb;
  changes jsonb := p_input->'set';
  ev jsonb := p_input->'evidence';
  dest jsonb;
  v jsonb;
  k text;
  h text;
  request jsonb := p_input-'plan_hash';
  old_value jsonb;
  new_value jsonb;
  prior jsonb;
  entry jsonb;
  owner_review jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM users WHERE id=actor_id AND role='dev' AND archived_at IS NULL
      AND NOT coalesce(is_digital_twin,false) AND NOT coalesce(is_sample,false) AND NOT coalesce(read_only,false)) THEN
    RAISE EXCEPTION 'An active developer is required.';
  END IF;
  IF p_action IS NULL OR NOT (reading OR verifying OR p_action IN ('plan_lien_recipients','apply_lien_recipients'))
    OR jsonb_typeof(p_input) IS DISTINCT FROM 'object' OR octet_length(p_input::text)>16000
    OR applying IS DISTINCT FROM (p_input ? 'plan_hash')
    OR request - 'job_id' - (CASE WHEN verifying THEN 'property_id' ELSE 'item_id' END)
       - (CASE WHEN reading THEN ARRAY[]::text[] ELSE ARRAY['set','evidence'] END) <> '{}'::jsonb THEN
    RAISE EXCEPTION 'Invalid review input.';
  END IF;
  IF applying THEN
    PERFORM 1 FROM users WHERE id=actor_id AND role='dev' AND archived_at IS NULL
      AND NOT coalesce(is_digital_twin,false) AND NOT coalesce(is_sample,false) AND NOT coalesce(read_only,false) FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'An active developer is required.'; END IF;
    PERFORM 1 FROM jobs_ledger WHERE id=(request->>'job_id')::uuid FOR UPDATE;
  END IF;
  SELECT * INTO j FROM jobs_ledger WHERE id=(request->>'job_id')::uuid;
  IF j.id IS NULL OR public.can_read_job_activity(j.id,true) IS NOT TRUE THEN RAISE EXCEPTION 'Job unavailable.'; END IF;
  IF applying THEN
    PERFORM 1 FROM customer_addresses WHERE id=j.customer_address_id FOR UPDATE;
    PERFORM 1 FROM customers WHERE id=j.gc_customer_id FOR SHARE;
    PERFORM 1 FROM job_property_owners WHERE job_id=j.id FOR SHARE;
  END IF;
  -- The owner-review migration can land independently. Its verdict is authoritative as soon as present.
  IF to_regprocedure('public.lien_owner_review(uuid)') IS NOT NULL THEN
    SELECT public.lien_owner_review(j.id) INTO owner_review;
  END IF;
  world := lien_packet_sources(j.id) || jsonb_build_object('owner_review',owner_review);
  IF p_action='get_lien_recipients' AND NOT request ? 'item_id' THEN
    RETURN jsonb_build_object('job_id',j.id,'property_id',j.customer_address_id,'notices',coalesce((
      SELECT jsonb_agg(jsonb_build_object('item_id',n.id,'kind',n.kind,'status',n.status,'voided_at',n.voided_at,
        'months',n.months,'drafted_at',n.drafted_at) ORDER BY n.drafted_at DESC) FROM job_lien_desk_items n
      WHERE n.job_id=j.id AND n.kind IN ('notice_53_056','retainage_53_057')), '[]'::jsonb));
  END IF;
  IF verifying THEN
    IF j.customer_address_id IS NULL OR j.customer_address_id IS DISTINCT FROM (request->>'property_id')::uuid THEN
      RAISE EXCEPTION 'The property must be linked to the reviewed job.';
    END IF;
    SELECT * INTO STRICT a FROM customer_addresses WHERE id=j.customer_address_id;
    IF applying THEN
      PERFORM 1 FROM jobs_ledger WHERE customer_address_id=a.id ORDER BY id FOR UPDATE;
      PERFORM 1 FROM job_property_owners WHERE job_id IN (SELECT id FROM jobs_ledger WHERE customer_address_id=a.id) FOR SHARE;
    END IF;
    world := world || jsonb_build_object('affected_jobs',(
      SELECT jsonb_agg(jsonb_build_object('id',l.id,'job_name',l.job_name,'click_number',l.click_number,
        'hcp_number',l.hcp_number,'override',to_jsonb(o)) ORDER BY l.id)
      FROM jobs_ledger l LEFT JOIN job_property_owners o ON o.job_id=l.id WHERE l.customer_address_id=a.id));
  ELSE
    IF applying THEN
      PERFORM 1 FROM job_lien_desk_items WHERE id=(request->>'item_id')::uuid AND job_id=j.id FOR UPDATE;
    END IF;
    SELECT * INTO it FROM job_lien_desk_items WHERE id=(request->>'item_id')::uuid AND job_id=j.id
      AND kind IN ('notice_53_056','retainage_53_057');
    IF it.id IS NULL THEN RAISE EXCEPTION 'Select a monthly or retainage notice on this job.'; END IF;
    world := world || jsonb_build_object('item',to_jsonb(it),
      'filing',(SELECT to_jsonb(f) FROM job_lien_filings f WHERE f.id=it.sent_filing_id AND f.job_id=j.id),
      'pieces',coalesce((SELECT jsonb_agg(jsonb_build_object('id',m.id,'recipient',m.recipient,'status',m.status,
        'name',m.name,'organization',m.organization,'address',concat_ws(' ',m.address1,m.address2,m.city,m.state,m.postal_code),
        'tracking',m.usps_tracking,'mailed_at',m.mailed_at,'delivered_at',m.delivered_at,'delivery',m.delivery_status,
        'certification',m.certification_path) ORDER BY m.id) FROM mail_pieces m
        WHERE m.source_ids && array_remove(ARRAY[it.id,it.sent_filing_id],NULL)), '[]'::jsonb),
      'approval',(SELECT r.review FROM lien_packet_reviews r WHERE r.item_id=it.id AND r.action='approval' ORDER BY r.at DESC LIMIT 1),
      'printed',(SELECT jsonb_build_object('id',s.id,'at',s.sent_at,'paper',p)
        FROM sent_documents s CROSS JOIN LATERAL jsonb_array_elements(
          CASE WHEN jsonb_typeof(s.source_snapshot#>'{lienPrint,papers}')='array' THEN s.source_snapshot#>'{lienPrint,papers}' ELSE '[]'::jsonb END) p
        WHERE s.job_ids @> ARRAY[j.id] AND s.kind IN ('lien_notice_packet','lien_notice','lien_notice_53_056')
          AND p->'itemIds' ? it.id::text AND p->'jobIds' ? j.id::text ORDER BY s.sent_at DESC,s.id LIMIT 1));
  END IF;
  SELECT jsonb_build_object('id',r.id,'at',r.at,'actor',r.actor,'evidence',r.review->'evidence','after',r.review->'after')
    INTO prior FROM lien_packet_reviews r WHERE (r.item_id=it.id AND r.action='lien_recipients')
      OR (verifying AND r.property_id=a.id AND r.action='property_verification') ORDER BY r.at DESC LIMIT 1;
  world := world || jsonb_build_object('previous_review',prior);
  IF p_action='preview_lien_packet' THEN
    -- One snapshot of the packet inputs, without making any provider request or payment link.
    world := world || jsonb_build_object(
      'billed_open',lien_billed_open(j.id,j.status,j.revenue,j.payments_made),
      'in_claim',EXISTS(SELECT FROM job_lien_filings f WHERE f.job_id=j.id AND f.kind='notice_53_056'
        AND f.voided_at IS NULL AND coalesce(f.fields->>'retainageIncluded','')<>''),
      'correction',(SELECT to_jsonb(c) FROM job_lien_claim_corrections c WHERE c.job_id=j.id),
      'phone',(SELECT u.phone FROM users u WHERE u.id=j.master_user_id),
      'issuer',(SELECT value_text FROM app_settings WHERE key='physical_invoice_issuer_v1'),
      'release',(SELECT jsonb_build_object('id',r.id,'amount',r.amount,'form_type',r.form_type,'fields',r.fields,
        'signed_at',r.signed_at,'through_date',r.through_date,'status',r.status)
        FROM job_lien_releases r WHERE r.job_id=j.id AND r.voided_at IS NULL AND r.id::text=it.fields->>'releaseId'
        AND r.form_type IN ('conditional_progress','conditional_final')),
      'invoices',(SELECT jsonb_agg(jsonb_build_object('id',b.id,'status',b.status,'amount',b.amount,
        'sequence_order',b.sequence_order,'billed_at',b.billed_at,'memo',b.stripe_invoice_memo,
        'payable',coalesce(b.stripe_invoice_id,'')<>'') ORDER BY b.sequence_order,b.id)
        FROM jobs_ledger_invoices b WHERE b.job_id=j.id AND b.status='billed'),
      'payments',(SELECT jsonb_agg(jsonb_build_object('invoice_id',p.invoice_id,'amount',p.amount))
        FROM jobs_ledger_payments p WHERE p.job_id=j.id),
      'supplies',(SELECT jsonb_agg(jsonb_build_object('id',b.id,'supply_house_id',b.supply_house_id,'name',s.name,
        'amount',b.amount,'is_paid',b.is_paid,'amount_paid',b.amount_paid,'invoice_date',b.invoice_date,
        'on_job_account',b.on_job_account,'invoice_number',b.invoice_number,'pct',x.pct) ORDER BY b.id)
        FROM supply_house_invoice_job_allocations x JOIN supply_house_invoices b ON b.id=x.invoice_id
          JOIN supply_houses s ON s.id=b.supply_house_id WHERE x.job_id=j.id),
      'words',(SELECT jsonb_agg(to_jsonb(w)) FROM job_supply_house_words w WHERE w.job_id=j.id));
  END IF;
  IF reading THEN RETURN world; END IF;

  IF jsonb_typeof(changes) IS DISTINCT FROM 'object' OR changes='{}'::jsonb
    OR jsonb_typeof(ev) IS DISTINCT FROM 'object' OR ev - ARRAY['source','source_id','date','detail','entry_id'] <> '{}'::jsonb THEN
    RAISE EXCEPTION 'Supply changes and the reviewed evidence.';
  END IF;
  FOREACH k IN ARRAY ARRAY['source','source_id','date','detail'] LOOP
    IF jsonb_typeof(ev->k) IS DISTINCT FROM 'string' OR (ev->>k) !~ '[^[:space:]]' OR length(ev->>k)>2000 THEN
      RAISE EXCEPTION 'Evidence requires source, source_id, date and detail.';
    END IF;
  END LOOP;
  IF ev->>'date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' OR (ev->>'date')::date>current_date THEN RAISE EXCEPTION 'Check the evidence date.'; END IF;
  IF ev ? 'entry_id' OR ev->>'source'='job_issue_entries' THEN
    IF ev->>'source'='job_issue_entries' AND ev->>'source_id' IS DISTINCT FROM ev->>'entry_id' THEN
      RAISE EXCEPTION 'Use the reviewed job entry ID as source_id.';
    END IF;
    SELECT e.review_source INTO entry FROM job_issue_entries e WHERE e.job_id=j.id AND e.id=(ev->>'entry_id')::uuid
      AND e.review_source->>'kind' IN ('deed','parcel','permit','alias','tracking')
      AND NOT EXISTS (SELECT FROM job_issue_entries w WHERE w.job_id=j.id AND w.review_source->>'kind'='withdraw'
        AND w.review_source->>'target'=e.id::text);
    IF entry IS NULL THEN RAISE EXCEPTION 'Select a current source entry on this job.'; END IF;
    world := world || jsonb_build_object('entry',entry);
  END IF;
  IF verifying THEN
    old_value := jsonb_build_object('owner_mode',a.owner_mode,'owner_company',a.owner_company,'owner_name',a.owner_name,
      'owner_mailing_address',a.owner_mailing_address,'county',a.county,'parcel_id',a.parcel_id,
      'parcel_tax_year',a.parcel_tax_year,'legal_description',a.legal_description);
    IF changes - ARRAY(SELECT jsonb_object_keys(old_value)) <> '{}'::jsonb THEN RAISE EXCEPTION 'Unknown verification field.'; END IF;
    FOR k,v IN SELECT * FROM jsonb_each(changes) LOOP
      IF jsonb_typeof(v)<>'string' OR btrim(changes->>k)<>changes->>k OR length(changes->>k)>
        (CASE k WHEN 'legal_description' THEN 2000 WHEN 'owner_mailing_address' THEN 400 WHEN 'county' THEN 80 ELSE 200 END)
        OR (k NOT IN ('owner_name','owner_company') AND (changes->>k) !~ '[^[:space:]]') THEN RAISE EXCEPTION 'Check the property values.'; END IF;
    END LOOP;
    new_value := old_value || changes;
    IF (changes ? 'owner_mode' AND changes->>'owner_mode' NOT IN ('building_owner','homeowner'))
        OR (changes ? 'parcel_tax_year' AND changes->>'parcel_tax_year' !~ '^[0-9]{4}$')
        OR concat(new_value->>'owner_name',new_value->>'owner_company') !~ '[^[:space:]]'
        OR btrim(new_value->>'owner_mailing_address')='' THEN RAISE EXCEPTION 'Check owner, mailing address, mode and tax year.'; END IF;
  ELSE
    IF it.status<>'drafted' OR it.signed_at IS NOT NULL OR it.signed_fields_hash IS NOT NULL OR it.approved_at IS NOT NULL OR it.printed_at IS NOT NULL
      OR it.voided_at IS NOT NULL OR it.sent_at IS NOT NULL OR it.sent_filing_id IS NOT NULL OR it.void_of_filing_ids IS NOT NULL OR it.mailed_copies<>'[]'::jsonb
      OR world->'pieces'<>'[]'::jsonb OR world->>'printed' IS NOT NULL OR world->>'approval' IS NOT NULL
      OR jsonb_typeof(it.fields->'notice') IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Only an unsigned, unapproved draft without mailing or print history may change destinations.';
    END IF;
    old_value := coalesce(it.fields->'noticeRecipients','{}'::jsonb);
    IF changes - ARRAY['owner','original_contractor'] <> '{}'::jsonb THEN RAISE EXCEPTION 'Unknown recipient role.'; END IF;
    FOR k,dest IN SELECT * FROM jsonb_each(changes) LOOP
      IF jsonb_typeof(dest)<>'object' OR dest-ARRAY['name','address','email']<>'{}'::jsonb
        OR (dest->>'name') !~ '[^[:space:]]' OR (dest->>'address') !~ '[^[:space:]]'
        OR jsonb_typeof(dest->'name') IS DISTINCT FROM 'string' OR length(btrim(dest->>'name')) NOT BETWEEN 1 AND 200
        OR jsonb_typeof(dest->'address') IS DISTINCT FROM 'string' OR length(btrim(dest->>'address')) NOT BETWEEN 1 AND 400
        OR (dest ? 'email' AND (jsonb_typeof(dest->'email')<>'string' OR length(dest->>'email')>200
           OR (dest->>'email'<>'' AND dest->>'email' !~ '^[^[:space:]@,;]+@[^[:space:]@,;]+[.][^[:space:]@,;]+$'))) THEN
        RAISE EXCEPTION 'Each role needs a name and mailing address. Email is optional.';
      END IF;
    END LOOP;
    new_value := old_value || changes;
    IF new_value=old_value THEN RAISE EXCEPTION 'No change to the notice.'; END IF;
  END IF;
  world := world || jsonb_build_object('before',old_value,'after',new_value,'evidence',ev);
  h := encode(sha256(convert_to(jsonb_build_array('lien-review-v1',actor_id,request,world)::text,'UTF8')),'hex');
  IF NOT applying THEN RETURN world || jsonb_build_object('plan_hash',h); END IF;
  IF h IS DISTINCT FROM p_input->>'plan_hash' THEN RAISE EXCEPTION 'Stale plan or changed input. Review a fresh plan.'; END IF;
  INSERT INTO lien_packet_reviews(actor,job_id,property_id,item_id,action,plan_hash,review)
    VALUES(actor_id,j.id,j.customer_address_id,it.id,substr(p_action,7),h,
      jsonb_build_object('before',old_value,'after',new_value,'evidence',ev,'entry',entry,'request',request));
  IF verifying THEN
    UPDATE customer_addresses SET owner_mode=new_value->>'owner_mode',owner_company=new_value->>'owner_company',
      owner_name=new_value->>'owner_name',owner_mailing_address=new_value->>'owner_mailing_address',
      county=new_value->>'county',county_source=CASE WHEN changes ? 'county' THEN 'manual' ELSE county_source END,
      legal_description=new_value->>'legal_description',parcel_id=new_value->>'parcel_id',parcel_tax_year=new_value->>'parcel_tax_year',
      parcel_source=CASE WHEN changes ? 'parcel_id' THEN ev->>'source' ELSE parcel_source END,
      parcel_looked_up_at=CASE WHEN changes ? 'parcel_id' THEN now() ELSE parcel_looked_up_at END,
      updated_at=clock_timestamp() WHERE id=a.id RETURNING * INTO STRICT a;
  ELSE
    PERFORM set_config('lien.review_item',it.id::text,true);
    UPDATE job_lien_desk_items SET fields=jsonb_set(fields,'{noticeRecipients}',new_value)
      WHERE id=it.id AND job_id=j.id RETURNING * INTO STRICT it;
    PERFORM set_config('lien.review_item','',true);
  END IF;
  RETURN jsonb_build_object('applied',true,'plan_hash',h,'job_id',j.id,'property_id',j.customer_address_id,
    'item_id',it.id,'after',new_value,'owner_confirmed_at',a.owner_confirmed_at);
END $$;
REVOKE ALL ON FUNCTION public.dev_lien_packet_review(text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.dev_lien_packet_review(text,jsonb) TO authenticated;

SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
