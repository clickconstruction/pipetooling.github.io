-- Run after the fixture migrations in a disposable database.
BEGIN;
SELECT set_config('test.uid',key(1)::text,true);
INSERT INTO twin_credentials(id,twin_user_id,astra_only,astra_auto,token_hash)
 VALUES(key(5),key(3),true,true,'astra:'||repeat('a',64));
INSERT INTO bids(id,estimator_id,service_type_id,project_name,plans_link,bid_due_date)
 VALUES(key(60),key(1),key(4),'Hall','one.pdf',current_date);
DO $$
DECLARE
 plan jsonb:=jsonb_build_object('question','Include the second floor on P1?','kind','open','digest',repeat('a',64));
 saved text:=(plan||'{"kind":"answer"}')::text;
 focus jsonb:='[{"page":1,"sheet":"P1","phrase":"second floor","role":"drawing","x":30,"y":500,"w":20,"h":50}]';
 person_role text; t jsonb; v jsonb; e uuid;
 expected jsonb:=jsonb_build_array(jsonb_build_object('id',key(60),'owner',key(1),'question','Include the second floor on P1?'));
BEGIN
 t:=astra_round(key(5),'{"op":"claim","step":"takeoff"}');
 ASSERT astra_round(key(5),t||jsonb_build_object('op','finish','step','takeoff','thread',key(31),
   'digest',repeat('a',64),'result',jsonb_build_object('kind','question','question',plan->'question',
   'focus',jsonb_build_array((focus->0)||'{"private":"omit"}',(focus->0)||'{"h":999}',(focus->0)||'{"phrase":"hidden"}'))))->>'state'='saved';
 ASSERT astra_bid(key(60),'question_plan',NULL,(plan||'{"question":"Wrong?"}')::text) IS NULL;
 ASSERT astra_bid(key(60),'question_plan',NULL,(plan||jsonb_build_object('digest',repeat('b',64)))::text) IS NULL;
 ASSERT astra_bid(key(60),'question_plan',NULL,'bad') IS NULL;
 ASSERT astra_bid(key(60),'question_plan',NULL,saved) IS NULL;
 ASSERT NOT EXISTS (SELECT FROM robot_review_private.visits WHERE bid_id=key(60));
 v:=astra_bid(key(60));
 e:=(v->>'event')::uuid;
 ASSERT astra_bid(key(60),'question_plan',NULL,plan::text)='true'::jsonb;
 ASSERT astra_fleet()->'teamQuestions' IS NOT DISTINCT FROM expected;
 PERFORM set_config('test.uid',key(2)::text,true);
 ASSERT astra_bid(key(60),'question_plan',NULL,plan::text)='true'::jsonb;
 ASSERT astra_fleet()->'teamQuestions' IS NOT DISTINCT FROM expected;
 ASSERT astra_bid(key(60),'question_plan',NULL,(plan||'{"focus":1}')::text)->'focus'=focus;
 ASSERT astra_fleet()->'rows' IS NOT DISTINCT FROM '[]'::jsonb;
 ASSERT astra_bid(key(60)) IS NULL;
 ASSERT astra_bid(key(60),'answer',e,'Not mine') IS NULL;
 ASSERT NOT has_table_privilege('authenticated','astra_runs','select');
 UPDATE users SET role='dev' WHERE id=key(2);
 ASSERT astra_bid(key(60),'question_plan',NULL,plan::text)='true'::jsonb;
 ASSERT astra_fleet()->'teamQuestions' IS NOT DISTINCT FROM expected;
 UPDATE users SET role='assistant' WHERE id=key(2);
 ASSERT astra_bid(key(60),'question_plan',NULL,(plan||'{"focus":1}')::text) IS NULL;
 ASSERT astra_fleet() IS NULL;
 INSERT INTO bids(id,estimator_id,service_type_id,project_name) VALUES(key(67),key(2),key(4),'Store');
 ASSERT astra_bid(key(60),'question_plan',NULL,plan::text)='true'::jsonb;
 ASSERT astra_fleet()->'teamQuestions' IS NOT DISTINCT FROM expected;
 FOREACH person_role IN ARRAY ARRAY['master_technician','controller'] LOOP
   UPDATE users SET role=person_role WHERE id=key(2);
   ASSERT astra_bid(key(60),'question_plan',NULL,plan::text)='true'::jsonb;
   ASSERT astra_fleet()->'teamQuestions' IS NOT DISTINCT FROM expected;
 END LOOP;
 FOREACH person_role IN ARRAY ARRAY['subcontractor','helpers','primary','superintendent'] LOOP
   UPDATE users SET role=person_role WHERE id=key(2);
   ASSERT astra_bid(key(60),'question_plan',NULL,(plan||'{"focus":1}')::text) IS NULL;
   ASSERT astra_fleet() IS NULL;
 END LOOP;
 UPDATE users SET role='estimator',read_only=true WHERE id=key(2);
 ASSERT astra_bid(key(60),'question_plan',NULL,(plan||'{"focus":1}')::text) IS NULL;
 ASSERT astra_fleet() IS NULL;
 UPDATE users SET read_only=false,archived_at=now() WHERE id=key(2);
 ASSERT astra_bid(key(60),'question_plan',NULL,(plan||'{"focus":1}')::text) IS NULL;
 ASSERT astra_fleet() IS NULL;
 UPDATE users SET archived_at=NULL,is_digital_twin=true WHERE id=key(2);
 ASSERT astra_bid(key(60),'question_plan',NULL,(plan||'{"focus":1}')::text) IS NULL;
 ASSERT astra_fleet() IS NULL;
 UPDATE users SET is_digital_twin=false WHERE id=key(2);
 INSERT INTO app_settings VALUES('robots_beside_v1',jsonb_build_object('off',jsonb_build_array(key(2)))::text);
 ASSERT astra_bid(key(60),'question_plan',NULL,(plan||'{"focus":1}')::text) IS NULL;
 ASSERT astra_fleet() IS NULL;
 UPDATE app_settings SET value_text=jsonb_build_object('off',jsonb_build_array(key(1)))::text;
 ASSERT astra_bid(key(60),'question_plan',NULL,(plan||'{"focus":1}')::text) IS NULL;
 ASSERT astra_fleet() IS NULL;
 DELETE FROM app_settings;
 UPDATE bids SET robot_way='blind' WHERE id=key(60);
 ASSERT astra_bid(key(60),'question_plan',NULL,(plan||'{"focus":1}')::text) IS NULL;
 ASSERT astra_fleet() IS NULL;
 UPDATE bids SET robot_way='beside',plans_link='changed.pdf' WHERE id=key(60);
 ASSERT astra_bid(key(60),'question_plan',NULL,(plan||'{"focus":1}')::text) IS NULL;
 ASSERT astra_fleet() IS NULL;
 UPDATE bids SET plans_link='one.pdf',estimator_id=key(2) WHERE id=key(60);
 ASSERT astra_bid(key(60),'question_plan',NULL,(plan||'{"focus":1}')::text) IS NULL;
 ASSERT astra_fleet()->'teamQuestions' IS NOT DISTINCT FROM '[]'::jsonb;
 UPDATE bids SET estimator_id=key(1) WHERE id=key(60);
 ASSERT astra_bid(key(60),'question_plan',NULL,plan::text)='true'::jsonb;
 ASSERT astra_fleet()->'teamQuestions' IS NOT DISTINCT FROM expected;
 PERFORM set_config('test.uid',key(1)::text,true);
 ASSERT astra_bid(key(60),'answer',e,'Yes')->>'state'='queued';
 ASSERT astra_bid(key(60),'question_plan',NULL,saved)='true'::jsonb;
 ASSERT astra_bid(key(60),'question_plan',NULL,(saved::jsonb||'{"focus":1}')::text)->'focus'=focus;
 ASSERT NOT EXISTS (SELECT FROM robot_review_private.visits WHERE bid_id=key(60));
 ASSERT astra_bid(key(60),'question_plan',NULL,(plan||'{"focus":1}')::text) IS NULL;
 ASSERT astra_fleet()->'teamQuestions' IS NOT DISTINCT FROM '[]'::jsonb;
 PERFORM set_config('test.uid',key(2)::text,true);
 ASSERT astra_bid(key(60),'question_plan',NULL,(plan||'{"focus":1}')::text) IS NULL;
 ASSERT astra_fleet() IS NULL;
 ASSERT astra_bid(key(60),'question_plan',NULL,saved) IS NULL;
END $$;
ROLLBACK;
