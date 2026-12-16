BEGIN;
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000008730d1', 'dev@standing.test'),
  ('00000000-0000-0000-0000-0000008730d2', 'master_technician@standing.test'),
  ('00000000-0000-0000-0000-0000008730d3', 'controller@standing.test'),
  ('00000000-0000-0000-0000-0000008730d4', 'assistant@standing.test'),
  ('00000000-0000-0000-0000-0000008730d5', 'estimator@standing.test'),
  ('00000000-0000-0000-0000-0000008730d6', 'primary@standing.test'),
  ('00000000-0000-0000-0000-0000008730d7', 'superintendent@standing.test'),
  ('00000000-0000-0000-0000-0000008730d8', 'subcontractor@standing.test'),
  ('00000000-0000-0000-0000-0000008730d9', 'helpers@standing.test');
INSERT INTO public.users (id, email, name, role) VALUES
  ('00000000-0000-0000-0000-0000008730d1', 'dev@standing.test', 'Standing dev', 'dev'),
  ('00000000-0000-0000-0000-0000008730d2', 'master_technician@standing.test', 'Standing master_technician', 'master_technician'),
  ('00000000-0000-0000-0000-0000008730d3', 'controller@standing.test', 'Standing controller', 'controller'),
  ('00000000-0000-0000-0000-0000008730d4', 'assistant@standing.test', 'Standing assistant', 'assistant'),
  ('00000000-0000-0000-0000-0000008730d5', 'estimator@standing.test', 'Standing estimator', 'estimator'),
  ('00000000-0000-0000-0000-0000008730d6', 'primary@standing.test', 'Standing primary', 'primary'),
  ('00000000-0000-0000-0000-0000008730d7', 'superintendent@standing.test', 'Standing superintendent', 'superintendent'),
  ('00000000-0000-0000-0000-0000008730d8', 'subcontractor@standing.test', 'Standing subcontractor', 'subcontractor'),
  ('00000000-0000-0000-0000-0000008730d9', 'helpers@standing.test', 'Standing helpers', 'helpers')
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name;

INSERT INTO public.service_types (id, name) VALUES ('00000000-0000-0000-0000-000000873b09', 'Standing Plumbing');
INSERT INTO public.customers (id, name, master_user_id) VALUES ('00000000-0000-0000-0000-000000873c01', 'ZZ Test Builder', '00000000-0000-0000-0000-0000008730d2');
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, hcp_number, job_name, customer_name, bill_to_party, revenue, payments_made, status, gc_customer_id, lien_retainage_held, lien_contract_ended_on, lien_contract_ended_how, uncollectible_at) VALUES
  ('00000000-0000-0000-0000-000000873b01', '00000000-0000-0000-0000-0000008730d2', '00000000-0000-0000-0000-000000873b09', '8731', 'ZZ Test Standing One', 'ZZ Test Owner', 'gc', 33500, 0, 'billed', '00000000-0000-0000-0000-000000873c01', 0, NULL, NULL, NULL),
  ('00000000-0000-0000-0000-000000873b02', '00000000-0000-0000-0000-0000008730d2', '00000000-0000-0000-0000-000000873b09', '8732', 'ZZ Test Standing Two', 'ZZ Test Owner', 'gc', 33500, 0, 'billed', '00000000-0000-0000-0000-000000873c01', 0, public.app_today() - 10, 'complete', NULL);

DO $$
DECLARE
  j uuid:='00000000-0000-0000-0000-000000873b01';
  other uuid:='00000000-0000-0000-0000-000000873b02';
  actor uuid:='00000000-0000-0000-0000-0000008730d1';
  u uuid;
  b uuid:=gen_random_uuid(); old_bill uuid:=gen_random_uuid();
  d uuid:=gen_random_uuid(); d2 uuid:=gen_random_uuid();
  stopped uuid:=gen_random_uuid(); affidavit uuid:=gen_random_uuid(); sent uuid:=gen_random_uuid();
  line uuid:=gen_random_uuid(); e uuid:=gen_random_uuid();
  i uuid:=gen_random_uuid(); other_item uuid:=gen_random_uuid();
  p jsonb; h text:=repeat('a',64); result jsonb;
