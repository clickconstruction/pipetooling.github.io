SELECT set_config('test.uid',key(1)::text,false);
DO $$
DECLARE a jsonb; t jsonb; e uuid; lines jsonb; s text; new_id uuid; actor text;
BEGIN
 ASSERT NOT has_function_privilege('anon','astra_counts(uuid,uuid,uuid,text,int,text)','EXECUTE');
 ASSERT NOT has_function_privilege('authenticated','astra_count_attached(uuid)','EXECUTE');
 INSERT INTO twin_credentials(id,twin_user_id,astra_only,token_hash) VALUES(key(5),key(3),true,'astra:'||repeat('a',64));
 INSERT INTO bids_count_rows(id,bid_id,fixture,count,unit,page) VALUES(key(40),key(10),'Lav',1,'ea','P1');
 a:=astra_bid(key(10),'request');
 e:=(a->>'event')::uuid;
 ASSERT astra_counts(key(10),e,NULL) IS NULL;
 UPDATE bids_count_rows SET count=2 WHERE id=key(40);
 t:=astra_round(key(5),'{"op":"claim"}');
 ASSERT astra_round(key(5),t||jsonb_build_object('op','finish','thread',key(8),'digest',repeat('a',64),
   'result','{"kind":"draft","lines":[{"name":"Lav","count":3,"page":1,"source":"P1"},
     {"name":"Sink","count":1,"page":1,"source":"P1"}]}'::jsonb))->>'state'='saved';
 PERFORM set_config('test.uid',key(2)::text,false);
 ASSERT astra_counts(key(10),e,NULL) IS NULL;
 PERFORM set_config('test.uid',key(1)::text,false);
 FOREACH actor IN ARRAY ARRAY['dev','master_technician','assistant','controller','estimator','primary','subcontractor','helpers','superintendent'] LOOP
   UPDATE users SET role=actor WHERE id=key(1);
   ASSERT (astra_counts(key(10),e,NULL) IS NOT NULL) = (actor IN ('dev','master_technician','assistant','controller','estimator'));
 END LOOP;
 UPDATE users SET role='estimator',read_only=true WHERE id=key(1);
 ASSERT astra_counts(key(10),e,NULL) IS NULL;
 UPDATE users SET read_only=false WHERE id=key(1);
 ASSERT astra_counts(key(10),key(7),NULL) IS NULL;
 ASSERT astra_counts(key(10),e,key(7))->>'outcome'='version';
 lines:=astra_counts(key(10),e,NULL)->'lines';
 ASSERT lines#>>'{0,changed}'='true' AND lines#>>'{0,have}'='2';
 s:=lines#>>'{0,stamp}';
 ASSERT astra_counts(key(10),e,NULL,'apply',1,s)->>'outcome'='changed';
 ASSERT astra_counts(key(10),e,NULL,'keep',0,s)->>'outcome'='saved';
 ASSERT astra_counts(key(10),e,NULL,'apply',0,s)->>'outcome'='changed';
 ASSERT (SELECT count=2 FROM bids_count_rows WHERE id=key(40));
 s:=astra_counts(key(10),e,NULL)#>>'{lines,0,stamp}';
 ASSERT astra_counts(key(10),e,NULL,'recheck',0,s)->>'outcome'='saved';
 s:=astra_counts(key(10),e,NULL)#>>'{lines,0,stamp}';
 ASSERT astra_counts(key(10),e,NULL,'apply',0,s)->>'outcome'='saved';
 ASSERT (SELECT count=3 FROM bids_count_rows WHERE id=key(40));
 ASSERT astra_counts(key(10),e,NULL,'apply',0,s)->>'outcome'='changed';
 s:=astra_counts(key(10),e,NULL)#>>'{lines,0,stamp}';
 ASSERT astra_counts(key(10),e,NULL,'undo',0,s)->>'outcome'='saved';
 ASSERT (SELECT count=2 FROM bids_count_rows WHERE id=key(40));
 s:=astra_counts(key(10),e,NULL)#>>'{lines,0,stamp}';
 ASSERT astra_counts(key(10),e,NULL,'apply',0,s)->>'outcome'='saved';
 s:=astra_counts(key(10),e,NULL)#>>'{lines,0,stamp}';
 UPDATE bids_count_rows SET count=4 WHERE id=key(40);
 ASSERT astra_counts(key(10),e,NULL,'undo',0,s)->>'outcome'='changed';
 ASSERT (SELECT count=4 FROM bids_count_rows WHERE id=key(40));
 UPDATE bids_count_rows SET page=NULL WHERE id=key(40);
 ASSERT astra_counts(key(10),e,NULL)#>>'{lines,0,block}'='scope';
 INSERT INTO bids_count_rows(bid_id,fixture) VALUES(key(10),' LAV ');
 ASSERT astra_counts(key(10),e,NULL)#>>'{lines,0,block}'='multiple';
 UPDATE bids_count_rows SET fixture='Other' WHERE bid_id=key(10);
 ASSERT astra_counts(key(10),e,NULL)#>>'{lines,0,block}'='replaced';
 s:=lines#>>'{1,stamp}';
 ASSERT astra_counts(key(10),e,NULL,'apply',1,s)->>'outcome'='saved';
 SELECT id INTO STRICT new_id FROM bids_count_rows WHERE fixture='Sink' AND unit='ea' AND count=1;
 INSERT INTO example_parts VALUES(new_id);
 s:=astra_counts(key(10),e,NULL)#>>'{lines,1,stamp}';
 ASSERT astra_counts(key(10),e,NULL,'undo',1,s)->>'outcome'='attached';
 ASSERT EXISTS (SELECT FROM example_parts);
 DELETE FROM example_parts;
 ASSERT astra_counts(key(10),e,NULL,'undo',1,s)->>'outcome'='saved';
 ASSERT NOT EXISTS (SELECT FROM bids_count_rows WHERE id=new_id);
 ASSERT astra_bid(key(10))#>>'{result,lines,0,amount}'='127.50';
 ASSERT (SELECT jsonb_array_length(count_log)=7 FROM astra_runs WHERE bid_id=key(10));
 s:=astra_counts(key(10),e,NULL)#>>'{lines,1,stamp}';
 INSERT INTO bid_plan_sets(bid_id,link) VALUES(key(10),'new.pdf');
 ASSERT astra_counts(key(10),e,NULL,'apply',1,s) IS NULL;
 ASSERT NOT EXISTS (SELECT FROM bids_count_rows WHERE fixture='Sink');

 -- Simulate a pending two-line draft that was created before this migration.
 e:=(astra_bid(key(11),'request')->>'event')::uuid;
 t:=astra_round(key(5),'{"op":"claim"}');
 ASSERT astra_round(key(5),t||jsonb_build_object('op','finish','thread',key(9),'digest',repeat('b',64),
   'result','{"kind":"draft","lines":[{"name":"Lav","count":3,"page":1,"source":"P1 Detail 1"},
     {"name":"WC","count":2,"page":1,"source":"P1 Detail 1"}]}'::jsonb))->>'state'='saved';
 UPDATE astra_runs SET count_start=NULL WHERE bid_id=key(11);
 lines:=astra_counts(key(11),e,NULL)->'lines';
 ASSERT lines#>>'{0,block}' IS NULL AND lines#>>'{1,block}' IS NULL;
 ASSERT (SELECT count_start IS NULL FROM astra_runs WHERE bid_id=key(11));
 INSERT INTO bids_count_rows(id,bid_id,fixture,count,unit,page) VALUES(key(41),key(11),'Other',5,'ea','1');
 ASSERT astra_counts(key(11),e,NULL)#>>'{lines,0,block}'='legacy';
 ASSERT astra_counts(key(11),e,NULL,'apply',0,lines#>>'{0,stamp}')->>'outcome'='changed';
 DELETE FROM bids_count_rows WHERE id=key(41);
 ASSERT astra_counts(key(11),e,NULL,'apply',0,lines#>>'{0,stamp}')->>'outcome'='saved';
 ASSERT astra_counts(key(11),e,NULL,'apply',1,lines#>>'{1,stamp}')->>'outcome'='saved';
 ASSERT (SELECT count(*)=2 AND sum(count)=5 FROM bids_count_rows WHERE bid_id=key(11));
 ASSERT astra_bid(key(11),'approve',e)->>'state'='approved';
 ASSERT astra_counts(key(11),e,NULL) IS NULL;
 ASSERT (SELECT count(*)=2 AND sum(count)=5 FROM bids_count_rows WHERE bid_id=key(11));
END $$;
