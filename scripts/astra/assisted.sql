BEGIN;
SELECT set_config('test.uid',key(1)::text,true);
INSERT INTO twin_credentials(id,twin_user_id,astra_only,astra_auto,token_hash)
 VALUES(key(5),key(3),true,true,'astra:'||repeat('a',64));
INSERT INTO app_settings VALUES ('robots_beside_v1',jsonb_build_object('off',jsonb_build_array(key(2)))::text);
INSERT INTO bids(id,estimator_id,service_type_id,project_name,plans_link,bid_due_date)
 VALUES(key(60),key(1),key(4),'Hall','one.pdf',current_date),
       (key(61),NULL,key(4),'School',NULL,NULL),
       (key(62),key(2),key(4),'Station',NULL,NULL),
       (key(63),key(1),NULL,'Other',NULL,NULL),
       (key(64),key(3),key(4),'Twin',NULL,NULL);
INSERT INTO bids(id,estimator_id,service_type_id,project_name,plans_link,robot_way,bid_due_date)
 VALUES(key(65),key(1),key(4),'Library','two.pdf','blind',current_date+1);
INSERT INTO bids(id,estimator_id,service_type_id,project_name,plans_link,robot_opt_out)
 VALUES(key(66),key(1),key(4),'Manual','three.pdf',true);
DO $$
DECLARE
  t jsonb; v jsonb; e uuid; claim jsonb:='{"op":"claim","step":"takeoff"}';
  finish jsonb:=jsonb_build_object('op','finish','step','takeoff','thread',key(31),'digest',repeat('a',64));
