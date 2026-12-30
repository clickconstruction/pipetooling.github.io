-- Uses a local, empty PostgreSQL database only. Run from the repository root with psql -X -v ON_ERROR_STOP=1.
BEGIN;
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT current_setting('test.actor')::uuid $$;
CREATE TABLE public.users(id uuid PRIMARY KEY, name text, role text, archived_at timestamptz,
 is_sample boolean DEFAULT false, is_walk_tester boolean DEFAULT false, is_digital_twin boolean DEFAULT false, login_attached_at timestamptz DEFAULT now());
CREATE TABLE legal_matters(id uuid PRIMARY KEY, payer_name text, payer_key text, kind text, stage text DEFAULT 'in_house', closed_at timestamptz);
CREATE TABLE legal_matter_entries(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), matter_id uuid, kind text, body text, occurred_on date, meta jsonb, created_by uuid, voided_at timestamptz);
CREATE FUNCTION public.app_today() RETURNS date LANGUAGE sql AS $$ SELECT date '2026-11-01' $$;
CREATE FUNCTION public.is_dev() RETURNS boolean LANGUAGE sql AS $$ SELECT role = 'dev' FROM public.users WHERE id = auth.uid() $$;
CREATE FUNCTION public.legal_office_can_read() RETURNS boolean LANGUAGE sql AS $$ SELECT role IN ('dev','master_technician','assistant','controller') FROM public.users WHERE id = auth.uid() $$;
\i supabase/migrations/20261025140000_legal_plan_deadline_key.sql
\i supabase/migrations/20261216025603_legal_planned_actions.sql
\i supabase/migrations/20261216025603_legal_planned_actions.sql
DO $$
DECLARE
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); d uuid := gen_random_uuid(); worker uuid := gen_random_uuid();
  m uuid := gen_random_uuid(); p uuid := gen_random_uuid(); id1 uuid; t date := app_today(); r jsonb;
BEGIN
  INSERT INTO users(id,name,role) VALUES(a,'First','assistant'),(b,'Second','controller'),(d,'Third','dev'),(worker,'Field','helpers');
  INSERT INTO legal_matters(id,payer_name,payer_key,kind) VALUES(m,'Test account','c:test','account'),(p,'Restricted','p:test','person');
  ASSERT NOT has_function_privilege('anon','legal_action_feed(boolean)','execute');
  ASSERT has_function_privilege('authenticated','legal_action_feed(boolean)','execute');
  PERFORM set_config('test.actor',worker::text,true);
  ASSERT legal_action_feed() ? 'error';
  ASSERT legal_action_save(m,NULL,t,'Test','',a,'internal',7) ? 'error';
  PERFORM set_config('test.actor',a::text,true);
  ASSERT legal_action_save(m,NULL,t,'Test','',worker,'internal',7) ? 'error';
  ASSERT legal_action_save(m,NULL,t,'Test','',a,'other',7) ? 'error';
  ASSERT legal_action_save(m,NULL,t,'Test','',a,'internal',0) ? 'error';
  ASSERT legal_action_save(p,NULL,t,'Test','',a,'internal',7) ? 'error';
  ASSERT legal_action_save(m,NULL,t,repeat('a',501),'',a,'internal',7) ? 'error';
  ASSERT (SELECT count(*) FROM legal_matter_entries) = 0;
  r := legal_action_save(m,NULL,t+7,'Mail','Check',a,'statutory',7,'deadline:test');
  id1 := (r->>'entry_id')::uuid;
  ASSERT id1 IS NOT NULL AND legal_action_feed()->>'count' = '1';
  ASSERT legal_action_feed()->>'items' IS NULL;
  ASSERT legal_action_feed(false)#>>'{items,0,deadline_key}' = 'deadline:test';
  ASSERT legal_action_save(m,id1,t+8,'Mail','Check',a,'contractual',7) ? 'ok';
  ASSERT legal_action_feed()->>'count' = '0';
  PERFORM legal_action_save(m,id1,t-1,'Mail','Check',b,'contractual',3);
  ASSERT legal_action_feed()->>'count' = '0';
  PERFORM set_config('test.actor',b::text,true);
  ASSERT legal_action_feed()->>'overdue' = '1';
  UPDATE users SET archived_at = now() WHERE id = b;
  ASSERT legal_action_feed() ? 'error';
  PERFORM set_config('test.actor',a::text,true);
  ASSERT legal_action_feed()->>'unassigned' = '1';
  UPDATE legal_matter_entries SET meta = meta || '{"done_at":"2026-11-01"}'::jsonb WHERE id = id1;
  ASSERT legal_action_feed()->>'count' = '0';
  ASSERT legal_action_save(m,id1,t,'Test','',a,'internal',3) ? 'error';
  PERFORM legal_plan_add(m,t,'Old plan');
  ASSERT legal_action_feed()->>'todayCount' = '1' AND legal_action_feed()->>'unassigned' = '1';
  UPDATE legal_matter_entries SET voided_at = now();
  ASSERT legal_action_feed()->>'count' = '0';
  PERFORM set_config('test.actor',d::text,true);
  ASSERT legal_action_save(p,NULL,t,'Review','',a,'internal',3) ? 'error';
  ASSERT legal_action_save(p,NULL,t,'Review','',d,'internal',3) ? 'ok';
  ASSERT legal_action_feed()->>'count' = '1';
  PERFORM set_config('test.actor',a::text,true);
  ASSERT legal_action_feed(false)->>'count' = '0';
  ASSERT jsonb_array_length(legal_action_feed(false)->'matters') = 1;
  ASSERT NOT (legal_action_feed() ? 'matters');
  INSERT INTO legal_matter_entries(matter_id,kind,body,occurred_on,meta)
    SELECT m,'plan','Legacy',t+1,'{}'::jsonb FROM generate_series(1,1001);
  ASSERT jsonb_array_length(legal_action_feed(false)->'items') = 1001;
  UPDATE legal_matters SET closed_at = now() WHERE id = m;
  ASSERT legal_action_feed()->>'count' = '0';
  ASSERT legal_action_save(m,NULL,t,'Test','',a,'internal',3) ? 'error';
END $$;
\i supabase/tests/legal_actions/questions.sql
ROLLBACK;
