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
DECLARE t jsonb:=astra_round(k(5),'{"op":"claim","result":{"seal":1}}');
BEGIN
 ASSERT t->>'state'='claimed';
 ASSERT astra_round(k(5),t||jsonb_build_object('op','finish','thread',k(39),'digest',repeat('c',64),
   'result','{"seal":1,"kind":"question","question":"Include alternate?"}'::jsonb))->>'state'='saved';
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
DECLARE t jsonb:=astra_round(k(5),'{"op":"claim","result":{"seal":1}}');
BEGIN
 ASSERT t->>'state'='claimed';
 ASSERT astra_round(k(5),t||'{"op":"fail","reason":"plans"}')->>'state'='saved';
 ASSERT astra_round(k(5),'{"op":"claim","result":{"seal":1}}')->>'state'='idle';
 UPDATE astra_runs SET updated_at=now()-interval '11 minutes' WHERE bid_id=k(11);
 t:=astra_round(k(5),'{"op":"claim","result":{"seal":1}}');
 ASSERT t->>'state'='claimed' AND (SELECT count(*)=2 FROM astra_runs WHERE bid_id=k(11));
 ASSERT astra_round(k(5),t||'{"op":"fail","reason":"plans"}')->>'state'='saved';
 UPDATE astra_runs SET updated_at=now()-interval '11 minutes' WHERE bid_id=k(11);
 ASSERT astra_round(k(5),'{"op":"claim","result":{"seal":1}}')->>'state'='idle';
END $$;
ROLLBACK TO automatic;
RESET ROLE;
-- Runs in the full disposable schema while the test credential and two clean bids exist.
SAVEPOINT comparison;
INSERT INTO price_book_versions(id,name,service_type_id,is_robot)
 SELECT k(40),'Test robot',service_type_id,true FROM bids WHERE id=k(10)
 AND NOT EXISTS(SELECT FROM price_book_versions v WHERE v.service_type_id=bids.service_type_id AND v.is_robot AND v.bid_id IS NULL);
INSERT INTO fixture_types(id,name,service_type_id)
 SELECT k(i),label,service_type_id FROM bids CROSS JOIN (VALUES (41,'Practice fixture'),(42,'Travel & Rentals (per mile from office)')) a(i,label)
 WHERE bids.id=k(10) AND NOT EXISTS(SELECT FROM fixture_types f WHERE f.service_type_id=bids.service_type_id AND f.name=label);
INSERT INTO price_book_entries(version_id,fixture_type_id,total_price)
 SELECT v.id,f.id,CASE WHEN f.name='Practice fixture' THEN 120 ELSE 1.40 END FROM price_book_versions v
 JOIN fixture_types f USING(service_type_id) JOIN bids b USING(service_type_id)
 WHERE b.id=k(10) AND v.bid_id IS NULL AND v.is_robot AND f.name IN ('Practice fixture','Travel & Rentals (per mile from office)')
 AND NOT EXISTS(SELECT FROM price_book_entries e WHERE e.version_id=v.id AND e.fixture_type_id=f.id);
DO $$
DECLARE
  claim jsonb:='{"op":"claim","result":{"seal":1},"step":"takeoff"}';
  t jsonb; a jsonb; p jsonb; row_id uuid; lav text; amt numeric; tr numeric; entry_id uuid;
