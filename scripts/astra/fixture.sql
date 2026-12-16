-- Minimal dependencies in the disposable database created by test-db.sh.
CREATE ROLE authenticated;
CREATE ROLE anon;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT current_setting('test.uid')::uuid $$;
CREATE FUNCTION public.apply_read_only_write_blocks() RETURNS void LANGUAGE sql AS $$ SELECT $$;
CREATE FUNCTION public.apply_read_only_stmt_blocks() RETURNS void LANGUAGE sql AS $$ SELECT $$;
CREATE FUNCTION public.apply_digital_twin_write_blocks() RETURNS void LANGUAGE sql AS $$ SELECT $$;
CREATE FUNCTION public.apply_archived_read_blocks() RETURNS void LANGUAGE sql AS $$ SELECT $$;
CREATE TABLE users (id uuid PRIMARY KEY,role text DEFAULT 'estimator',archived_at timestamptz,read_only boolean DEFAULT false,
 is_digital_twin boolean DEFAULT false,twin_kind text);
CREATE TABLE service_types (id uuid PRIMARY KEY,name text);
CREATE TABLE bids (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), estimator_id uuid, project_name text,address text,
 customer_id uuid,service_type_id uuid,distance_from_office numeric,plans_link text,gc_builder_id uuid,bid_due_date date,
 twin_source_bid_id uuid,created_by uuid,plan_pages text,priced_on_set_id uuid,selected_bid_version_id uuid,design_drawing_plan_date date,
 bid_date_sent date,outcome text,adopted_into_bid_id uuid,working_board_archived_at timestamptz,plans_robot_readable boolean,
 created_at timestamptz DEFAULT now(),robot_requested_at timestamptz,
 robot_way text DEFAULT 'beside',robot_opt_out boolean DEFAULT false);
CREATE FUNCTION robots_beside_refusal(p_bid_id uuid,p_user uuid) RETURNS text LANGUAGE sql AS $$
 SELECT CASE WHEN robot_opt_out OR robot_way<>'beside' THEN 'no' END FROM bids WHERE id=p_bid_id;
$$;
CREATE TABLE bid_plan_sets (id uuid DEFAULT gen_random_uuid(), bid_id uuid,link text,updated_at timestamptz DEFAULT now());
CREATE TABLE twin_credentials (id uuid PRIMARY KEY,twin_user_id uuid,revoked_at timestamptz,stopped_at timestamptz,token_hash text);
CREATE TABLE twin_shadow_runs (shadow_bid_id uuid,reference_bid_id uuid,twin_user_id uuid,assisted_at timestamptz,status text DEFAULT 'open');
CREATE UNIQUE INDEX live_ref ON twin_shadow_runs (reference_bid_id) WHERE status<>'void';
CREATE TABLE price_book_versions(id uuid DEFAULT gen_random_uuid(), service_type_id uuid, is_robot boolean, bid_id uuid);
CREATE TABLE fixture_types(id uuid DEFAULT gen_random_uuid(), name text);
CREATE TABLE price_book_entries(version_id uuid, fixture_type_id uuid, total_price numeric, sequence_order int);
CREATE FUNCTION key(i int) RETURNS uuid LANGUAGE sql AS $$ SELECT lpad(i::text,32,'0')::uuid $$;
INSERT INTO users(id,is_digital_twin) VALUES(key(1),false),(key(2),false),(key(3),true);
INSERT INTO service_types VALUES(key(4),'Plumbing');
UPDATE users SET read_only=true WHERE is_digital_twin;
INSERT INTO bids(id,estimator_id,project_name,service_type_id,plans_link)
 SELECT key(i),key(1),CASE WHEN i=9 THEN 'Real' ELSE 'ZZ Test '||i END,key(4),'sample.pdf'
 FROM generate_series(9,20) i;
INSERT INTO price_book_versions(service_type_id,is_robot) VALUES(key(4),true);
INSERT INTO fixture_types(name) VALUES('Lav');
INSERT INTO price_book_entries SELECT v.id, f.id, 42.50, 1 FROM price_book_versions v,fixture_types f;

CREATE TABLE app_settings(key text PRIMARY KEY,value_text text);
