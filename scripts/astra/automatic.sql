-- Disposable fixture only. Runs before scenario.sql with rollback.
BEGIN;
SELECT set_config('test.uid',key(1)::text,true);
INSERT INTO twin_credentials(id,twin_user_id,astra_only,token_hash) VALUES(key(5),key(3),true,'astra:'||repeat('a',64));
UPDATE users SET role='dev' WHERE id=key(2);
UPDATE bids SET robot_way='blind',bid_due_date=current_date WHERE id=key(9);
UPDATE bids SET project_name='Other plumbing',bid_due_date=current_date+2 WHERE id=key(11);
UPDATE bids SET project_name='Not ready',estimator_id=NULL WHERE id=key(12);
UPDATE bids SET project_name='Held',robot_opt_out=true WHERE id=key(13);
UPDATE bids SET project_name='Bad link',plans_robot_readable=false WHERE id=key(14);
UPDATE bids SET project_name='Old',created_at=now()-interval '31 days' WHERE id=key(15);
UPDATE bids SET project_name='Too late',bid_due_date=current_date-31 WHERE id=key(16);
UPDATE bids SET project_name='Already sent',bid_date_sent=current_date WHERE id=key(17);
UPDATE bids SET project_name='Other worker' WHERE id=key(18);
INSERT INTO twin_shadow_runs(shadow_bid_id,reference_bid_id,twin_user_id) VALUES(key(20),key(18),key(3));
GRANT SELECT,UPDATE ON twin_credentials TO authenticated;
GRANT SELECT ON users TO authenticated;
GRANT USAGE ON SCHEMA auth TO authenticated;
SET LOCAL ROLE authenticated;
DO $$
BEGIN
 ASSERT NOT has_function_privilege('anon','set_astra_pickup(boolean,uuid)','EXECUTE');
 ASSERT NOT has_function_privilege('authenticated','astra_take_ready(uuid)','EXECUTE');
 ASSERT NOT has_function_privilege('authenticated','astra_ready_ids()','EXECUTE');
 ASSERT astra_fleet()->'pickup' IS NULL;
 BEGIN
  PERFORM set_astra_pickup(true,key(9));
  RAISE EXCEPTION 'allowed estimator';
 EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'Only an active developer%'; END;
