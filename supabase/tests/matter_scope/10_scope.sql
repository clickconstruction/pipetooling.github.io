-- Run with psql -X -f in an EMPTY, disposable PostgreSQL cluster only.
-- Uses actual Legal Desk review, in-house and notification trigger migrations.
-- Minimal synthetic ledger and identity fixtures. No dispatcher is installed.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL client_min_messages = warning;
SET LOCAL plpgsql.check_asserts = on;
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA extensions;
CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT current_setting('request.jwt.claim.sub',true)::uuid
$$;
CREATE TABLE public.users (id uuid PRIMARY KEY, role text, archived_at timestamptz, read_only boolean DEFAULT false,
  is_digital_twin boolean DEFAULT false, is_sample boolean DEFAULT false, is_walk_tester boolean DEFAULT false);
CREATE TABLE public.customers(id uuid PRIMARY KEY, name text);
CREATE TABLE public.jobs_ledger(id uuid PRIMARY KEY, customer_id uuid, gc_customer_id uuid, customer_name text,
  click_number text, hcp_number text, prior_numbers text[], bid_id uuid, project_id uuid, job_name text, job_address text,
  revenue numeric, payments_made numeric, status text DEFAULT 'active', collections_at timestamptz, readable boolean DEFAULT true);
CREATE TABLE public.jobs_ledger_invoices(id uuid PRIMARY KEY, job_id uuid, status text, amount numeric, sequence_order int,
  billed_at timestamptz, agreed_write_down_at timestamptz, agreed_write_down_previous_amount numeric);
CREATE TABLE public.jobs_ledger_payments(job_id uuid, invoice_id uuid, amount numeric);
CREATE TABLE public.bids(id uuid PRIMARY KEY, bid_number text, project_name text, address text);
CREATE TABLE public.estimates(id uuid PRIMARY KEY, doc_kind text, estimate_number int, title text, status text,
  bid_id uuid, contract_job_id uuid, job_ledger_id uuid);
CREATE TABLE public.job_contracts(id uuid PRIMARY KEY, job_id uuid, kind text, paper_title text, revision int, status text);
CREATE FUNCTION public.is_dev() RETURNS boolean LANGUAGE sql AS $$SELECT role = 'dev' FROM public.users WHERE id = auth.uid()$$;
CREATE FUNCTION public.can_read_job_activity(uuid,boolean) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT readable FROM public.jobs_ledger WHERE id = $1
$$;
CREATE FUNCTION public.app_today() RETURNS date LANGUAGE sql AS $$SELECT current_date$$;
CREATE FUNCTION public.apply_read_only_write_blocks() RETURNS int LANGUAGE sql AS $$SELECT 0$$;
CREATE FUNCTION public.apply_read_only_stmt_blocks() RETURNS int LANGUAGE sql AS $$SELECT 0$$;
CREATE FUNCTION public.apply_digital_twin_write_blocks() RETURNS int LANGUAGE sql AS $$SELECT 0$$;
CREATE FUNCTION public.apply_archived_read_blocks() RETURNS int LANGUAGE sql AS $$SELECT 0$$;
CREATE SCHEMA cron;
CREATE TABLE cron.job(jobid int,jobname text);
CREATE FUNCTION cron.unschedule(int) RETURNS boolean LANGUAGE sql AS $$SELECT false$$;
CREATE FUNCTION cron.schedule(text,text,text) RETURNS int LANGUAGE sql AS $$SELECT 0$$;
\ir ../../migrations/20260911195745_legal_matters.sql
\ir ../../migrations/20260911204604_legal_firm_recipients.sql
\ir ../../migrations/20261006150000_legal_matter_lifecycle.sql
\ir ../../migrations/20261025160000_legal_in_house.sql
ALTER TABLE public.legal_matters ADD COLUMN kind text NOT NULL DEFAULT 'account';
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon,authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon,authenticated,service_role;
\ir ../../migrations/20261214231515_matter_scope.sql
\ir ../../migrations/20261214231515_matter_scope.sql

\ir ../../migrations/20261229054500_matter_preservation.sql
\ir ../../migrations/20261229054500_matter_preservation.sql

