-- Local fixture only, scoped to one rollback. Keep the migration immutable.
BEGIN;
DO $$
DECLARE
 original text := pg_get_functiondef('public.astra_round(uuid,jsonb)'::regprocedure);
BEGIN
 ASSERT strpos(original, 'ORDER BY queue_order LIMIT 1 FOR UPDATE') > 0;
 EXECUTE replace(original, 'ORDER BY queue_order LIMIT 1 FOR UPDATE',
 'ORDER BY (thread_id IS NOT NULL) DESC,
     CASE WHEN thread_id IS NOT NULL THEN queue_order END DESC,
     queue_order ASC LIMIT 1 FOR UPDATE');
END $$;

SELECT set_config('test.uid',key(1)::text,false);
DO $$
DECLARE
 first_bid jsonb; second_bid jsonb; active_bid jsonb; waiting_bid jsonb; other_bid jsonb;
 claim jsonb; reply jsonb; original_event uuid; running jsonb;
BEGIN
 INSERT INTO twin_credentials(id,twin_user_id,astra_only,token_hash) VALUES(key(5),key(3),true,'astra:'||repeat('a',64));
 first_bid:=astra_bid(key(10),'request');
 claim:=astra_round(key(5),'{"op":"claim"}');
 reply:=jsonb_build_object('op','finish','thread',key(31),'digest',repeat('a',64),
    'result','{"kind":"question","question":"Include sink?"}'::jsonb);
 ASSERT astra_round(key(5),claim||reply)->>'state'='saved';
 second_bid:=astra_bid(key(11),'request');
 claim:=astra_round(key(5),'{"op":"claim"}');
 reply:=reply||jsonb_build_object('thread',key(32));
 ASSERT astra_round(key(5),claim||reply)->>'state'='saved';
 active_bid:=astra_bid(key(12),'request');
 running:=astra_round(key(5),'{"op":"claim"}');
 ASSERT running->>'event'=active_bid->>'event';
 waiting_bid:=astra_bid(key(13),'request');
 other_bid:=astra_bid(key(14),'request');
 original_event:=(first_bid->>'event')::uuid;
 first_bid:=astra_bid(key(10),'answer',original_event,'Yes');
 second_bid:=astra_bid(key(11),'answer',(second_bid->>'event')::uuid,'No');
 ASSERT astra_bid(key(10),'answer',original_event,'Yes')->>'event'=first_bid->>'event';
 ASSERT astra_round(key(5),'{"op":"claim"}')->>'state'='busy';
 ASSERT astra_bid(key(12))->>'state'='running';
 ASSERT (SELECT count(*) FROM astra_runs WHERE state='running')=1;
 ASSERT (SELECT count(*) FROM astra_runs WHERE state='queued')=4;
 reply:=reply||jsonb_build_object('thread',key(33));
 ASSERT astra_round(key(5),running||reply)->>'state'='saved';
 claim:=astra_round(key(5),'{"op":"claim"}');
 ASSERT claim->>'event'=second_bid->>'event' AND claim->>'thread'=key(32)::text;
 ASSERT astra_round(key(5),claim||reply||jsonb_build_object('thread',key(32)))->>'state'='saved';
 claim:=astra_round(key(5),'{"op":"claim"}');
 ASSERT claim->>'event'=first_bid->>'event' AND claim->>'thread'=key(31)::text;
 ASSERT astra_round(key(5),claim||reply||jsonb_build_object('thread',key(31)))->>'state'='saved';
 claim:=astra_round(key(5),'{"op":"claim"}');
 ASSERT claim->>'event'=waiting_bid->>'event';
 ASSERT astra_round(key(5),claim||reply||jsonb_build_object('thread',key(34)))->>'state'='saved';
 ASSERT astra_round(key(5),'{"op":"claim"}')->>'event'=other_bid->>'event';
END $$;
ROLLBACK;
