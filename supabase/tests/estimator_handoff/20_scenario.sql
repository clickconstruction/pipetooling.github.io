-- Throwaway Supabase Postgres only. Test with real authenticated-role policies and fictional users.
\set ON_ERROR_STOP 1
BEGIN;
CREATE SCHEMA handoff_test;
CREATE FUNCTION handoff_test.seat(person uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', person::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
CREATE FUNCTION handoff_test.check_result(ok boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS NOT TRUE THEN RAISE EXCEPTION 'Failed: %', label; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
GRANT USAGE ON SCHEMA handoff_test TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA handoff_test TO authenticated;
SELECT gen_random_uuid() AS estimator, gen_random_uuid() AS crew, gen_random_uuid() AS other,
       gen_random_uuid() AS master, gen_random_uuid() AS service, gen_random_uuid() AS bid,
       gen_random_uuid() AS job \gset
INSERT INTO auth.users(id,email) VALUES
  (:'estimator','estimator@handoff.test'), (:'crew','crew@handoff.test'),
  (:'other','other@handoff.test'), (:'master','master@handoff.test');
INSERT INTO public.users(id,email,name,role,read_only,is_digital_twin) VALUES
  (:'estimator','estimator@handoff.test','Erin','estimator',false,false),
  (:'crew','crew@handoff.test','Alex','helpers',false,false),
  (:'other','other@handoff.test','Jamie','helpers',false,false),
  (:'master','master@handoff.test','Dale','master_technician',false,false)
ON CONFLICT(id) DO UPDATE SET role=excluded.role, name=excluded.name, read_only=false, is_digital_twin=false;
INSERT INTO public.service_types(id,name) VALUES (:'service','Handoff bed service');
INSERT INTO public.bids(id,created_by,estimator_id,service_type_id,project_name)
  VALUES (:'bid',:'master',:'estimator',:'service','Handoff workshop');
INSERT INTO public.jobs_ledger(id,master_user_id,service_type_id,hcp_number,job_name,customer_name,
  bill_to_party,revenue,payments_made,status,bid_id)
  VALUES (:'job',:'master',:'service','9127','Handoff workshop','Fictional Workshop','gc',1000,0,'waiting',:'bid');
INSERT INTO public.jobs_ledger_team_members(job_id,user_id) VALUES (:'job',:'crew');
SET LOCAL ROLE authenticated;
SELECT handoff_test.check_result(NOT has_schema_privilege('authenticated','job_handoff_private','USAGE')
  AND NOT has_schema_privilege('anon','job_handoff_private','USAGE'),'no direct API access to handoff tables');
SELECT handoff_test.seat(:'estimator');
SELECT handoff_test.check_result(public.estimator_jobs(p_bid=>:'bid')->0->>'id'=:'job','estimator finds linked job');
SELECT handoff_test.check_result(NOT EXISTS(SELECT FROM public.jobs_ledger WHERE id=:'job'),'office ledger stays private');
SELECT handoff_test.check_result(public.job_handoff(:'job')->'people' @> jsonb_build_array(jsonb_build_object('id',:'crew'::text)),
  'assigned worker is visible');
SELECT handoff_test.check_result(public.job_handoff(:'job','post',
  jsonb_build_object('request',gen_random_uuid(),'body','Use the south entrance.'))->>'ok'='true','estimator posts');
SELECT handoff_test.check_result(public.job_handoff(:'job','save',
  jsonb_build_object('request',gen_random_uuid(),'value','SAMPLE-TEST','entrance','Gate','until',public.app_today()))->>'ok'='true',
  'save through Vault');
SELECT public.job_handoff(:'job')->'access'->>'revision' AS revision \gset
SELECT handoff_test.check_result(public.job_handoff(:'job','reveal',
  jsonb_build_object('request',gen_random_uuid(),'revision',:'revision'::text)) IS NULL,'estimator cannot reveal');
SELECT handoff_test.seat(:'other');
SELECT handoff_test.check_result(public.job_handoff(:'job') IS NULL,'unassigned worker has no access');
SELECT handoff_test.seat(:'crew');
SELECT handoff_test.check_result(EXISTS(SELECT FROM public.jobs_ledger_thread_notes
  WHERE job_id=:'job' AND body='Use the south entrance.' AND author_user_id=:'estimator'),'assigned worker reads original thread');
SELECT handoff_test.check_result(public.job_handoff(:'job','reveal',
  jsonb_build_object('request',gen_random_uuid(),'revision',:'revision'::text))->>'value'='SAMPLE-TEST','crew reveals current value');
SELECT handoff_test.check_result(public.job_handoff(:'job','post',
  jsonb_build_object('request',gen_random_uuid(),'body','We are inside.'))->>'ok'='true','crew posts');
SELECT handoff_test.seat(:'estimator');
SELECT handoff_test.check_result(public.job_handoff(:'job')->'notes' @> '[{"body":"We are inside."}]','estimator receives crew reply');
RESET ROLE;
SELECT handoff_test.check_result(NOT EXISTS(SELECT FROM public.jobs_ledger_thread_notes
  WHERE job_id=:'job' AND body LIKE '%SAMPLE-TEST%'),'no code in notes');
SELECT vault_id AS stored FROM job_handoff_private.site_entry WHERE job_id=:'job' \gset
SELECT handoff_test.check_result(EXISTS(SELECT FROM vault.secrets WHERE id=:'stored' AND secret <> 'SAMPLE-TEST'),'encrypted at rest');
SELECT handoff_test.check_result(EXISTS(SELECT FROM job_handoff_private.handoff_event
  WHERE job_id=:'job' AND actor=:'crew' AND action='reveal'),'audit records reveal');
UPDATE job_handoff_private.site_entry SET through_day=public.app_today()-1 WHERE job_id=:'job';
SELECT handoff_test.check_result(EXISTS(SELECT FROM cron.job WHERE jobname='retire-job-entries' AND active),'hourly cleanup registered');
SELECT command FROM cron.job WHERE jobname='retire-job-entries' \gexec
SELECT handoff_test.check_result(NOT EXISTS(SELECT FROM vault.secrets WHERE id=:'stored'),'cleanup retires expired value');
ROLLBACK;