END $$;
RESET ROLE;
DO $$ BEGIN ASSERT astra_round(key(5),'{"op":"claim"}')->>'state'='idle'; END $$;
SELECT set_config('test.uid',key(2)::text,true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE v uuid:=(astra_fleet()#>>'{pickup,version}')::uuid;
BEGIN
 ASSERT astra_fleet()#>>'{pickup,enabled}'='false' AND astra_fleet()#>>'{pickup,ready}'='3';
 ASSERT set_astra_pickup(true,v);
 ASSERT NOT set_astra_pickup(false,v);
 ASSERT astra_fleet()#>>'{pickup,enabled}'='true';
END $$;
RESET ROLE;
DO $$
DECLARE t jsonb; a jsonb; e uuid; claim jsonb:='{"op":"claim"}';
BEGIN
 INSERT INTO app_settings VALUES('robots_beside_v1',jsonb_build_object('off',jsonb_build_array(key(1)))::text);
 ASSERT (SELECT count(*)=3 FROM astra_ready_ids());
 DELETE FROM app_settings;
 UPDATE twin_credentials SET stopped_at=now() WHERE id=key(5);
 ASSERT astra_round(key(5),claim)->>'state'='stopped';
 UPDATE twin_credentials SET stopped_at=NULL WHERE id=key(5);
 PERFORM set_config('test.uid',key(1)::text,true);
 a:=astra_bid(key(10),'request');
 t:=astra_round(key(5),claim);
 ASSERT t->>'event'=a->>'event';
 PERFORM astra_bid(key(10),'cancel',(a->>'event')::uuid);
 t:=astra_round(key(5),claim);
 ASSERT t->>'state'='claimed' AND EXISTS (SELECT FROM astra_runs WHERE id=(t->>'run')::uuid AND bid_id=key(9) AND automatic);
 ASSERT astra_round(key(5),claim)->>'state'='busy';
 ASSERT (SELECT robot_way='blind' FROM bids WHERE id=key(9));
 PERFORM set_config('test.uid',key(2)::text,true);
 ASSERT set_astra_pickup(false,(astra_fleet()#>>'{pickup,version}')::uuid);
 ASSERT astra_round(key(5),t||jsonb_build_object('op','finish','thread',key(31),'digest',repeat('a',64),
  'result','{"kind":"question","question":"Include alternate?"}'::jsonb))->>'state'='saved';
 ASSERT astra_round(key(5),claim)->>'state'='idle';
 ASSERT astra_bid(key(9)) IS NULL;
 PERFORM set_config('test.uid',key(1)::text,true);
 e:=(t->>'event')::uuid;
 ASSERT astra_bid(key(9))->>'visibility'='later' AND astra_bid(key(9))->'result' IS NULL;
 ASSERT astra_bid(key(9),'answer',e,'Blind answer')->>'state'='waiting';
 ASSERT astra_bid(key(9),'visibility',key(88),'beside')->>'visibility'='later';
 ASSERT astra_bid(key(9),'visibility',e,'beside')#>>'{result,question}'='Include alternate?';
 ASSERT astra_bid(key(9),'answer',e,'Base only')->>'state'='queued';
 t:=astra_round(key(5),claim);
 ASSERT t->>'thread'=key(31)::text;
 PERFORM astra_bid(key(9),'cancel',(t->>'event')::uuid);
 PERFORM set_config('test.uid',key(2)::text,true);
 ASSERT set_astra_pickup(true,(astra_fleet()#>>'{pickup,version}')::uuid);
 t:=astra_round(key(5),claim);
 ASSERT EXISTS (SELECT FROM astra_runs WHERE id=(t->>'run')::uuid AND bid_id=key(11));
 ASSERT astra_round(key(5),t||'{"op":"fail","reason":"plans"}')->>'state'='saved';
 ASSERT NOT EXISTS (SELECT FROM twin_shadow_runs WHERE reference_bid_id=key(11) AND status='open');
 -- No estimator yet. The run begins and stays hidden until assigned.
 t:=astra_round(key(5),claim);
 ASSERT EXISTS (SELECT FROM astra_runs WHERE id=(t->>'run')::uuid AND bid_id=key(12) AND owner_id IS NULL);
 ASSERT astra_round(key(5),t||jsonb_build_object('op','finish','thread',key(32),'digest',repeat('b',64),
  'result','{"kind":"draft","lines":[{"page":1,"name":"Lav","count":1,"source":"P1"}]}'::jsonb))->>'state'='saved';
 ASSERT astra_bid(key(12)) IS NULL;
 UPDATE bids SET estimator_id=key(1),robot_way='blind' WHERE id=key(12);
 PERFORM set_config('test.uid',key(1)::text,true);
 e:=(t->>'event')::uuid;
 ASSERT astra_bid(key(12),'visibility',e,'end')->>'visibility'='end';
 ASSERT astra_bid(key(12),'visibility',e,'later')->>'visibility'='later';
 INSERT INTO app_settings VALUES('robots_beside_v1',jsonb_build_object('off',jsonb_build_array(key(1)))::text);
 ASSERT astra_bid(key(12),'visibility',e,'beside')->>'training'='true';
 ASSERT astra_bid(key(12),'approve',e)->'result' IS NULL;
 UPDATE bids SET robot_way='beside' WHERE id=key(12);
 ASSERT astra_bid(key(12))->'result' IS NULL;
 UPDATE bids SET bid_date_sent=current_date WHERE id=key(12);
 ASSERT astra_bid(key(12))->>'closed'='true' AND astra_bid(key(12))#>>'{result,lines,0,count}'='1';
 DELETE FROM app_settings;
 ASSERT astra_round(key(5),claim)->>'state'='idle';
 ASSERT (SELECT count(*)=3 FROM astra_runs WHERE automatic);
 -- Wait ten minutes, then let only the untouched preflight run try again.
 UPDATE astra_runs SET updated_at=now()-interval '11 minutes', history='[{}]' WHERE bid_id=key(11);
 ASSERT astra_round(key(5),claim)->>'state'='idle';
 UPDATE astra_runs SET history='[]', step='model' WHERE bid_id=key(11);
 ASSERT astra_round(key(5),claim)->>'state'='idle';
 UPDATE astra_runs SET step='plans' WHERE bid_id=key(11);
 UPDATE twin_credentials SET astra_auto=false WHERE id=key(5);
 ASSERT astra_round(key(5),claim)->>'state'='idle';
 UPDATE twin_credentials SET astra_auto=true WHERE id=key(5);
 t:=astra_round(key(5),claim);
 ASSERT t->>'state'='claimed' AND (SELECT count(*)=2 FROM astra_runs WHERE bid_id=key(11));
 ASSERT astra_round(key(5),t||'{"op":"fail","reason":"plans"}')->>'state'='saved';
 UPDATE astra_runs SET updated_at=now()-interval '11 minutes' WHERE bid_id=key(11);
 ASSERT astra_round(key(5),claim)->>'state'='idle';
 -- One changed set restarts a held automatic count, retaining history and ignoring slider changes.
 UPDATE bids SET plans_link='replacement.pdf' WHERE id=key(11);
 t:=astra_round(key(5),claim);
 ASSERT t->>'state'='claimed' AND (SELECT count(*)=3 FROM astra_runs WHERE bid_id=key(11));
 ASSERT astra_round(key(5),t||jsonb_build_object('op','finish','thread',key(33),'digest',repeat('c',64),
  'result','{"kind":"draft","lines":[{"page":1,"name":"Lav","count":3,"source":"P1"}]}'::jsonb))->>'state'='saved';
 ASSERT astra_bid(key(11))#>>'{result,lines,0,count}'='3';
 ASSERT astra_bid(key(11))#>>'{result,planDigest}' IS NOT NULL;
 PERFORM astra_bid(key(11),'visibility',(t->>'event')::uuid,'end');
 ASSERT astra_bid(key(11))->'result' IS NULL;
 ASSERT astra_round(key(5),claim)->>'state'='idle';
 UPDATE price_book_entries SET total_price=46;
 ASSERT astra_round(key(5),claim)->>'state'='claimed';
 ASSERT (SELECT count(*)=4 FROM astra_runs WHERE bid_id=key(11));
 ASSERT (SELECT count(*)=1 FROM twin_shadow_runs WHERE reference_bid_id=key(11) AND status='open');
END $$;
ROLLBACK;
