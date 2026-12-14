-- Disposable fully migrated Supabase only. Every row rolls back.
\set ON_ERROR_STOP 1
BEGIN;
CREATE SCHEMA astra_test;
CREATE FUNCTION astra_test.k(i int) RETURNS uuid LANGUAGE sql AS $$
 SELECT ('a57a0000-0000-0000-0000-'||lpad(i::text,12,'0'))::uuid
$$;
GRANT USAGE ON SCHEMA astra_test TO authenticated,service_role;
GRANT EXECUTE ON FUNCTION astra_test.k(int) TO authenticated,service_role;
SET LOCAL search_path = public,astra_test;
INSERT INTO auth.users (id,email) SELECT k(i),'astra'||i||'@example.invalid' FROM generate_series(1,4) i;
INSERT INTO public.users (id,email,name,role,read_only,is_digital_twin)
 SELECT k(i),'astra'||i||'@example.invalid','Test '||i,CASE WHEN i=4 THEN 'dev' ELSE 'estimator' END::public.user_role,false,i=3
 FROM generate_series(1,4) i ON CONFLICT(id) DO UPDATE SET role=excluded.role,
 read_only=false, is_digital_twin=excluded.is_digital_twin;
INSERT INTO public.service_types(id,name) SELECT k(6),'Plumbing'
 WHERE NOT EXISTS (SELECT FROM public.service_types WHERE name='Plumbing');
INSERT INTO public.bids(id,created_by,estimator_id,service_type_id,project_name,materials_model,plans_link,robot_way)
 SELECT k(i),k(1),k(1),(SELECT id FROM public.service_types WHERE name='Plumbing' LIMIT 1),
 (CASE WHEN i IN (10,11) THEN 'Fictional Northline ' ELSE 'ZZ Test Northline ' END)||i,'rough','https://example.invalid/synthetic.pdf',CASE WHEN i=13 THEN 'blind' ELSE 'beside' END
 FROM generate_series(10,13) i;
SELECT set_config('request.jwt.claim.sub',k(4)::text,true);
SET LOCAL ROLE authenticated;
INSERT INTO public.twin_credentials(id,twin_user_id,astra_only,token_hash,created_by)
 VALUES(k(5),k(3),true,'astra:'||repeat('a',64),k(4));
