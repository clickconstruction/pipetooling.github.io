-- Disposable PostgreSQL only. Test doubles for the host's session and Vault APIs.
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE SCHEMA auth; CREATE SCHEMA vault;
CREATE FUNCTION key_for(k int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT lpad(k::text,32,'0')::uuid $$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT public.key_for(current_setting('test.actor')::int) $$;
CREATE FUNCTION app_today() RETURNS date LANGUAGE sql STABLE AS $$ SELECT (now() AT TIME ZONE 'America/Chicago')::date $$;
CREATE TABLE users(id uuid PRIMARY KEY,role text,name text,archived_at timestamptz,read_only boolean DEFAULT false,is_digital_twin boolean DEFAULT false);
CREATE FUNCTION is_office_staff() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT role IN ('dev','master_technician','assistant','controller') FROM public.users WHERE id=auth.uid() $$;
CREATE FUNCTION is_read_only() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT read_only FROM public.users WHERE id=auth.uid() $$;
CREATE FUNCTION is_digital_twin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT is_digital_twin FROM public.users WHERE id=auth.uid() $$;
CREATE FUNCTION caller_is_archived() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT archived_at IS NOT NULL FROM public.users WHERE id=auth.uid() $$;
CREATE FUNCTION job_shut_to_me(j uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT coalesce(current_setting('test.locked',true),'')='yes' $$;
CREATE FUNCTION apply_read_only_write_blocks() RETURNS int LANGUAGE sql AS $$ SELECT 0 $$;
CREATE FUNCTION apply_read_only_stmt_blocks() RETURNS int LANGUAGE sql AS $$ SELECT 0 $$;
CREATE FUNCTION apply_digital_twin_write_blocks() RETURNS int LANGUAGE sql AS $$ SELECT 0 $$;
CREATE FUNCTION apply_archived_read_blocks() RETURNS int LANGUAGE sql AS $$ SELECT 0 $$;
CREATE TABLE vault.secrets (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), secret text);
CREATE VIEW vault.decrypted_secrets AS SELECT id, secret AS decrypted_secret FROM vault.secrets;
CREATE FUNCTION vault.create_secret(value text,label text,description text) RETURNS uuid LANGUAGE sql AS $$
 INSERT INTO vault.secrets(secret) VALUES(value) RETURNING id $$;
CREATE TABLE bids(id uuid PRIMARY KEY,estimator_id uuid,account_manager_id uuid,bid_number text,gc_contact_name text);
CREATE TABLE service_types(id uuid PRIMARY KEY,name text);
CREATE TABLE jobs_ledger(id uuid PRIMARY KEY, bid_id uuid, account_manager_user_id uuid, job_name text,job_address text,customer_name text,
  status text DEFAULT 'working',hcp_number text,click_number text,created_at timestamptz DEFAULT now(),billing_only boolean DEFAULT false,
  customer_id uuid,customer_address_id uuid,gc_customer_id uuid,development_id uuid,service_type_id uuid DEFAULT key_for(11));
CREATE TABLE estimates(job_ledger_id uuid,created_by uuid,status text,doc_kind text,estimate_number int,created_at timestamptz DEFAULT now());
CREATE TABLE jobs_ledger_team_members(job_id uuid,user_id uuid);
CREATE TABLE job_schedule_blocks(job_id uuid,assignee_user_id uuid,work_date date,time_start time,time_end time);
CREATE TABLE clock_sessions(job_ledger_id uuid,user_id uuid,work_date date,clocked_out_at timestamp,rejected_at timestamp,revoked_at timestamp);
CREATE TABLE jobs_ledger_thread_notes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),job_id uuid,author_user_id uuid,body text,created_at timestamptz DEFAULT clock_timestamp());
INSERT INTO users(id,role,name) VALUES(key_for(1),'estimator','Erin Dale'),(key_for(2),'helpers','Ana Dale'),(key_for(3),'helpers','Sam Lake'),
  (key_for(4),'assistant','Morgan Reed'),(key_for(5),'subcontractor','Sam Lake'),(key_for(6),'primary','Drew'),
  (key_for(7),'superintendent','Lee'),(key_for(8),'controller','Jamie'),(key_for(9),'dev','Robin'),(key_for(10),'master_technician','Terry'),
  (key_for(12),'estimator','Parker');
INSERT INTO bids VALUES(key_for(10),key_for(1),NULL,'B482','Claire Lake');
INSERT INTO service_types VALUES(key_for(11),'Plumbing');
INSERT INTO jobs_ledger(id,bid_id,account_manager_user_id,job_name,job_address,customer_name,status,hcp_number) VALUES
(key_for(20),key_for(10),key_for(4),'Willow Bend Dental','Willow Bend, Suite 200','Northline Builders','working','1042'),
(key_for(21),key_for(10),NULL,'Willow Bend Dental','Willow Bend, Suite 100','Northline Builders','waiting','1045'),
(key_for(22),NULL,NULL,'Cedar Lane House','Cedar Lane','Ellis','working','1038'),
(key_for(23),NULL,NULL,'Orchard Market','Orchard Way','Orchard','working','1012'),
(key_for(24),NULL,key_for(1),'Café','Market Row','Market','paid','1051'),
(key_for(25),NULL,NULL,'Separate job','High St','West','working','9991');
INSERT INTO estimates VALUES (key_for(22),key_for(1),'customer_accepted','estimate',316,now()),
 (key_for(23),key_for(1),'customer_accepted','change_order',318,now());
INSERT INTO jobs_ledger_team_members VALUES (key_for(20),key_for(2)),(key_for(20),key_for(5));
INSERT INTO job_schedule_blocks VALUES(key_for(20),key_for(2),app_today()+1,'08:00','10:00'),(key_for(20),key_for(3),app_today()-1,'08:00','10:00');
INSERT INTO clock_sessions VALUES
(key_for(20),key_for(2),app_today()-2,now(),NULL,NULL),
(key_for(20),key_for(2),app_today()-1,now(),now(),NULL),
(key_for(20),key_for(2),app_today(),now(),NULL,now()),
(key_for(20),key_for(2),app_today(),NULL,NULL,NULL),
(key_for(21),key_for(2),app_today(),now(),NULL,NULL),
(key_for(20),key_for(3),app_today()-4,now(),NULL,NULL);
INSERT INTO jobs_ledger_thread_notes(job_id,author_user_id,body) VALUES(key_for(20),key_for(4),'Earlier office note');
