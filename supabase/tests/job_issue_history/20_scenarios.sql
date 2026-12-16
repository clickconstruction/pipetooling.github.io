SET ROLE authenticated;
SET test.app_role='dev';
DO $$
DECLARE
  a uuid:='20000000-0000-0000-0000-000000000001';
  b uuid:='20000000-0000-0000-0000-000000000002';
  outside_job uuid:='20000000-0000-0000-0000-000000000003';
  request_id uuid:=gen_random_uuid();
  r text;
BEGIN
  FOR n IN 1..2 LOOP
    INSERT INTO public.job_issue_entries(id,job_id,kind,body) VALUES(request_id,a,'note','Check the receipt') ON CONFLICT(id) DO NOTHING;
  END LOOP;
  ASSERT (SELECT count(*)=1 FROM public.job_issue_entries WHERE job_id=a AND author_id IS NOT NULL);
  ASSERT NOT EXISTS(SELECT FROM public.job_issue_entries WHERE job_id=b);
  FOREACH r IN ARRAY ARRAY['assistant','master_technician','controller','dev','helpers','primary','superintendent','estimator','subcontractor'] LOOP
    PERFORM set_config('test.app_role',r,true);
    IF r IN ('assistant','master_technician','controller','dev') THEN
      ASSERT EXISTS(SELECT FROM public.job_issue_entries WHERE job_id=a);
      INSERT INTO public.job_issue_entries(id,job_id,kind,body) VALUES(gen_random_uuid(),b,'decision',r);
    ELSE
      ASSERT NOT EXISTS(SELECT FROM public.job_issue_entries);
      BEGIN
        INSERT INTO public.job_issue_entries(id,job_id,kind,body) VALUES(gen_random_uuid(),a,'note','Forbidden');
        RAISE EXCEPTION 'unexpected write for %',r;
      EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    END IF;
  END LOOP;
  PERFORM set_config('test.app_role','dev',true);
  BEGIN
    INSERT INTO public.job_issue_entries(id,job_id,kind,body) VALUES(gen_random_uuid(),outside_job,'note','Forbidden');
    RAISE EXCEPTION 'unexpected job access';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    UPDATE public.job_issue_entries SET body='overwritten';
    RAISE EXCEPTION 'unexpected update';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    DELETE FROM public.job_issue_entries;
    RAISE EXCEPTION 'unexpected delete';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    INSERT INTO public.job_issue_entries(id,job_id,author_id,kind,body) VALUES(gen_random_uuid(),a,NULL,'note','Spoof');
    RAISE EXCEPTION 'unexpected author override';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM public.migrate_job_ledger_costs_and_delete(a,b,false);
  ASSERT (SELECT count(*)=5 FROM public.job_issue_entries WHERE job_id=b);
END $$;
RESET ROLE;