SAVEPOINT automatic;
DO $$
DECLARE v uuid:=(astra_fleet()#>>'{pickup,version}')::uuid;
BEGIN
 ASSERT astra_fleet()#>>'{pickup,enabled}'='false';
 ASSERT set_astra_pickup(true,v);
 ASSERT NOT set_astra_pickup(false,v);
END $$;
RESET ROLE;
UPDATE public.bids SET robot_way='blind', robot_requested_at=now()-interval '1 hour' WHERE id=k(10);
SELECT set_config('request.jwt.claim.sub','',true);
SET LOCAL ROLE service_role;
DO $$
DECLARE t jsonb:=astra_round(k(5),'{"op":"claim"}');
BEGIN
 ASSERT t->>'state'='claimed';
 ASSERT astra_round(k(5),t||jsonb_build_object('op','finish','thread',k(39),'digest',repeat('c',64),
   'result','{"kind":"question","question":"Include alternate?"}'::jsonb))->>'state'='saved';
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub',k(1)::text,true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE a jsonb:=astra_bid(k(10));
BEGIN
 ASSERT astra_fleet()->'pickup' IS NULL;
 ASSERT a->>'visibility'='later' AND a->'result' IS NULL;
 ASSERT astra_bid(k(10),'visibility',(a->>'event')::uuid,'beside')#>>'{result,question}'='Include alternate?';
END $$;
RESET ROLE;
UPDATE public.bids SET robot_requested_at=now() WHERE id=k(11);
DO $$
DECLARE t jsonb:=astra_round(k(5),'{"op":"claim"}');
BEGIN
 ASSERT t->>'state'='claimed';
 ASSERT astra_round(k(5),t||'{"op":"fail","reason":"plans"}')->>'state'='saved';
 ASSERT astra_round(k(5),'{"op":"claim"}')->>'state'='idle';
 UPDATE astra_runs SET updated_at=now()-interval '11 minutes' WHERE bid_id=k(11);
 t:=astra_round(k(5),'{"op":"claim"}');
 ASSERT t->>'state'='claimed' AND (SELECT count(*)=2 FROM astra_runs WHERE bid_id=k(11));
 ASSERT astra_round(k(5),t||'{"op":"fail","reason":"plans"}')->>'state'='saved';
 UPDATE astra_runs SET updated_at=now()-interval '11 minutes' WHERE bid_id=k(11);
 ASSERT astra_round(k(5),'{"op":"claim"}')->>'state'='idle';
END $$;
ROLLBACK TO automatic;
SELECT set_config('request.jwt.claim.sub',k(1)::text,true);
DO $$
BEGIN
 ASSERT astra_bid(k(13)) IS NULL;
 ASSERT astra_bid(k(10))->>'state'='ready';
 ASSERT astra_bid(k(10),'request')->>'state'='queued';
 ASSERT astra_bid(k(11),'request')->>'state'='queued';
 ASSERT astra_fleet()->>'queued'='2';
 PERFORM astra_bid(k(11),'front',(astra_bid(k(11))->>'event')::uuid);
 ASSERT astra_fleet()#>>'{rows,0,id}'=k(11)::text;
 PERFORM astra_bid(k(11),'undo_front',(astra_bid(k(11))->>'event')::uuid);
 ASSERT astra_fleet()#>>'{rows,0,id}'=k(10)::text;
 ASSERT astra_fleet()->>'checkedAt' IS NULL;
 PERFORM set_config('request.jwt.claim.sub',k(2)::text,true);
 ASSERT astra_fleet() IS NULL AND astra_bid(k(10)) IS NULL;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','',true);
SET LOCAL ROLE service_role;
DO $$
DECLARE x jsonb;
BEGIN
 x:=astra_round(k(5),'{"op":"claim"}');
 ASSERT x->>'state'='claimed';
 ASSERT astra_round(k(5),x||'{"op":"inputs"}')->>'state'='inputs';
 ASSERT astra_round(k(5),x||jsonb_build_object('op','finish','thread',k(30),'digest',repeat('a',64),
 'result','{"kind":"question","question":"Include alternate?"}'::jsonb))->>'state'='saved';
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub',k(1)::text,true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
 ASSERT astra_fleet()->>'checkedAt' IS NOT NULL;
 ASSERT astra_fleet()->>'blocked'='1';
 ASSERT astra_bid(k(10),'answer',(astra_bid(k(10))->>'event')::uuid,'Base only')->>'state'='queued';
 ASSERT astra_fleet()#>>'{rows,0,id}'=k(10)::text;
 ASSERT astra_fleet()::text !~ '(Base only|Include alternate|thread|digest|lease|token_hash)';
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','',true);
SET LOCAL ROLE service_role;
DO $$
DECLARE x jsonb;
BEGIN
 x:=astra_round(k(5),'{"op":"claim"}');
 ASSERT x->>'thread'=k(30)::text AND x#>>'{history,0,answer}'='Base only';
 ASSERT astra_round(k(5),x||jsonb_build_object('op','finish','thread',k(30),'digest',repeat('a',64),
 'result','{"kind":"draft","lines":[{"name":"Lav","count":2,"source":"P1","page":1}]}'::jsonb))->>'state'='saved';
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub',k(4)::text,true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
 ASSERT astra_fleet()->>'review'='1' AND astra_bid(k(10)) IS NULL;
 ASSERT astra_fleet()::text !~ '(Lav|rate|amount|result)';
 PERFORM set_config('request.jwt.claim.sub',k(1)::text,true);
 ASSERT astra_bid(k(10),'approve',(astra_bid(k(10))->>'event')::uuid)->>'state'='approved';
 ASSERT astra_fleet()->>'review'='0';
END $$;
RESET ROLE;
DO $$
BEGIN
 ASSERT NOT EXISTS (SELECT FROM public.bids WHERE id=k(10) AND (bid_date_sent IS NOT NULL OR bid_value IS NOT NULL));
 ASSERT NOT EXISTS (SELECT FROM public.bids_count_rows WHERE bid_id=k(10));
END $$;
SELECT set_config('request.jwt.claim.sub','',true);
SET LOCAL ROLE service_role;
DO $$
BEGIN
 ASSERT astra_round(k(5),'{"op":"claim"}')->>'state'='claimed';
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub',k(4)::text,true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
 ASSERT EXISTS (SELECT FROM public.robot_agents() WHERE credential_id=k(5));
 PERFORM public.robot_rounds_stop(k(5),true);
 ASSERT astra_fleet()->>'checker'='stopped' AND astra_fleet()->>'busy'='false';
 ASSERT astra_fleet()->>'recovery'='1';
 PERFORM public.robot_rounds_stop(k(5),false);
 ASSERT astra_fleet()->>'checker'='enabled' AND astra_fleet()->>'busy'='false';
 PERFORM set_config('request.jwt.claim.sub',k(1)::text,true);
 ASSERT astra_bid(k(11))->>'state'='held';
 ASSERT astra_bid(k(11),'request',(astra_bid(k(11))->>'event')::uuid)->>'state'='queued';
 ASSERT astra_bid(k(11),'cancel',(astra_bid(k(11))->>'event')::uuid)->>'state'='cancelled';
 RAISE NOTICE 'Astra full schema PASSED';
END $$;
ROLLBACK;
