-- Run in the disposable cluster from scripts/astra/test-robot-rfi.sh only.
ALTER TABLE bids ADD COLUMN bid_number text DEFAULT '42';
CREATE TABLE customers(id uuid PRIMARY KEY,name text);
CREATE TABLE twin_questions(id uuid PRIMARY KEY, about_bid_id uuid,status text DEFAULT 'open',audience text DEFAULT 'estimator',
 kind text DEFAULT 'decision',question text DEFAULT 'P1 scope?',promoted_rfi_id uuid);
CREATE TABLE bids_submission_entries(bid_id uuid,created_by uuid,occurred_at timestamptz,notes text);
CREATE TYPE user_role AS ENUM ('dev','master_technician','assistant','controller','estimator','subcontractor','helpers','primary','superintendent');
ALTER TABLE users ALTER COLUMN role DROP DEFAULT, ALTER COLUMN role TYPE user_role USING role::user_role;
\ir ../../supabase/migrations/20260829023703_bids_rfis.sql
\ir ../../supabase/migrations/20261214085313_robot_question_rfi.sql
\ir ../../supabase/migrations/20261214085313_robot_question_rfi.sql
SELECT set_config('test.uid',key(1)::text,false);
INSERT INTO twin_credentials(id,twin_user_id,astra_only,token_hash) VALUES(key(5),key(3),true,'astra:'||repeat('a',64));
SELECT astra_bid(key(10),'request');
SELECT astra_round(key(5),astra_round(key(5),'{"op":"claim"}')||jsonb_build_object('op','finish','thread',key(8),'digest',repeat('a',64),
   'result','{"kind":"question","question":"Include the alternate?"}'::jsonb));
INSERT INTO twin_questions(id,about_bid_id) SELECT key(40),shadow_id FROM astra_runs;
INSERT INTO twin_questions(id,about_bid_id,kind) VALUES(key(41),key(10),'plans');
DO $$
DECLARE role_name user_role;
BEGIN
 FOREACH role_name IN ARRAY enum_range(NULL::user_role) LOOP
  UPDATE users SET role=role_name WHERE id=key(1);
  ASSERT (robot_question_rfi(key(10),'twin',key(40)) IS NOT NULL) =
    (role_name IN ('dev','master_technician','assistant','controller','estimator'));
 END LOOP;
 UPDATE users SET role='estimator',read_only=true WHERE id=key(1);
 ASSERT robot_question_rfi(key(10),'twin',key(40)) IS NULL;
 UPDATE users SET read_only=false WHERE id=key(1);
END $$;
GRANT USAGE ON SCHEMA auth TO authenticated;
GRANT SELECT,UPDATE ON bids,twin_questions TO authenticated;
GRANT SELECT ON users,bid_plan_sets,customers TO authenticated;
GRANT SELECT,INSERT,UPDATE ON bids_rfis,bids_submission_entries TO authenticated;
SET ROLE authenticated;
DO $$
DECLARE e uuid; d jsonb; receipt jsonb; changed jsonb;
BEGIN
 ASSERT NOT has_function_privilege('anon','robot_question_rfi(uuid,text,uuid,jsonb)','EXECUTE');
 ASSERT robot_question_rfi(key(10),'twin',key(41)) IS NULL;
 ASSERT robot_question_rfi(key(11),'twin',key(40)) IS NULL;
 e:=(astra_bid(key(10),'status')->>'event')::uuid;
 PERFORM set_config('test.uid',key(2)::text,false);
 ASSERT robot_question_rfi(key(10),'astra',e) IS NULL;
 PERFORM set_config('test.uid',key(1)::text,false);
 d:=robot_question_rfi(key(10),'astra',e);
 ASSERT d IS NOT NULL AND (SELECT count(*)=0 FROM bids_rfis);
 d:=jsonb_build_object('revision',d->>'revision','question','Include alternate?','sheet_ref','P1','robot_impact','Scope');
 receipt:=robot_question_rfi(key(10),'astra',e,d);
 ASSERT receipt#>>'{row,status}'='draft';
 ASSERT robot_question_rfi(key(10),'astra',e,d)=receipt;
 ASSERT (SELECT count(*)=1 FROM bids_submission_entries);
 ASSERT astra_bid(key(10),'status')->>'state'='waiting';
 changed:=(receipt->'row')||d||'{"question":"Updated wording?"}'::jsonb;
 ASSERT robot_question_rfi(key(10),'astra',e,changed)#>>'{row,question}'='Updated wording?';
 BEGIN
  PERFORM robot_question_rfi(key(10),'astra',e,changed||'{"question":"Stale?"}'::jsonb);
  RAISE EXCEPTION 'missed conflict';
 EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'This RFI changed%'; END;
 d:=d||jsonb_build_object('revision',robot_question_rfi(key(10),'twin',key(40))->>'revision');
 ASSERT robot_question_rfi(key(10),'twin',key(40),d)#>>'{row,rfi_number}'='2';
 ASSERT (SELECT status FROM twin_questions WHERE id=key(40))='open';
 UPDATE bids_rfis SET status='answered',answer='Include it' WHERE rfi_number=1;
 ASSERT robot_question_rfi(key(10),'astra',e)#>>'{row,answer}'='Include it';
 ASSERT astra_bid(key(10),'status')->>'state'='waiting';
 ASSERT astra_bid(key(10),'answer',e,'Include it')->>'state'='queued';
 ASSERT robot_question_rfi(key(10),'astra',e) IS NULL;
 UPDATE bids SET plans_link='new.pdf' WHERE id=key(10);
 ASSERT robot_question_rfi(key(10),'twin',key(40))->>'stale'='true';
END $$;