BEGIN
  ASSERT (SELECT count(*)=2 FROM bids WHERE id IN (key(60),key(61)) AND robot_way='beside');
  ASSERT (SELECT count(*)=6 FROM bids WHERE id IN (key(9),key(62),key(63),key(64),key(65),key(66)) AND robot_way='blind');
  ASSERT NOT EXISTS (SELECT FROM astra_ready_ids() a(id) WHERE id=key(66));
  INSERT INTO twin_shadow_runs(shadow_bid_id,reference_bid_id,twin_user_id) VALUES(key(20),key(63),key(3));
  UPDATE bids SET robot_way='beside' WHERE id=key(63);
  ASSERT EXISTS (SELECT FROM twin_shadow_runs WHERE reference_bid_id=key(63) AND assisted_at IS NULL);
  ASSERT NOT has_function_privilege('authenticated','astra_mark_assisted()','execute');
  ASSERT NOT has_table_privilege('authenticated','astra_runs','select');
  t:=astra_round(key(5),claim);
  ASSERT EXISTS (SELECT FROM twin_shadow_runs WHERE reference_bid_id=key(60) AND assisted_at IS NOT NULL);
  ASSERT astra_round(key(5),t||finish||'{"result":{"kind":"draft","lines":[{"count":2,"page":1,"name":"Lav","source":"P1"},{"count":1,"page":2,"name":"Unknown","source":"P2"}]}}')->>'state'='saved';
  ASSERT astra_bid(key(60))#>>'{checkpoint,lines,0,amount}'='85.00';
  ASSERT astra_bid(key(60))#>>'{checkpoint,lines,1,amount}' IS NULL;
  t:=astra_round(key(5),claim);
  ASSERT t#>>'{counts,kind}'='draft';
  ASSERT astra_round(key(5),t||finish||'{"result":{"kind":"question","question":"Include second floor?"}}')->>'state'='saved';
  v:=astra_bid(key(60));
  ASSERT v#>>'{result,question}'='Include second floor?' AND v#>>'{checkpoint,planDigest}'=repeat('a',64);
  e:=(v->>'event')::uuid;
  PERFORM set_config('test.uid',key(2)::text,true);
  ASSERT astra_bid(key(60)) IS NULL;
  PERFORM set_config('test.uid',key(1)::text,true);
  UPDATE users SET read_only=true WHERE id=key(1);
  ASSERT astra_bid(key(60)) IS NULL;
  UPDATE users SET read_only=false WHERE id=key(1);
  UPDATE bids SET estimator_id=key(2) WHERE id=key(60);
  PERFORM set_config('test.uid',key(2)::text,true);
  ASSERT astra_bid(key(60))->>'state'='reassigned';
  UPDATE bids SET estimator_id=key(1) WHERE id=key(60);
  PERFORM set_config('test.uid',key(1)::text,true);
  UPDATE bids SET plans_link='new.pdf' WHERE id=key(60);
  v:=astra_bid(key(60),'answer',e,'Too late');
  ASSERT v->>'state'='stale' AND v->>'checkpoint' IS NULL AND v->>'decisions' IS NULL;
  UPDATE bids SET plans_link='one.pdf' WHERE id=key(60);
  v:=astra_bid(key(60),'answer',e,'Base only');
  ASSERT v->>'state'='queued' AND v#>>'{decisions,0,event}'=e::text AND v#>>'{decisions,0,by}'=key(1)::text;
  v:=astra_bid(key(60),'answer',e,'Duplicate');
  ASSERT jsonb_array_length(v->'decisions')=1 AND v#>>'{decisions,0,answer}'='Base only';
  t:=astra_round(key(5),claim);
  ASSERT t#>>'{history,0,answer}'='Base only' AND t#>>'{counts,lines,0,count}'='2';
  UPDATE astra_runs SET expires_at=now()-interval '1 minute' WHERE id=(t->>'run')::uuid;
  ASSERT astra_bid(key(60))->>'holdDetail'='expired';
  UPDATE astra_runs SET expires_at=now()+interval '1 minute' WHERE id=(t->>'run')::uuid;
  ASSERT astra_round(key(5),t||'{"op":"fail","reason":"invalid","step":"book:2"}')->>'state'='saved';
  ASSERT astra_bid(key(60))->>'holdDetail'='book:2';
  ASSERT astra_round(key(5),t||'{"op":"fail","reason":"invalid","step":"page:1"}')->>'state'='lost';
  ASSERT astra_bid(key(60))->>'holdDetail'='book:2';
  UPDATE astra_runs SET lease=key(105) WHERE id=(t->>'run')::uuid;
  ASSERT astra_bid(key(60))->>'holdDetail' IS NULL;
  UPDATE astra_runs SET lease=(t->>'lease')::uuid WHERE id=(t->>'run')::uuid;
  v:=astra_bid(key(60));
  ASSERT v->>'state'='held' AND v#>>'{checkpoint,kind}'='draft';
  UPDATE app_settings SET value_text=jsonb_build_object('off',jsonb_build_array(key(1)))::text;
  v:=astra_bid(key(60));
  ASSERT v->>'training'='true' AND v->>'holdDetail' IS NULL AND v->>'checkpoint' IS NULL AND v->>'decisions' IS NULL;
  ASSERT NOT coalesce((v->>'canResume')::boolean,false);
  DELETE FROM app_settings;
  BEGIN
    v:=astra_bid(key(60));
    ASSERT v->>'canResume'='true';
    e:=(v->>'event')::uuid;
    ASSERT astra_bid(key(60),'resume_takeoff',key(81))->>'state'='held';
    UPDATE bids SET robot_way='blind' WHERE id=key(60);
    ASSERT astra_bid(key(60),'resume_takeoff',e)->>'state'='held';
    UPDATE bids SET robot_way='beside' WHERE id=key(60);
    v:=astra_bid(key(60),'resume_takeoff',e);
    ASSERT v->>'state'='queued' AND v->>'event'<>e::text AND v->>'canResume'='false';
    ASSERT astra_bid(key(60),'resume_takeoff',e)->>'event'=v->>'event';
    t:=astra_round(key(5),claim);
    ASSERT t#>>'{counts,lines,0,count}'='2' AND t#>>'{history,0,answer}'='Base only';
    ASSERT t->>'digest'=repeat('a',64);
    RAISE EXCEPTION SQLSTATE 'ZX001';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
  END;
  t:=astra_round(key(5),claim);
  ASSERT EXISTS (SELECT FROM twin_shadow_runs WHERE reference_bid_id=key(65) AND assisted_at IS NULL);
  finish:=finish||jsonb_build_object('thread',key(32));
  ASSERT astra_round(key(5),t||finish||'{"result":{"kind":"question","question":"Scope?"}}')->>'state'='saved';
  e:=(t->>'event')::uuid;
  v:=astra_bid(key(65),'answer',e,'No');
  ASSERT v->>'state'='waiting' AND v->>'result' IS NULL AND v->>'decisions' IS NULL;
  ASSERT astra_bid(key(65),'visibility',e,'beside')#>>'{result,question}'='Scope?';
  ASSERT astra_bid(key(65),'visibility',e,'end')->>'result' IS NULL;
  ASSERT EXISTS (SELECT FROM twin_shadow_runs WHERE reference_bid_id=key(65) AND assisted_at IS NOT NULL);
END $$;
ROLLBACK;