BEGIN
  PERFORM set_config('request.jwt.claim.role','service_role',true);
  ASSERT NOT has_function_privilege('authenticated','public.dev_closeout_step(uuid,uuid,text,text,jsonb,text)','execute');
  FOR u IN SELECT id FROM users WHERE id<>actor AND email LIKE '%@standing.test' LOOP
    BEGIN
      PERFORM dev_closeout_step(j,u,'read');
      RAISE EXCEPTION 'Unauthorized';
    EXCEPTION WHEN OTHERS THEN ASSERT SQLERRM='An active developer is required'; END;
  END LOOP;
  INSERT INTO jobs_ledger_invoices(id,job_id,amount,status,sequence_order) VALUES
    (old_bill,j,26800,'paid',1),(b,j,6700,'billed',2);
  INSERT INTO jobs_ledger_fixtures(id,job_id,name,count,line_unit_price) VALUES (line,j,'Contract',1,33500);
  INSERT INTO job_contracts(id,job_id,status,fields,signed_at) VALUES (e,j,'signed','{"amount_cents":3250000}',now());
  INSERT INTO mercury_transactions(id,mercury_account_id,mercury_id,amount,created_at,status,kind,currency,posted_at) VALUES
    (d,gen_random_uuid(),gen_random_uuid(),27000,now(),'sent','checkDeposit','USD',now()),
    (d2,gen_random_uuid(),gen_random_uuid(),5700,now(),'sent','checkDeposit','USD',now());
  INSERT INTO mercury_transactions(id,mercury_account_id,mercury_id,amount,created_at,status,kind,currency,posted_at,raw)
    VALUES (stopped,gen_random_uuid(),gen_random_uuid(),5700,now(),'failed','checkDeposit','USD',now(),'{"reasonForFailure":"stop payment"}');
  UPDATE mercury_transaction_ar_returned SET closed_reason='replaced',closed_at=now(),replaced_by_mercury_transaction_id=d2
    WHERE mercury_transaction_id=stopped;
  INSERT INTO jobs_ledger_payments(job_id,invoice_id,amount,mercury_transaction_id,paid_on,sequence_order) VALUES
    (j,old_bill,26800,d,current_date,1),(other,NULL,200,d,current_date,1),(j,b,5700,d2,current_date,2);
  PERFORM set_config('request.jwt.claim.sub',actor::text,true);
  INSERT INTO customer_addresses(id,customer_id,address,parcel_id,owner_company,owner_mailing_address)
    VALUES (j,'00000000-0000-0000-0000-000000873c01','ZZ Test Site','ZZ-Parcel','ZZ Test Owner','ZZ Test Box');
  UPDATE jobs_ledger SET customer_address_id=j,job_address='ZZ Test Site' WHERE id=j;
  PERFORM confirm_lien_owner(j,lien_owner_review(j)->'snapshot');
  ASSERT lien_notice_dispatch_ready(j);
  INSERT INTO job_lien_desk_items(id,job_id,kind,months,status,printed_at) VALUES
    (i,j,'notice_53_056','{2026-10}','drafted',clock_timestamp()),(other_item,other,'notice_53_056','{2026-10}','drafted',null);
  UPDATE customer_addresses SET owner_mailing_address='ZZ Test New Box' WHERE id=j;
  ASSERT NOT lien_notice_dispatch_ready(j);
  PERFORM set_config('request.jwt.claim.sub','',true);
  INSERT INTO job_lien_releases(job_id,form_type,amount,status,signed_at,signer_printed_name,signer_signature_mode,signer_user_id)
    VALUES(j,'unconditional_final',32500,'signed',now(),'Test Leader','code',actor);
  ASSERT lien_dispatch_blocks(ARRAY[j,other]) ? j::text;
  ASSERT (lien_run_review(ARRAY[j,other])->'blocks') ? j::text;
  ASSERT lien_dispatch_blocks(ARRAY[other])='{}';
  SELECT dev_closeout_step(j,actor,'read') INTO result;
  ASSERT result#>>'{facts,job,paid}' IS NOT NULL;
  ASSERT jsonb_array_length(result#>'{facts,bank}')=3;
  ASSERT EXISTS (SELECT FROM jsonb_array_elements(result#>'{facts,bank}') a WHERE a->>'id'=stopped::text
    AND a->>'replaced_by_mercury_transaction_id'=d2::text AND a->>'returned'='true');
  p:=jsonb_build_object('action','job_closeout','revision',result->>'revision','request',
    jsonb_build_object('job_id',j,'invoice_id',b,'item_id',i,'line_id',line,'evidence_id',e,'agreed_cents',3250000,
      'reduce_cents',100000,'approve_ledger',true,'reason','ZZ Test correction'));
  BEGIN
    UPDATE jobs_ledger_fixtures SET line_unit_price=34000 WHERE id=line;
    PERFORM dev_closeout_step(j,actor,'reserve',h,p);
    RAISE EXCEPTION 'Accepted stale plan';
  EXCEPTION WHEN OTHERS THEN ASSERT SQLERRM LIKE 'Stale closeout%'; END;
  PERFORM dev_closeout_step(j,actor,'reserve',h,p);
  PERFORM dev_closeout_step(j,actor,'ledger',h,p);
  PERFORM dev_closeout_step(j,actor,'ledger',h,p);
  ASSERT (SELECT voided_at IS NULL FROM job_lien_desk_items WHERE id=i);
  PERFORM dev_closeout_step(j,actor,'finish',h,p);
  PERFORM dev_closeout_step(j,actor,'finish',h,p);
  ASSERT (SELECT revenue=32500 AND payments_made=32500 AND status='paid' FROM jobs_ledger WHERE id=j);
  ASSERT (SELECT line_unit_price=32500 FROM jobs_ledger_fixtures WHERE id=line);
  ASSERT (SELECT amount=5700 AND status='paid' FROM jobs_ledger_invoices WHERE id=b);
  ASSERT (SELECT amount=26800 AND status='paid' FROM jobs_ledger_invoices WHERE id=old_bill);
  ASSERT (SELECT count(*)=2 FROM jobs_ledger_payments WHERE job_id=j);
  ASSERT NOT EXISTS (SELECT FROM paid_job_email_queue WHERE job_ledger_id=j AND kind='paid_in_full');
  ASSERT (SELECT voided_at IS NOT NULL AND fields ? 'runClosedPaid' FROM job_lien_desk_items WHERE id=i);
  ASSERT (SELECT voided_at IS NULL FROM job_lien_desk_items WHERE id=other_item);
  BEGIN
    UPDATE job_lien_desk_items SET voided_at=now(),fields='{"runClosedPaid":{}}' WHERE id=other_item;
    RAISE EXCEPTION 'Closed an unpaid paper';
  EXCEPTION WHEN OTHERS THEN ASSERT SQLERRM LIKE 'Check the balance%'; END;
  SELECT dev_closeout_step(other,actor,'read') INTO result;
  ASSERT result->'run'='null'::jsonb;
  p:=jsonb_build_object('action','lien_hold','revision',result->>'revision','request',
    jsonb_build_object('job_id',other,'item_id',other_item,'reason','Verify delivery'));
  PERFORM dev_closeout_step(other,actor,'reserve',repeat('b',64),p);
  ASSERT (SELECT status='held' AND held_by=actor AND voided_at IS NULL FROM job_lien_desk_items WHERE id=other_item);
  ASSERT lien_dispatch_blocks(ARRAY[other],ARRAY[other_item]) ? other::text;
  INSERT INTO job_lien_desk_items(id,job_id,kind,months,status) VALUES
    (affidavit,j,'affidavit','{2026-10}','drafted'),(sent,j,'notice_53_056','{2026-09}','missed');
  SELECT dev_closeout_step(j,actor,'read') INTO result;
  p:=jsonb_build_object('action','lien_close_paid','revision',result->>'revision','request',
    jsonb_build_object('job_id',j,'item_id',sent,'reason','ZZ Test'));
  BEGIN
    PERFORM dev_closeout_step(j,actor,'reserve',repeat('c',64),p);
    RAISE EXCEPTION 'Closed a historical record';
  EXCEPTION WHEN OTHERS THEN ASSERT SQLERRM LIKE 'Missing, mailed%'; END;
  p:=jsonb_set(p,'{request,item_id}',to_jsonb(affidavit));
  PERFORM dev_closeout_step(j,actor,'reserve',repeat('c',64),p);
  ASSERT (SELECT voided_at IS NOT NULL AND fields ? 'runClosedPaid' FROM job_lien_desk_items WHERE id=affidavit);
  ASSERT (SELECT voided_at IS NULL AND status='missed' FROM job_lien_desk_items WHERE id=sent);
  RAISE NOTICE 'ok: verified_job_closeout PASSED';
END $$;
ROLLBACK;
