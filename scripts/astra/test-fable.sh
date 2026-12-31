#!/bin/bash
# No connection string is accepted. Create a disposable cluster on a private socket.
set -euo pipefail
cd "$(dirname "$0")/../.."
d=$(mktemp -d /tmp/astra-pg.XXXXXX)
initdb -D "$d/db" -U postgres --no-locale -E UTF8 -A trust >/dev/null
trap 'pg_ctl -D "$d/db" -w -m fast stop >/dev/null && rm -rf -- "$d"' EXIT
pg_ctl -D "$d/db" -l "$d/log" -o "-h '' -k $d" -w start >/dev/null || { cat "$d/log"; exit 1; }
sql() { psql -X -U postgres -h "$d" -d postgres -v ON_ERROR_STOP=1 -q "$@"; }
sql -f scripts/astra/fixture.sql
migration=supabase/migrations/20261214040835_astra_request_rounds.sql
sql -f "$migration" >/dev/null
sql -f "$migration" >/dev/null
migration=supabase/migrations/20261214051910_astra_fleet.sql
sql -f "$migration" >/dev/null
sql -f "$migration" >/dev/null
migration=supabase/migrations/20261214082835_bid_robot_pipeline.sql
sql -f "$migration" >/dev/null
sql -f "$migration" >/dev/null
migration=supabase/migrations/20261214174501_astra_auto_pickup.sql
sql -f "$migration" >/dev/null
sql -f "$migration" >/dev/null
migration=supabase/migrations/20261214194404_astra_plan_recovery.sql
sql -f "$migration" >/dev/null
sql <<'SQL'
ALTER TABLE users ADD COLUMN is_sample boolean DEFAULT false, ADD COLUMN is_walk_tester boolean DEFAULT false;
ALTER TABLE astra_runs ADD COLUMN IF NOT EXISTS count_log jsonb DEFAULT '[]',ADD COLUMN IF NOT EXISTS count_start jsonb;
ALTER TABLE twin_shadow_runs ADD COLUMN locked_total numeric, ADD COLUMN locked_at timestamptz;
ALTER TABLE price_book_entries ADD COLUMN id uuid DEFAULT gen_random_uuid();
CREATE TABLE labor_book_versions(id uuid,is_robot boolean,archived_at timestamptz,service_type_id uuid);
CREATE TABLE labor_book_entries(version_id uuid,fixture_type_id uuid,rough_in_hrs numeric,top_out_hrs numeric,trim_set_hrs numeric);
CREATE TABLE bids_count_rows(bid_id uuid,bid_version_id uuid,fixture text,count numeric,unit text);
ALTER TABLE bids ADD COLUMN IF NOT EXISTS bid_review jsonb;
UPDATE bids SET distance_from_office=2,plans_robot_readable=true;
INSERT INTO twin_credentials(id,twin_user_id,astra_only,token_hash) VALUES(key(5),key(3),true,'astra:'||repeat('a',64));
SQL
# Apply the production Astra status logic against the minimal local fixture.
sed -n '81,232p' supabase/migrations/20261214204145_astra_full_bid.sql | sql
for pass in 1 2; do sql -f supabase/migrations/20261231045404_independent_fable_estimator.sql; done
for pass in 1 2; do sql -f supabase/migrations/20261231061051_fable_automatic_extra.sql; done
for pass in 1 2; do sql -f supabase/migrations/20261231070921_fable_large_plan_recovery.sql; done
sql <<'SQL'
SELECT set_config('test.uid',key(1)::text,false);
DO $$
DECLARE b uuid:=key(9); me uuid:=key(1); j uuid; t jsonb; r astra_runs; a jsonb; x jsonb; digest1 text:=repeat('a',64);
BEGIN
 ASSERT NOT has_table_privilege('authenticated','fable_estimates','SELECT');
 ASSERT NOT has_function_privilege('authenticated','fable_packet(uuid,uuid,text)','EXECUTE');
 ASSERT NOT has_function_privilege('anon','fable_bid(uuid,text,uuid,uuid,jsonb)','EXECUTE');
 FOR i IN 1..9 LOOP
  UPDATE users SET role=(ARRAY['dev','master_technician','assistant','controller','estimator','subcontractor','helpers','primary','superintendent'])[i] WHERE id=me;
  ASSERT (fable_bid(b) IS NOT NULL)=(i<=5);
 END LOOP;
 UPDATE users SET role='estimator' WHERE id=me;
 ASSERT fable_bid(b)->>'state'='empty';
 t:=fable_bid(b,'both');j:=(t->>'id')::uuid;
 ASSERT t->>'state'='claimed';
 SELECT * INTO r FROM astra_runs WHERE bid_id=b;
 ASSERT NOT has_function_privilege('authenticated','fable_pickup()','EXECUTE');
 ASSERT NOT has_function_privilege('anon','fable_poll()','EXECUTE');
 ASSERT NOT has_function_privilege('authenticated','fable_submitted(uuid,uuid,text,int)','EXECUTE');
 -- Roll back a separate automatic run before continuing the manual request tests.
 BEGIN
   DELETE FROM fable_estimates WHERE id=j;
   ASSERT fable_pickup() IS NULL;
   UPDATE astra_runs SET digest=digest1 WHERE id=r.id;
   UPDATE bids SET bid_review='{"revisit":"2027-01-01"}' WHERE id=b;
   ASSERT fable_pickup() IS NULL;
   UPDATE bids SET bid_review=NULL,robot_way='blind' WHERE id=b;
   ASSERT fable_pickup() IS NULL;
   UPDATE bids SET robot_way='beside',project_name='ZZ Test Office' WHERE id=b;
   ASSERT fable_pickup() IS NULL;
   UPDATE bids SET project_name='Office' WHERE id=b;
   t:=fable_pickup();
   ASSERT t->>'digest'=digest1 AND (t->>'owner')::uuid=me;
   ASSERT fable_pickup() IS NULL;
   ASSERT fable_bid(b,'add',r.event_id)->>'state'='refresh';
   ASSERT fable_packet((t->>'id')::uuid,me,repeat('b',64)) IS NULL;
   ASSERT fable_packet((t->>'id')::uuid,me,digest1) IS NOT NULL;
   ASSERT NOT has_function_privilege('authenticated','fable_probe()','EXECUTE');
   ASSERT NOT has_function_privilege('authenticated','fable_recover(uuid)','EXECUTE');
   ASSERT fable_probe() IS NULL;
   BEGIN
     UPDATE fable_estimates SET requested_at=now()-interval '20 minutes';
     ASSERT fable_probe()->>'id'=t->>'id';
     UPDATE bids SET robot_way='blind' WHERE id=b;
     ASSERT fable_recover((t->>'id')::uuid) IS NULL;
     UPDATE bids SET robot_way='beside' WHERE id=b;
     x:=fable_recover((t->>'id')::uuid);
     ASSERT x->>'id' IS NOT NULL AND x->>'id'<>t->>'id';
     ASSERT fable_recover((t->>'id')::uuid) IS NULL;
     ASSERT fable_packet((x->>'id')::uuid,me,digest1) IS NOT NULL;
     UPDATE fable_estimates SET requested_at=now()-interval '20 minutes';
     ASSERT fable_probe() IS NULL;
     RAISE EXCEPTION USING ERRCODE='P7002';
   EXCEPTION WHEN SQLSTATE 'P7002' THEN NULL;
   END;
   ASSERT fable_submitted((t->>'id')::uuid,me,'msgbatch_fixture',3);
   ASSERT NOT fable_submitted((t->>'id')::uuid,me,'msgbatch_duplicate',3);
   UPDATE fable_estimates SET requested_at=now()-interval '1 hour',poll_after=now()-interval '1 minute';
   ASSERT fable_bid(b)->>'state'='running';
   ASSERT fable_poll()->>'handle'='msgbatch_fixture';
   ASSERT fable_poll() IS NULL;
   BEGIN
     PERFORM fable_complete((t->>'id')::uuid,me,'{"model":"claude-fable-5-2","total":null,"items":[{"item":"Valve","amount":null}]}','unpriced');
     ASSERT fable_bid(b)->>'state'='held';
     ASSERT fable_bid(b)#>>'{partial,items,0,item}'='Valve';
     ASSERT fable_bid(b)->>'fable' IS NULL AND fable_bid(b,'history')='[]'::jsonb;
     UPDATE bids SET robot_way='blind' WHERE id=b;
     ASSERT fable_bid(b) IS NULL;
     RAISE EXCEPTION USING ERRCODE='P7003';
   EXCEPTION WHEN SQLSTATE 'P7003' THEN NULL;
   END;
   UPDATE bids SET robot_way='blind' WHERE id=b;
   PERFORM fable_complete((t->>'id')::uuid,me,'{}',NULL);
   ASSERT (SELECT problem='changed' AND result IS NULL FROM fable_estimates WHERE id=(t->>'id')::uuid);
   RAISE EXCEPTION USING ERRCODE='P7001';
 EXCEPTION WHEN SQLSTATE 'P7001' THEN NULL;
 END;
 ASSERT fable_bid(b,'both') IS NULL;
 ASSERT fable_bid(b,'add',r.event_id)->>'state'='refresh';
 ASSERT fable_packet(j,key(2),digest1) IS NULL;
 PERFORM fable_complete(j,me,NULL,'limit');
 ASSERT fable_bid(b)->>'state'='held';
 j:=(fable_bid(b,'retry',r.event_id,j)->>'id')::uuid;
 ASSERT (SELECT count(*) FROM astra_runs WHERE bid_id=b)=1;
 t:=fable_packet(j,me,digest1);
 ASSERT t#>>'{entries,0,name}'='Lav' AND NOT t ? 'result';
 ASSERT fable_packet(j,me,digest1) IS NULL;
 a:=jsonb_build_object('items',jsonb_build_array(jsonb_build_object('entry','Lav','book',t#>>'{entries,0,version}','rate',42.5)),
   'model','claude-fable-5-2','travelRate',1,'total',100,'miles',2);
 PERFORM fable_complete(j,me,a,NULL);
 ASSERT fable_bid(b)->>'state'='waiting';
 UPDATE astra_runs SET state='review',digest=digest1,result=jsonb_build_object('kind','draft','estimate',a) WHERE id=r.id;
 UPDATE twin_shadow_runs SET status='locked',locked_total=100 WHERE shadow_bid_id=r.shadow_id;
 ASSERT fable_bid(b)->>'state'='done';
 x:='{"revision":0,"lines":[{"item":"Lav","qty":3,"note":"test"}]}';
 ASSERT jsonb_array_length(fable_bid(b,'save',r.event_id,j,x)->'reviews')=1;
 ASSERT fable_bid(b,'save',r.event_id,j,x) IS NULL;
 ASSERT jsonb_array_length(fable_bid(b,'history'))=1;
 UPDATE astra_runs SET digest=repeat('b',64) WHERE id=r.id;
 ASSERT fable_bid(b)->>'state'='changed' AND fable_bid(b)->>'fable' IS NULL;
 UPDATE bids SET robot_way='blind' WHERE id=b;
 ASSERT fable_bid(b) IS NULL AND fable_bid(b,'history') IS NULL;
 UPDATE bids SET robot_way='beside',estimator_id=key(2) WHERE id=b;
 ASSERT fable_bid(b) IS NULL;
END $$;
SQL
echo "Fable permissions, transaction, retry, pairing and draft tests passed"