-- Unassigned pickup, later assignment and a complete priced pass. The
-- disposable fixture needs only the columns written to the robot's own copy.
BEGIN;
ALTER TABLE astra_runs ADD COLUMN IF NOT EXISTS count_log jsonb NOT NULL DEFAULT '[]';
ALTER TABLE price_book_entries ADD COLUMN id uuid DEFAULT gen_random_uuid();
INSERT INTO fixture_types(name) VALUES ('Travel & Rentals (per mile from office)');
INSERT INTO price_book_entries(version_id,fixture_type_id,total_price,sequence_order)
  SELECT v.id,f.id,2,2 FROM price_book_versions v,fixture_types f WHERE f.name LIKE 'Travel%';
CREATE TABLE bids_count_rows(id uuid DEFAULT gen_random_uuid(),bid_id uuid,fixture text,count numeric,
  unit text,page text,group_tag text,sequence_order integer);
CREATE TABLE bid_pricing_assignments(bid_id uuid,count_row_id uuid,price_book_entry_id uuid,
  price_book_version_id uuid,unit_price_override numeric,is_fixed_price boolean);
SELECT set_config('test.uid',key(1)::text,true);
INSERT INTO twin_credentials(id,twin_user_id,astra_only,astra_auto,token_hash)
 VALUES(key(5),key(3),true,true,'astra:'||repeat('a',64));
INSERT INTO bids(id,service_type_id,project_name,plans_link,bid_due_date,distance_from_office)
 VALUES(key(70),key(4),'Studio','studio.pdf',current_date,10);
DO $$
DECLARE
  t jsonb; v jsonb; e uuid; claim jsonb:='{"op":"claim","step":"takeoff"}';
  finish jsonb:=jsonb_build_object('op','finish','step','takeoff','thread',key(33),'digest',repeat('b',64));