-- Catch accidental writes even if a later statement reverses them.
CREATE FUNCTION public.no_writes() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Unexpected write to %',TG_TABLE_NAME; END $$;
CREATE FUNCTION public.deny(action text, args jsonb, msg text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE result jsonb;
BEGIN
  BEGIN
    result := public.matter_scope(action,args);
  EXCEPTION WHEN OTHERS THEN
    IF strpos(SQLERRM,msg) = 0 THEN RAISE; END IF;
    RETURN;
  END;
  IF strpos(coalesce(result->>'error',''),msg) = 0 THEN RAISE EXCEPTION 'Expected % for %, got %',msg,action,result; END IF;
END $$;
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
INSERT INTO public.users(id,role) VALUES (auth.uid(),'dev'), ('00000000-0000-0000-0000-000000000002','dev');
INSERT INTO public.customers VALUES ('00000000-0000-0000-0000-000000000011','ZZ Test Prismatic');
INSERT INTO public.bids VALUES ('00000000-0000-0000-0000-000000000012','ZZ-B','ZZ Test Wing','ZZ Test Loop');
INSERT INTO public.jobs_ledger(id,customer_id,gc_customer_id,customer_name,click_number,prior_numbers,bid_id,job_name,job_address,revenue,payments_made)
SELECT ('00000000-0000-0000-0000-0000000000'||v.num)::uuid,gen_random_uuid(),c.id,'ZZ Test Owner',v.num,ARRAY['old-'||v.num],b.id,v.title,v.address,v.total,0
FROM public.customers c CROSS JOIN public.bids b CROSS JOIN (VALUES
  ('21','ZZ Test Base','ZZ Test Loop',1000), ('22','ZZ Test Change','ZZ Test Loop',125),
  ('23','ZZ Test Unrelated','ZZ Test Other',5000)) v(num,title,address,total);
INSERT INTO public.jobs_ledger(id,customer_name,job_name,revenue) VALUES ('00000000-0000-0000-0000-000000000024',' ZZ Test Other ','ZZ Test Name',120);
INSERT INTO public.job_contracts SELECT gen_random_uuid(),id,'their_paper','ZZ Test Subcontract',1,'signed' FROM public.jobs_ledger WHERE click_number = '21';
INSERT INTO public.estimates SELECT gen_random_uuid(),'change_order',1,'ZZ Test Revision','draft',bid_id,id,NULL FROM public.jobs_ledger WHERE click_number IN ('21','23');
-- 1000 less 50 agreed reduction, 450 off-bill and 500 on sent bills.
-- 600 unlinked pays off-bill, then paid (100), then 50 of billed (400).
-- The billed line also has 60 linked. A 10 unlinked refund leaves 300.
INSERT INTO public.jobs_ledger_invoices
  SELECT gen_random_uuid(),id,'paid',100,1,now(),NULL,NULL FROM public.jobs_ledger WHERE click_number='21';
INSERT INTO public.jobs_ledger_invoices
  SELECT gen_random_uuid(),id,'billed',400,2,now(),now(),450 FROM public.jobs_ledger WHERE click_number='21';
INSERT INTO public.jobs_ledger_payments SELECT job_id,id,60 FROM public.jobs_ledger_invoices WHERE status='billed';
INSERT INTO public.jobs_ledger_payments SELECT job_id,NULL,600 FROM public.jobs_ledger_invoices WHERE status='billed';
INSERT INTO public.jobs_ledger_payments SELECT job_id,NULL,-10 FROM public.jobs_ledger_invoices WHERE status='billed';

CREATE TRIGGER untouched BEFORE INSERT OR UPDATE OR DELETE ON public.jobs_ledger FOR EACH STATEMENT EXECUTE FUNCTION public.no_writes();
CREATE TRIGGER untouched BEFORE INSERT OR UPDATE OR DELETE ON public.jobs_ledger_payments FOR EACH STATEMENT EXECUTE FUNCTION public.no_writes();
CREATE TRIGGER untouched BEFORE INSERT OR UPDATE OR DELETE ON public.jobs_ledger_invoices FOR EACH STATEMENT EXECUTE FUNCTION public.no_writes();
CREATE TRIGGER untouched BEFORE INSERT OR UPDATE OR DELETE ON public.legal_notification_queue FOR EACH STATEMENT EXECUTE FUNCTION public.no_writes();
CREATE TRIGGER untouched BEFORE INSERT OR UPDATE OR DELETE ON public.legal_matter_entries FOR EACH STATEMENT EXECUTE FUNCTION public.no_writes();

-- Explicit claim membership never relies on the flag or a name match.
SAVEPOINT claim_fixture;
ALTER TABLE public.jobs_ledger ADD COLUMN uncollectible_at timestamptz;
ALTER TABLE public.jobs_ledger DISABLE TRIGGER untouched;
UPDATE public.jobs_ledger SET uncollectible_at=now() WHERE click_number='23';
ALTER TABLE public.jobs_ledger ENABLE TRIGGER untouched;
\ir ../../migrations/20261229060000_legal_claim_jobs.sql
\ir ../../migrations/20261229060000_legal_claim_jobs.sql
GRANT SELECT ON public.legal_matters,public.legal_matter_jobs TO authenticated;
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['master_technician','assistant','controller','subcontractor','helpers','estimator','primary','superintendent'] LOOP
    UPDATE public.users SET role=r WHERE id=auth.uid();
    BEGIN
      PERFORM public.legal_claim_jobs('list','{"job_id":"00000000-0000-0000-0000-000000000021"}');
      ASSERT false;
    EXCEPTION WHEN insufficient_privilege THEN ASSERT SQLERRM='Access denied'; END;
  END LOOP;
  UPDATE public.users SET role='dev',read_only=true WHERE id=auth.uid();
  BEGIN
    PERFORM public.legal_claim_jobs('list','{"job_id":"00000000-0000-0000-0000-000000000021"}');
    ASSERT false;
  EXCEPTION WHEN insufficient_privilege THEN ASSERT SQLERRM='Access denied'; END;
  UPDATE public.users SET read_only=false WHERE id=auth.uid();
END $$;
SET LOCAL ROLE authenticated;
DO $$
DECLARE
  b uuid := '00000000-0000-0000-0000-000000000021';
  c uuid := '00000000-0000-0000-0000-000000000022';
  e uuid := '00000000-0000-0000-0000-000000000023';
  x uuid := '00000000-0000-0000-0000-000000000024';
  base jsonb := jsonb_build_object('job_id',b);
  v jsonb; q jsonb; p jsonb; r jsonb; mid uuid;
BEGIN
  ASSERT NOT has_function_privilege('anon','public.legal_claim_jobs(text,jsonb)','EXECUTE');
  v := public.legal_claim_jobs('list',base);
  ASSERT jsonb_array_length(v->'jobs')=3;
  q := base||jsonb_build_object('claim_ids',ARRAY[b,c],'evidence_ids',ARRAY[e],'revision',v->>'revision');
  BEGIN
    PERFORM public.legal_claim_jobs('plan',q||jsonb_build_object('evidence_ids',ARRAY[x]));
    ASSERT false;
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'Choose at least%'; END;
  BEGIN
    PERFORM public.legal_claim_jobs('plan',q||jsonb_build_object('evidence_ids',ARRAY[b]));
    ASSERT false;
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'Choose at least%'; END;
  BEGIN
    PERFORM public.legal_claim_jobs('plan',q||jsonb_build_object('claim_ids',ARRAY[e],'evidence_ids','[]'::jsonb));
    ASSERT false;
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'Restore jobs%'; END;
  p := public.legal_claim_jobs('plan',q);
  ASSERT (p->>'balance')::numeric=425;
  ASSERT NOT EXISTS (SELECT FROM public.legal_matters);
  BEGIN
    PERFORM public.legal_claim_jobs('apply',q||jsonb_build_object('plan_hash','bad'));
    ASSERT false;
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'Review expired%'; END;
  r := public.legal_claim_jobs('apply',q||jsonb_build_object('plan_hash',p->>'plan_hash'));
  mid := (r->>'matter_id')::uuid;
  ASSERT (SELECT claim_job_ids=ARRAY[b,c] AND stage='review' AND firm_id IS NULL FROM public.legal_matters WHERE id=mid);
  ASSERT (SELECT array_agg(job_id ORDER BY job_id)=ARRAY[b,c] FROM public.legal_matter_jobs WHERE matter_id=mid);
  BEGIN
    PERFORM public.legal_claim_jobs('apply',q||jsonb_build_object('plan_hash',p->>'plan_hash'));
    ASSERT false;
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'Jobs changed%'; END;
  v := public.legal_claim_jobs('list',base);
  ASSERT v->'jobs' @> jsonb_build_array(jsonb_build_object('id',e,'role','evidence','preserved',true));
  q := base||jsonb_build_object('claim_ids',ARRAY[c],'evidence_ids',ARRAY[b],'revision',v->>'revision');
  p := public.legal_claim_jobs('plan',q);
  r := public.legal_claim_jobs('apply',q||jsonb_build_object('plan_hash',p->>'plan_hash'));
  ASSERT (r->>'balance')::numeric=125;
  v := public.legal_claim_jobs('list',base);
  ASSERT v->'jobs' @> jsonb_build_array(jsonb_build_object('id',e,'role','exclude','preserved',true));
  ASSERT (SELECT array_agg(job_id)=ARRAY[c] FROM public.legal_matter_jobs WHERE matter_id=mid);
  BEGIN
    PERFORM public.legal_set_in_house(v->>'payer_key',substring(v->>'payer_key' FROM 3)::uuid,'ZZ Test',ARRAY[b,c]);
    ASSERT false;
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'Claim selection changed%'; END;
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
  BEGIN
    PERFORM public.legal_claim_jobs('list',base);
    ASSERT false;
  EXCEPTION WHEN insufficient_privilege THEN ASSERT SQLERRM LIKE 'The private archive owner%'; END;
END $$;
RESET ROLE;
UPDATE public.legal_matters SET stage='referred';
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
DO $$ BEGIN
  PERFORM public.legal_claim_jobs('list','{"job_id":"00000000-0000-0000-0000-000000000021"}');
  ASSERT false;
EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'Only open office%'; END $$;
ROLLBACK TO SAVEPOINT claim_fixture;
SELECT 'legal_claim_jobs PASSED' AS result;

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  b uuid := '00000000-0000-0000-0000-000000000021';
  c uuid := '00000000-0000-0000-0000-000000000022';
  x uuid := '00000000-0000-0000-0000-000000000024';
  args jsonb := jsonb_build_object('job_id',b);
  plan jsonb;
  out_ jsonb;
  mid uuid;
BEGIN
  ASSERT NOT has_table_privilege('authenticated','public.matter_archive_members','SELECT');
  ASSERT NOT has_table_privilege('authenticated','public.matter_archive_scope','INSERT');
  ASSERT NOT has_table_privilege('service_role','public.matter_archive_scope','SELECT');
  ASSERT NOT has_function_privilege('anon','public.matter_scope(text,jsonb)','EXECUTE');
  ASSERT NOT has_schema_privilege('authenticated','matter_scope_private','USAGE');
  BEGIN
    PERFORM * FROM public.matter_archive_scope;
    RAISE EXCEPTION 'Direct scope read succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    DELETE FROM public.matter_archive_members;
    RAISE EXCEPTION 'Direct grant removal succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  plan := public.matter_scope('resolve_project_scope',args);
  ASSERT plan->>'payer_name' = 'ZZ Test Prismatic' AND plan->>'payer_key' = 'c:00000000-0000-0000-0000-000000000011';
  ASSERT jsonb_array_length(plan->'excluded_jobs') = 2 AND jsonb_array_length(plan->'jobs') = 1;
  ASSERT plan #>> '{jobs,0,aliases,0}' = 'old-21' AND plan #>> '{jobs,0,bid_number}' = 'ZZ-B';
  ASSERT plan #>> '{jobs,0,contracts,0,title}' = 'ZZ Test Subcontract';
  ASSERT jsonb_array_length(plan #> '{jobs,0,change_orders}') = 1 AND (plan->>'ledger_balance')::numeric = 300;
  PERFORM public.deny('plan_matter_intake',args || jsonb_build_object('related_job_ids',ARRAY[x]),'share the payer');
  PERFORM public.deny('plan_matter_jobs',args,'Owner intake required');
  PERFORM public.deny('plan_matter_intake',args || '{"net_requested":0.005}','to the cent');
  args := args || '{"net_requested":280.50,"disputed":70}';
  plan := public.matter_scope('plan_matter_intake',args);
  ASSERT plan->>'matter_effect' = 'create_review' AND length(plan->>'plan_hash') = 64;
  PERFORM public.deny('apply_matter_intake',args,'stale plan');
  args := args || jsonb_build_object('plan_hash',plan->>'plan_hash');
  PERFORM public.deny('apply_matter_intake',args || '{"disputed":71}','stale plan');
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
  PERFORM public.deny('apply_matter_intake',args,'stale plan');
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
  out_ := public.matter_scope('apply_matter_intake',args);
  mid := (out_->>'matter_id')::uuid;
  ASSERT mid IS NOT NULL AND public.matter_archive_allowed(mid);
  PERFORM public.deny('apply_matter_intake',args,'Confirm reuse');
  PERFORM public.deny('plan_matter_intake',args - 'plan_hash','Confirm reuse');
  args := jsonb_build_object('job_id',b,'matter_id',mid,'related_job_ids',ARRAY[c,c,b]);
  plan := public.matter_scope('plan_matter_jobs',args);
  ASSERT plan->'added_job_ids' = to_jsonb(ARRAY[c]) AND (plan->>'duplicate_count')::int = 3;
  ASSERT (plan->>'ledger_balance')::numeric = 425 AND (plan->>'net_requested')::numeric = 280.50 AND (plan->>'disputed')::numeric = 70;
  args := args || jsonb_build_object('plan_hash',plan->>'plan_hash');
  PERFORM public.deny('apply_matter_intake',args,'stale plan');
  out_ := public.matter_scope('apply_matter_jobs',args);
  ASSERT out_->'job_ids' = to_jsonb(ARRAY[b,c]);
  PERFORM public.deny('apply_matter_jobs',args,'stale plan');
  plan := public.matter_scope('plan_matter_jobs',args - 'plan_hash');
  ASSERT plan->'added_job_ids' = '[]' AND plan->'previous_job_ids' = to_jsonb(ARRAY[b,c]);
  PERFORM public.matter_scope('apply_matter_jobs',args || jsonb_build_object('plan_hash',plan->>'plan_hash'));
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
  ASSERT NOT public.matter_archive_allowed(mid);
  PERFORM public.deny('plan_matter_intake',args - 'plan_hash','Access denied');
  PERFORM public.deny('plan_matter_jobs',args - 'plan_hash','Access denied');
  ASSERT NOT (public.matter_scope('resolve_project_scope',jsonb_build_object('job_id',b)) ? 'net_requested');
END $$;
RESET ROLE;
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
DO $$
DECLARE
  m public.legal_matters%ROWTYPE;
  owner_id uuid := auth.uid();
  b uuid := '00000000-0000-0000-0000-000000000021';
  x uuid := '00000000-0000-0000-0000-000000000024';
  args jsonb;
  plan jsonb;
  response jsonb;
  r text;
  flag text;
  other uuid;
BEGIN
  SELECT * INTO STRICT m FROM public.legal_matters;
  ASSERT m.stage = 'review' AND m.in_house_at IS NULL AND m.in_house_by IS NULL AND m.created_by = owner_id;
  ASSERT m.firm_id IS NULL AND m.released_at IS NULL AND m.ready_marked_at IS NULL;
  ASSERT (SELECT count(*) = 1 FROM public.matter_archive_members WHERE user_id = owner_id AND role='owner');
  ASSERT (SELECT count(*) = 2 FROM matter_scope_private.changes);
  ASSERT (SELECT count(*) = 2 FROM public.matter_archive_scope);
  ASSERT NOT EXISTS (SELECT FROM public.legal_matter_jobs);
  -- A real review save replaces the office selection. Archive stays separate.
  PERFORM public.legal_matter_save_review(m.payer_key,m.customer_id,m.payer_name,ARRAY[b],'{"hold":true}');
  ASSERT (SELECT count(*) = 1 FROM public.legal_matter_jobs);
  ASSERT (SELECT count(*) = 2 FROM public.matter_archive_scope);
  args := jsonb_build_object('job_id',b,'matter_id',m.id);
  plan := public.matter_scope('plan_matter_intake',args);
  ASSERT plan->>'matter_effect' = 'reuse_unchanged' AND plan->'owner_grant' = 'false';
  ASSERT (plan->>'ledger_balance')::numeric = 425 AND jsonb_array_length(plan->'jobs') = 2;
  response := public.matter_scope('apply_matter_intake',args || jsonb_build_object('plan_hash',plan->>'plan_hash'));
  ASSERT response->>'matter_id' = m.id::text AND (SELECT count(*) = 2 FROM matter_scope_private.changes);
  ASSERT (SELECT held_overrides = '{"hold":true}' FROM public.legal_matters WHERE id=m.id);
  PERFORM public.deny('plan_matter_jobs',args || jsonb_build_object('job_id',x),'does not match');
  PERFORM public.deny('plan_matter_jobs',args || jsonb_build_object('job_id','00000000-0000-0000-0000-000000000023'),'original base');
  FOREACH r IN ARRAY ARRAY['assistant','controller','master_technician','primary','subcontractor','estimator','superintendent','helpers'] LOOP
    UPDATE public.users SET role=r WHERE id=owner_id;
    ASSERT NOT public.matter_archive_allowed(m.id);
    PERFORM public.deny('resolve_project_scope',args,'Access denied');
    PERFORM public.deny('apply_matter_intake',args || jsonb_build_object('plan_hash',plan->>'plan_hash'),'Access denied');
  END LOOP;
  UPDATE public.users SET role='dev', archived_at=now() WHERE id=owner_id;
  ASSERT NOT public.matter_archive_allowed(m.id);
  PERFORM public.deny('plan_matter_intake',args,'Access denied');
  UPDATE public.users SET archived_at=NULL WHERE id=owner_id;
  FOREACH flag IN ARRAY ARRAY['read_only','is_digital_twin','is_sample','is_walk_tester'] LOOP
    EXECUTE format('UPDATE public.users SET %I=true WHERE id=$1',flag) USING owner_id;
    ASSERT NOT public.matter_archive_allowed(m.id);
    PERFORM public.deny('plan_matter_intake',args,'Access denied');
    EXECUTE format('UPDATE public.users SET %I=false WHERE id=$1',flag) USING owner_id;
  END LOOP;
  -- Changing handling invalidates old intake previews, never the preserved scope.
  UPDATE public.legal_matters SET stage='in_house' WHERE id=m.id;
  PERFORM public.deny('apply_matter_intake',args || jsonb_build_object('plan_hash',plan->>'plan_hash'),'stale plan');
  FOREACH r IN ARRAY ARRAY['in_house','review','pulled','referred','demand','suit','judgment','post_judgment','payment_plan','settled','uncollectible','dismissed'] LOOP
    UPDATE public.legal_matters SET stage=r WHERE id=m.id RETURNING * INTO m;
    ASSERT public.matter_archive_allowed(m.id);
    plan := public.matter_scope('plan_matter_intake',args);
    ASSERT plan->>'result_stage' = r AND plan @> '{"private_archive_only":true,"released_to_firm":false,"notifications":false,"owner_grant":false}';
    response := public.matter_scope('apply_matter_intake',args || jsonb_build_object('plan_hash',plan->>'plan_hash'));
    ASSERT response->>'stage'=r AND (SELECT to_jsonb(l)=to_jsonb(m) FROM public.legal_matters l WHERE id=m.id);
  END LOOP;
  UPDATE public.legal_matters SET stage='written_down' WHERE id=m.id;
  ASSERT NOT public.matter_archive_allowed(m.id);
  PERFORM public.deny('plan_matter_intake',args,'unavailable');
  UPDATE public.legal_matters SET stage='settled',closed_at=now() WHERE id=m.id;
  ASSERT NOT public.matter_archive_allowed(m.id);
  PERFORM public.deny('plan_matter_intake',args,'unavailable');
  UPDATE public.legal_matters SET closed_at=NULL,kind='person' WHERE id=m.id;
  ASSERT NOT public.matter_archive_allowed(m.id);
  PERFORM public.deny('plan_matter_intake',args,'unavailable');
  UPDATE public.legal_matters SET kind='account',stage='review',pulled_at=now() WHERE id=m.id;
  ASSERT public.matter_archive_allowed(m.id);
  UPDATE public.matter_archive_members SET revoked_at=now() WHERE matter_id=m.id AND user_id=owner_id;
  ASSERT NOT public.matter_archive_allowed(m.id);
  PERFORM public.deny('apply_matter_intake',args || jsonb_build_object('plan_hash',plan->>'plan_hash'),'Access denied');
  PERFORM public.deny('plan_matter_intake',args,'Access denied');
  ASSERT (SELECT count(*) = 2 FROM public.matter_archive_scope);

  -- A name-only account already in review requires a fresh confirmation.
  args := jsonb_build_object('job_id',x);
  plan := public.matter_scope('plan_matter_intake',args);
  ASSERT plan->>'payer_key'='n:zz test other';
  response := public.legal_matter_save_review('n:zz test other',NULL,'ZZ Test Other',ARRAY[x],'{"keep":true}');
  other := (response->>'matter_id')::uuid;
  PERFORM public.deny('apply_matter_intake',args || jsonb_build_object('plan_hash',plan->>'plan_hash'),'Confirm reuse');
  args := args || jsonb_build_object('matter_id',other);
  plan := public.matter_scope('plan_matter_intake',args);
  ASSERT plan->>'matter_effect'='reuse_unchanged';
  response := public.matter_scope('apply_matter_intake',args || jsonb_build_object('plan_hash',plan->>'plan_hash'));
  ASSERT (response->>'matter_id')::uuid=other AND public.matter_archive_allowed(other);
  ASSERT (SELECT held_overrides='{"keep":true}' AND stage='review' AND released_at IS NULL AND firm_id IS NULL
          FROM public.legal_matters WHERE id=other);
  ASSERT (SELECT count(*)=2 FROM public.legal_matter_jobs);
  ASSERT NOT EXISTS (SELECT FROM public.legal_notification_queue);
  ASSERT NOT EXISTS (SELECT FROM public.legal_matter_entries);
  ASSERT NOT EXISTS (SELECT FROM public.jobs_ledger WHERE collections_at IS NOT NULL OR status<>'active');
END $$;
-- Deliberately change fixtures between calls after the no-writes checks.
DROP TRIGGER untouched ON public.jobs_ledger;
DROP TRIGGER untouched ON public.jobs_ledger_payments;
DO $$
DECLARE
  x uuid := '00000000-0000-0000-0000-000000000024';
  mid uuid := (SELECT matter_id FROM public.matter_archive_scope WHERE job_id=x);
  args jsonb := jsonb_build_object('matter_id',mid,'job_id',x,'net_requested',30);
  plan jsonb;
BEGIN
  plan := public.matter_scope('plan_matter_intake',args);
  args := args || jsonb_build_object('plan_hash',plan->>'plan_hash');
  UPDATE public.jobs_ledger SET readable=false WHERE id=x;
  ASSERT NOT public.matter_archive_allowed(mid);
  PERFORM public.deny('apply_matter_intake',args,'Job unavailable');
  UPDATE public.jobs_ledger SET readable=true,customer_name='ZZ Test Reassigned' WHERE id=x;
  ASSERT NOT public.matter_archive_allowed(mid);
  PERFORM public.deny('apply_matter_intake',args,'does not match');
  UPDATE public.jobs_ledger SET customer_name=' ZZ Test Other ',payments_made=20 WHERE id=x;
  ASSERT public.matter_archive_allowed(mid);
  PERFORM public.deny('apply_matter_intake',args,'stale plan');
  ASSERT (SELECT count(*) = 1 FROM matter_scope_private.changes WHERE matter_id=mid);
  -- Surplus after the last bill is a credit. An unlinked refund increases the balance.
  INSERT INTO public.jobs_ledger_payments SELECT job_id,NULL,400 FROM public.jobs_ledger_invoices WHERE status='billed';
  ASSERT (SELECT matter_scope_private.balance(j)=-100 FROM public.jobs_ledger j WHERE click_number='21');
END $$;
SELECT 'matter_scope PASSED' AS result;
ROLLBACK;
