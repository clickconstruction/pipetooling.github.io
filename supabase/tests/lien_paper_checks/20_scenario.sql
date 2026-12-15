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


SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000008730d1',true);
DO $$
DECLARE
  j uuid := '00000000-0000-0000-0000-000000873b01';
  j2 uuid := '00000000-0000-0000-0000-000000873b02';
  packet uuid := gen_random_uuid();
  s jsonb := '[{"method":"certified_mail","recipient":"owner","tracking":"9400-1111 2222 3333 4444","sent_on":"2026-09-10"}]';
  dup jsonb := '[{"method":"certified_mail","recipient":"original_contractor","tracking":"94001111222233334444","sent_on":"2026-09-10"}]';
  paper jsonb := '{"form":"short","workStart":"2026-06-01","workEnd":"2026-06-05","unpaidAmount":"33500.00","workMonthsWords":"June 2026"}';
  facts jsonb; actor record;
BEGIN
  FOR actor IN SELECT id,role FROM public.users WHERE email LIKE '%@standing.test' LOOP
    PERFORM set_config('request.jwt.claim.sub',actor.id::text,true);
    BEGIN
      PERFORM public.lien_paper_check(j,paper);
      ASSERT actor.role IN ('dev','controller','assistant','master_technician');
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Office review required' AND actor.role NOT IN ('dev','controller','assistant','master_technician'); END;
  END LOOP;
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000008730d1',true);
  RAISE NOTICE 'ok: office only across nine roles';
  BEGIN
    INSERT INTO job_lien_filings(job_id,kind,amount,by_hand,sends) VALUES(j,'notice_53_056',33500,true,s||dup);
    ASSERT false;
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'Tracking ending%'; END;
  BEGIN
    INSERT INTO job_lien_filings(job_id,kind,amount,by_hand,sends) VALUES(j,'notice_53_056',33500,true,
      jsonb_set(s,'{0,destination}','"Box A"') || jsonb_set(s,'{0,destination}','"Box B"'));
    ASSERT false;
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'Tracking ending%'; END;
  INSERT INTO job_lien_filings(job_id,kind,amount,by_hand,printed_claim,packet_id,sends,months_covered)
    VALUES (j,'notice_53_056',33500,true,67000,packet,s,ARRAY['2026-06']),(j2,'notice_53_056',33500,true,67000,packet,s,ARRAY['2026-06']);
  BEGIN
    INSERT INTO job_lien_filings(job_id,kind,amount,by_hand,sends) VALUES(j2,'notice_53_056',33500,true,dup);
    ASSERT false;
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'Tracking ending%'; END;
  ASSERT (SELECT count(*) FROM lien_paper_events WHERE kind='envelope' AND job_id IN(j,j2))=2;
  RAISE NOTICE 'ok: normalized duplicates, combined packet and receipt history';
  UPDATE jobs_ledger SET first_work_date='2026-06-01',last_work_date='2026-09-05',lien_last_work_on='2026-06-05',lien_last_work_note='Original gas line relocation' WHERE id=j;
  facts:=lien_paper_check(j,paper);
  ASSERT NOT (facts->>'current')::boolean;
  PERFORM record_lien_paper_review(j,paper,facts->>'token','separate','June field ticket verified. September valve separate. Checked both paper copies.');
  ASSERT (lien_paper_check(j,paper)->>'current')::boolean;
  ASSERT NOT (lien_paper_check(j,paper||'{"unpaidAmount":"33501"}')->>'current')::boolean;
  UPDATE job_lien_filings SET document_url='https://example.test/changed' WHERE job_id=j;
  ASSERT NOT (lien_paper_check(j,paper)->>'current')::boolean;
  BEGIN
    PERFORM record_lien_paper_review(j,paper,facts->>'token','original','Old comparison must never be accepted.');
    ASSERT false;
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'Paper changed%'; END;
  RAISE NOTICE 'ok: exact proposal and stale sources';
  INSERT INTO job_lien_filings(job_id,kind,amount,filed_at) VALUES(j,'affidavit',33500,'2026-09-14');
  UPDATE job_lien_filings SET served_at='2026-09-15' WHERE kind='affidavit' AND job_id=j;
  ASSERT (lien_paper_check(j,paper)->>'filed')::boolean;
  RAISE NOTICE 'ok: recording earlier filing and service remain available';
END $$;
SELECT 'lien_paper_checks PASSED';
ROLLBACK;