BEGIN
  t:=astra_round(key(5),claim);
  ASSERT astra_bid(key(70)) IS NULL;
  ASSERT astra_round(key(5),t||finish||'{"result":{"kind":"draft","pages":1,"lines":[{"count":2,"page":1,"name":"Lav",
    "source":"P1","links":[{"role":"description","page":2,"source":"P6 Lav"}]}]}}')->>'state'='invalid';
  ASSERT astra_round(key(5),t||finish||'{"result":{"kind":"draft","pages":3,"lines":[{"count":2,"page":1,"name":"Lav",
    "source":"P1","links":[{"role":"description","page":2,"source":"P6 Lav","url":"discard"}],
    "planCheck":{"comparison":"P1 L1 vs P6 L1","discrepancy":"P1 shows two, P6 calls for three.",
    "priority":{"discrepancy":"resolve","missing":"talk"},"missing":"Find the mounting detail.","amount":1,"cost":123}}]}}')->>'state'='saved';
  t:=astra_round(key(5),claim);
  ASSERT astra_round(key(5),t||finish||'{"result":{"kind":"question","question":"Use one crew day?"}}')->>'state'='saved';
  ASSERT astra_bid(key(70)) IS NULL;
  UPDATE bids SET estimator_id=key(1) WHERE id=key(70);
  ASSERT astra_bid(key(70),'review_recap',NULL,'[]')='[]'::jsonb;
  ASSERT (SELECT owner_id IS NULL FROM astra_runs WHERE bid_id=key(70));
  v:=astra_bid(key(70));
  ASSERT v#>'{checkpoint,lines,0,planCheck}'='{"comparison":"P1 L1 vs P6 L1",
    "discrepancy":"P1 shows two, P6 calls for three.","priority":{"discrepancy":"resolve","missing":"talk"},"missing":"Find the mounting detail."}'::jsonb;
  ASSERT v#>'{checkpoint,lines,0,links}'='[{"role":"description","page":2,"source":"P6 Lav"}]'::jsonb;
  ASSERT v#>>'{checkpoint,lines,0,amount}'='85.00';
  e:=(v->>'event')::uuid;
  ASSERT astra_bid(key(70),'review_recap',NULL,'[]')=jsonb_build_array(jsonb_build_object('id',key(70),'seen',NULL));
  ASSERT NOT EXISTS (SELECT FROM robot_review_private.visits);
  ASSERT NOT has_function_privilege('authenticated','robot_review_private.recap(uuid)','execute');
  ASSERT NOT has_schema_privilege('authenticated','robot_review_private','usage');
  ASSERT NOT has_table_privilege('authenticated','robot_review_private.visits','select');
  ASSERT NOT has_table_privilege('authenticated','robot_review_private.decisions','insert');
  DECLARE
    req jsonb:=jsonb_build_object('reviewKey',v->>'reviewKey','subject','P1 room 10','choice','checked','detail','');
    visit jsonb; reply jsonb;
  BEGIN
    ASSERT astra_bid(key(70),'review_visit',key(80),req::text) IS NULL;
    ASSERT astra_bid(key(70),'review_decide',e,req::text) IS NULL;
    visit:=astra_bid(key(70),'review_visit',e,req::text);
    ASSERT visit->>'seen' IS NULL AND visit#>>'{current,question}'='Use one crew day?';
    reply:=astra_bid(key(70),'review_decide',e,req::text);
    ASSERT reply->>'saved' IS NOT NULL;
    ASSERT astra_bid(key(70),'review_decide',e,req::text) IS NULL;
    req:=req||jsonb_build_object('supersedes',reply->>'saved','choice','answered','detail','Addendum 02');
    ASSERT astra_bid(key(70),'review_decide',e,req::text)->>'saved' IS NOT NULL;
    ASSERT astra_bid(key(70),'review_decide',e,req::text) IS NULL;
    visit:=astra_bid(key(70),'review_visit',e,req::text);
    ASSERT visit->>'seen' IS NOT NULL AND visit->>'changed'='false';
    reply:=astra_bid(key(70),'review_recap',NULL,jsonb_build_array(key(70),key(9))::text);
    ASSERT jsonb_array_length(reply)=1 AND reply#>>'{0,notes,0,detail}'='Addendum 02';
    ASSERT jsonb_array_length(reply#>'{0,notes}')=1 AND reply#>>'{0,current}' IS NULL;
    ASSERT visit#>>'{history,0,detail}'='Addendum 02' AND visit#>>'{history,1,choice}'='checked';
    PERFORM set_config('test.uid',key(2)::text,true);
    ASSERT astra_bid(key(70),'review_recap',NULL,'[]')='[]'::jsonb;
    ASSERT astra_bid(key(70),'review_visit',e,req::text) IS NULL;
    PERFORM set_config('test.uid',key(1)::text,true);
    UPDATE users SET read_only=true WHERE id=key(1);
    ASSERT astra_bid(key(70),'review_recap',NULL,'[]')='[]'::jsonb;
    UPDATE users SET read_only=false WHERE id=key(1);
    UPDATE bids SET robot_way='blind' WHERE id=key(70);
    ASSERT astra_bid(key(70),'review_recap',NULL,'[]')='[]'::jsonb;
    ASSERT astra_bid(key(70),'review_visit',e,req::text) IS NULL;
    UPDATE bids SET robot_way='beside' WHERE id=key(70);
    INSERT INTO app_settings VALUES('robots_beside_v1',jsonb_build_object('off',jsonb_build_array(key(1)))::text);
    ASSERT astra_bid(key(70),'review_visit',e,req::text) IS NULL;
    ASSERT astra_bid(key(70),'review_recap',NULL,'[]')='[]'::jsonb;
    DELETE FROM app_settings;
    UPDATE bids SET bid_due_date=current_date+1 WHERE id=key(70);
    reply:=astra_bid(key(70),'review_recap',NULL,'[]');
    ASSERT reply#>>'{0,previous,due}'=current_date::text AND reply#>>'{0,current,due}'=(current_date+1)::text;
    ASSERT astra_bid(key(70),'review_recap',NULL,'[]')=reply;
    ASSERT astra_bid(key(70),'review_visit',e,req::text) IS NULL;
    ASSERT astra_bid(key(70),'answer',e,'Yes')->>'state'='queued';
    ASSERT astra_bid(key(70),'review_decide',e,req::text) IS NULL;
  END;
  t:=astra_round(key(5),claim);
  ASSERT t#>>'{history,0,answer}'='Yes';
  BEGIN
    ASSERT astra_round(key(5),t||'{"op":"fail","reason":"invalid","step":"private text"}')->>'state'='saved';
    ASSERT NOT EXISTS (SELECT FROM robot_review_private.holds WHERE run_id=(t->>'run')::uuid);
    RAISE EXCEPTION SQLSTATE 'ZX001';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
  END;
  finish:=finish||'{"result":{"kind":"estimate","pages":3,"sheets":["P1","P6","P7"],"miles":10,
    "crew":1,"scheduledDays":1,"basis":"One day","noExtras":"Fixtures only",
    "items":[{"section":"fixture","item":"Lav","entry":"Lav","ref":1,"page":1,"qty":2,
      "planCheck":{"comparison":"P7 confirms wall mounting for L1.","cost":"P7 carrier. Verify allowance.","priority":{"cost":"cost"},"missing":""},
      "links":[{"role":"installation","page":3,"source":"P7 detail 1"},{"role":"description","page":1,"source":"ignore"}],
      "hours":2,"source":"P1","match":"direct","method":"counted"}]}}';
  ASSERT astra_round(key(5),t||finish)->>'state'='saved';
  ASSERT astra_round(key(5),t||finish)->>'state'='saved';
  UPDATE astra_runs SET count_log=jsonb_build_array(
    jsonb_build_object('by',key(1),'line',0,'receipt',key(91),'action','keep','at',now(),'quantity',3),
    jsonb_build_object('by',key(2),'line',0,'receipt',key(92),'action','keep','at',now(),'quantity',4))
    WHERE bid_id=key(70);
  v:=astra_bid(key(70));
  ASSERT v#>'{result,lines,0,planCheck}'='{"comparison":"P7 confirms wall mounting for L1.",
    "discrepancy":"P1 shows two, P6 calls for three.","priority":{"discrepancy":"resolve","cost":"cost"},"cost":"P7 carrier. Verify allowance."}'::jsonb;
  ASSERT robot_review_private.plan_check('{"missing":"","cost":12}', '{"missing":"Check rough-in."}', false)
    = '{"planCheck":{"missing":"Check rough-in."}}'::jsonb;
  ASSERT NOT has_function_privilege('authenticated','robot_review_private.plan_check(jsonb,jsonb,boolean)','EXECUTE');
  ASSERT v#>>'{result,estimate,items,0,ref}'='1' AND v#>>'{result,lines,0,page}'='1';
  ASSERT v#>'{result,lines,0,links}'='[{"role":"description","page":2,"source":"P6 Lav"},
    {"role":"installation","page":3,"source":"P7 detail 1"}]'::jsonb;
  ASSERT v->>'state'='review' AND (v#>>'{result,estimate,total}')::numeric=105;
  ASSERT v#>>'{decisions,0,answer}'='Yes' AND v->>'checkpoint' IS NULL;
  e:=(v->>'event')::uuid;
  t:=astra_bid(key(70),'review_recap',NULL,'[]');
  ASSERT t#>>'{0,answers,0,answer}'='Yes' AND jsonb_array_length(t#>'{0,counts}')=1;
  v:=astra_bid(key(70),'review_visit',e,jsonb_build_object('reviewKey',v->>'reviewKey')::text);
  ASSERT t#>'{0,current}'=v->'current' AND t#>'{0,previous}'=v->'previous';
  ASSERT astra_bid(key(70),'review_recap',NULL,'[]')#>>'{0,current}' IS NULL;
  ASSERT v->>'changed'='true' AND v#>>'{previous,question}'='Use one crew day?';
  ASSERT jsonb_array_length(v#>'{current,counts}')=1 AND v#>>'{current,counts,0,item}'='Lav';
  ASSERT (v#>>'{current,draft,estimate,total}')::numeric=105;
  ASSERT v#>>'{current,decisions,0,answer}'='Yes' AND jsonb_array_length(v->'history')=2;
  ASSERT (SELECT count(*)=2 AND bool_and(bid_id<>key(70)) FROM bid_pricing_assignments);
  ASSERT NOT EXISTS (SELECT FROM bids_count_rows WHERE bid_id=key(70));
END $$;
ROLLBACK;

DO $$
DECLARE saved jsonb;
BEGIN
  saved := robot_review_private.plan_check(
    '{"discrepancy":"Quantity?","missing":"Detail?","cost":"Check fitting",
      "priority":{"discrepancy":"resolve","cost":"talk","missing":"cost","fake":"resolve"}}',NULL,false)->'planCheck';
  ASSERT saved->'priority'='{"discrepancy":"resolve","missing":"cost","cost":"talk"}'::jsonb;
  ASSERT robot_review_private.plan_check('{"comparison":"Confirmed","cost":"Upgrade","priority":{"cost":"cost"}}',saved,true)
    #>'{planCheck,priority}'='{"discrepancy":"resolve","cost":"cost"}'::jsonb;
  ASSERT robot_review_private.plan_check('{"cost":"Revised","priority":{"cost":"bad","missing":"resolve"}}',saved,false)
    #>'{planCheck,priority}'='{"discrepancy":"resolve","missing":"cost"}'::jsonb;
  ASSERT robot_review_private.plan_check('{"priority":{"missing":"resolve"}}',NULL,false)='{}'::jsonb;
END $$;