BEGIN
  SELECT f.name,e.total_price,e.id INTO lav,amt,entry_id FROM public.price_book_versions v
    JOIN public.price_book_entries e ON e.version_id=v.id JOIN public.fixture_types f ON f.id=e.fixture_type_id
    JOIN public.bids b ON b.service_type_id=v.service_type_id
   WHERE b.id=k(10) AND v.is_robot AND v.bid_id IS NULL AND f.name='Practice fixture'
     AND f.name NOT LIKE 'Travel%' AND e.total_price>0 LIMIT 1;
  SELECT e.total_price INTO tr FROM public.price_book_versions v
    JOIN public.price_book_entries e ON e.version_id=v.id JOIN public.fixture_types f ON f.id=e.fixture_type_id
    JOIN public.bids b ON b.service_type_id=v.service_type_id
    WHERE b.id=k(10) AND v.is_robot AND v.bid_id IS NULL AND f.name='Travel & Rentals (per mile from office)';
  ASSERT lav IS NOT NULL AND tr>0,'robot seed data missing';
  UPDATE public.bids SET distance_from_office='12.5',robot_way='blind',robot_requested_at=now() WHERE id=k(10);
  UPDATE public.bids SET robot_opt_out=true WHERE id=k(11);
  ASSERT set_astra_pickup(true,(astra_fleet()#>>'{pickup,version}')::uuid);
  ASSERT astra_round(k(5),'{"op":"claim"}')->>'state'='stopped';
  t:=astra_round(k(5),claim);
  ASSERT t->>'state'='claimed' AND t->>'full'='true';
  row_id:=(t->>'run')::uuid;
  p:=t||jsonb_build_object('op','finish','step','takeoff','thread',k(37),'digest',repeat('a',64),
    'result','{"seal":1,"kind":"draft","lines":[{"name":"Lav","count":2,"source":"P1","page":1}]}'::jsonb);
  ASSERT astra_round(k(5),p)->>'state'='saved';
  ASSERT astra_round(k(5),p)->>'state'='saved';
  t:=astra_round(k(5),claim);
  ASSERT t->>'run'=row_id::text AND t#>>'{counts,lines,0,count}'='2';
  ASSERT astra_round(k(5),t||'{"op":"inputs"}')#>>'{names,miles}' IS NOT NULL;
  ASSERT astra_round(k(5),t||'{"op":"pulse","step":"takeoff"}')->>'state'='active';
  p:=t||jsonb_build_object('op','finish','thread',k(38),'result','{"seal":1,"kind":"question","question":"Include tie-in?"}'::jsonb);
  ASSERT astra_round(k(5),p)->>'state'='saved';
  PERFORM set_config('request.jwt.claim.sub',k(1)::text,true);
  ASSERT astra_bid(k(10))->'result' IS NULL;
  a:=astra_bid(k(10),'visibility',(t->>'event')::uuid,'beside');
  ASSERT a#>>'{result,question}'='Include tie-in?' AND a#>'{result,counts}' IS NULL;
  ASSERT astra_bid(k(10),'answer',(a->>'event')::uuid,'Include it')->>'state'='queued';
  t:=astra_round(k(5),claim);
  ASSERT t#>>'{counts,lines,0,count}'='2' AND NOT (t ?| ARRAY['history','thread']);
  ASSERT t::text !~ 'Include it|rate|amount|book';
  ASSERT astra_bid(k(10))#>>'{decisions,0,answer}'='Include it' OR
    (SELECT history#>>'{0,answer}' FROM public.astra_runs WHERE id=row_id)='Include it';
  ASSERT astra_round(k(5),t||'{"op":"pulse","step":"pricing"}')->>'state'='active';
  p:=t||jsonb_build_object('op','finish','thread',k(36),'result',jsonb_build_object('seal',1,'kind','estimate','pages',1,
    'scales','1:0,0,50,0,10','sheets',jsonb_build_array('P1 checked'),'basis','On site','crew',2,'scheduledDays',0,'miles',12.5,
    'items',jsonb_build_array(
     jsonb_build_object('ref',1,'section','fixture','page',1,'item','Lav','entry',lav,'qty',2,
       'source','P1','method','counted','match','proxy','hours',14,'rate',1,'plot','1:1,2 3,4'),
     jsonb_build_object('ref',0,'section','fitting','page',1,'item','Tie-in','entry',lav,'qty',1,
       'source','P1','method','counted','match','proxy','hours',3)),'total',1));
  ASSERT astra_round(k(5),p#-'{result,seal}')->>'state'='invalid';
  ASSERT astra_round(k(5),p||jsonb_build_object('thread',k(38)))->>'state'='invalid';
  ASSERT astra_round(k(5),jsonb_set(p,'{result,items,0,qty}','3'))->>'state'='invalid';
  ASSERT astra_round(k(5),jsonb_set(p,'{result,items,0,entry}','"missing"'))->>'state'='invalid';
  ASSERT astra_round(k(5),p#-'{result,items,0}')->>'state'='invalid';
  ASSERT astra_round(k(5),jsonb_set(p,'{result,items,1}',p#>'{result,items,0}'))->>'state'='invalid';
  ASSERT NOT EXISTS(SELECT FROM twin_shadow_runs WHERE reference_bid_id=k(10) AND status='locked');
  ASSERT astra_round(k(5),p)->>'state'='saved';
  ASSERT astra_round(k(5),p)->>'state'='saved';
  a:=astra_bid(k(10));
  ASSERT a#>>'{result,estimate,inputSeal}'='1';
  ASSERT a->>'state'='review' AND (a#>>'{result,estimate,total}')::numeric=amt*3+round(tr*25,2);
  ASSERT a#>>'{result,estimate,days}'='2';
  ASSERT a#>>'{result,estimate,scales}'='1:0,0,50,0,10';
  ASSERT a#>>'{result,estimate,items,0,plot}'='1:1,2 3,4';
  ASSERT EXISTS(SELECT FROM twin_shadow_runs WHERE reference_bid_id=k(10) AND status='locked' AND locked_total=amt*3+round(tr*25,2));
  ASSERT NOT EXISTS(SELECT FROM bids_count_rows WHERE bid_id=k(10));
  ASSERT (SELECT count(*)=3 AND bool_and(NOT y.is_fixed_price) AND round(sum(x.count*y.unit_price_override),2)=amt*3+round(tr*25,2)
    FROM public.bids_count_rows x JOIN public.bid_pricing_assignments y ON x.id=y.count_row_id
    JOIN public.astra_runs run ON run.shadow_id=x.bid_id WHERE run.id=row_id);
  ASSERT astra_fleet()::text !~ '(Tie-in|locked_total|estimate|basis)';
  ASSERT astra_bid(k(10),'visibility',(a->>'event')::uuid,'end')->'result' IS NULL;
  INSERT INTO public.bid_best_efforts(bid_id,value,recorded_by) VALUES(k(10),12345,k(1));
  ASSERT EXISTS(SELECT FROM twin_shadow_runs WHERE reference_bid_id=k(10) AND status='locked');
  BEGIN
    UPDATE public.bids SET bid_date_sent=current_date,bid_value=12345 WHERE id=k(10);
    PERFORM public.score_locked_shadows(k(10));
    ASSERT EXISTS(SELECT FROM twin_shadow_runs WHERE reference_bid_id=k(10) AND status='scored');
    ASSERT astra_bid(k(10))#>>'{closed}'='true' AND astra_bid(k(10))#>>'{result,estimate,total}' IS NOT NULL;
    RAISE EXCEPTION 'rollback sent example';
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='rollback sent example',SQLERRM; END;
  ASSERT astra_round(k(5),claim)->>'state'='idle';
  UPDATE bids SET distance_from_office='15' WHERE id=k(10);
  ASSERT astra_round(k(5),claim)->>'state'='claimed';
  ASSERT (SELECT count(*)=1 FROM twin_shadow_runs WHERE reference_bid_id=k(10) AND status<>'void');
END $$;
ROLLBACK TO comparison;
-- Count-only automatic review upgrade, with no answer and no new model count.
DO $$
DECLARE t jsonb; first_id uuid;
BEGIN
  UPDATE public.bids SET robot_way='blind',robot_requested_at=now() WHERE id=k(10);
  ASSERT set_astra_pickup(true,(astra_fleet()#>>'{pickup,version}')::uuid);
  t:=astra_round(k(5),'{"op":"claim","result":{"seal":1}}');
  first_id:=(t->>'run')::uuid;
  ASSERT astra_round(k(5),t||jsonb_build_object('op','finish','thread',k(37),'digest',repeat('a',64),
    'result','{"seal":1,"kind":"draft","lines":[{"name":"Lav","count":2,"source":"P1","page":1}]}'::jsonb))->>'state'='saved';
  ASSERT set_astra_pickup(false,(astra_fleet()#>>'{pickup,version}')::uuid);
  ASSERT astra_round(k(5),'{"op":"claim","result":{"seal":1},"step":"takeoff"}')->>'state'='idle';
  ASSERT set_astra_pickup(true,(astra_fleet()#>>'{pickup,version}')::uuid);
  t:=astra_round(k(5),'{"op":"claim","result":{"seal":1},"step":"takeoff"}');
  ASSERT (t->>'run')::uuid=first_id AND t#>>'{counts,lines,0,count}'='2';
END $$;
ROLLBACK TO comparison;
SET LOCAL ROLE authenticated;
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
 x:=astra_round(k(5),'{"op":"claim","result":{"seal":1}}');
 ASSERT x->>'state'='claimed';
 ASSERT astra_round(k(5),x||'{"op":"inputs"}')->>'state'='inputs';
 ASSERT astra_round(k(5),x||jsonb_build_object('op','finish','thread',k(30),'digest',repeat('a',64),
 'result','{"seal":1,"kind":"question","question":"Include alternate?"}'::jsonb))->>'state'='saved';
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
 x:=astra_round(k(5),'{"op":"claim","result":{"seal":1}}');
 ASSERT x->>'seal'='1' AND x::text !~ 'Base only|Include alternate|thread|history';
 ASSERT astra_round(k(5),x||jsonb_build_object('op','finish','thread',k(31),'digest',repeat('a',64),
 'result','{"seal":1,"kind":"draft","lines":[{"name":"Lav","count":2,"source":"P1","page":1}]}'::jsonb))->>'state'='saved';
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
 ASSERT astra_round(k(5),'{"op":"claim","result":{"seal":1}}')->>'state'='claimed';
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
