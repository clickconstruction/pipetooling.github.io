SET lock_timeout = '3s';

-- Only the worker sees the provider handle. Keep the four-minute deadline until
-- Anthropic acknowledges a submission. A provider batch can run for 24 hours.
ALTER TABLE public.fable_estimates ADD COLUMN IF NOT EXISTS batch_handle text,
 ADD COLUMN IF NOT EXISTS pdf_pages integer, ADD COLUMN IF NOT EXISTS poll_after timestamptz,
 ADD COLUMN IF NOT EXISTS automatic boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS fable_due_poll ON public.fable_estimates(poll_after) WHERE finished_at IS NULL;

-- One automatic receipt per current, identified set. Don't restart an existing
-- request when a switch is toggled or an operator retries. No initial charge for a hold.
CREATE OR REPLACE FUNCTION public.fable_ready()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT r.id FROM public.astra_runs r JOIN public.bids b ON b.id=r.bid_id
 JOIN public.twin_credentials c ON c.id=r.credential_id
 WHERE r.owner_id=b.estimator_id AND r.state IN ('queued','running','waiting','held','review','approved')
   AND c.stopped_at IS NULL AND r.digest ~ '^[a-f0-9]{64}$'
   AND nullif(b.bid_review->>'revisit','') IS NULL AND b.project_name !~* '^\s*zz\y'
   AND b.plans_robot_readable IS TRUE AND trim(b.distance_from_office::text) ~ '^[0-9]+([.][0-9]{1,2})?$'
   AND NOT EXISTS(SELECT FROM public.fable_estimates j WHERE j.run_id=r.id)
   AND NOT EXISTS(SELECT FROM public.astra_runs newer WHERE newer.bid_id=r.bid_id AND newer.queue_order>r.queue_order)
   AND (SELECT count(*) FROM public.fable_estimates j WHERE j.owner_id=r.owner_id AND j.requested_at>now()-interval '24 hours')<20
   AND public.fable_allowed(b.id,r.owner_id) AND public.astra_current(r)
 ORDER BY b.bid_due_date NULLS LAST,r.queue_order
$$;
REVOKE ALL ON FUNCTION public.fable_ready() FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.fable_pickup()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE r public.astra_runs; j uuid; link text;
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtextextended('fable_pickup',0)) THEN RETURN NULL; END IF;
 SELECT * INTO r FROM public.astra_runs WHERE id=(SELECT * FROM public.fable_ready() LIMIT 1);
 IF NOT FOUND THEN RETURN NULL; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('fable:'||r.owner_id::text,0));
 SELECT plans_link INTO link FROM public.bids WHERE id=r.bid_id AND estimator_id=r.owner_id FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS (SELECT FROM public.fable_ready() f(id) WHERE f.id=r.id) THEN RETURN NULL; END IF;
 INSERT INTO public.fable_estimates(bid_id,run_id,owner_id,automatic) VALUES(r.bid_id,r.id,r.owner_id,true) RETURNING id INTO j;
 RETURN jsonb_build_object('id',j,'owner',r.owner_id,'link',link,'digest',r.digest);
END
$$;
REVOKE ALL ON FUNCTION public.fable_pickup() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fable_pickup() TO service_role;

CREATE OR REPLACE FUNCTION public.fable_submitted(p_id uuid,p_owner uuid,p_handle text,p_pages int)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 UPDATE public.fable_estimates SET batch_handle=p_handle,pdf_pages=p_pages,poll_after=clock_timestamp()+interval '45 seconds'
 WHERE id=p_id AND owner_id=p_owner AND batch_handle IS NULL AND finished_at IS NULL
  AND digest IS NOT NULL AND catalog IS NOT NULL AND requested_at>clock_timestamp()-interval '4 minutes'
  AND p_pages BETWEEN 1 AND 16 AND p_handle ~ '^msgbatch_[A-Za-z0-9_-]{1,180}$';
 RETURN FOUND;
END
$$;
REVOKE ALL ON FUNCTION public.fable_submitted(uuid,uuid,text,int) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fable_submitted(uuid,uuid,text,int) TO service_role;

CREATE OR REPLACE FUNCTION public.fable_poll()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE j public.fable_estimates;
BEGIN
 SELECT * INTO j FROM public.fable_estimates WHERE finished_at IS NULL AND poll_after<=now()
  AND batch_handle IS NOT NULL ORDER BY poll_after LIMIT 1 FOR UPDATE SKIP LOCKED;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF j.requested_at<=now()-interval '25 hours' THEN
   UPDATE public.fable_estimates SET finished_at=clock_timestamp(),problem='timeout' WHERE id=j.id;
   RETURN NULL;
 END IF;
 UPDATE public.fable_estimates SET poll_after=clock_timestamp()+interval '90 seconds' WHERE id=j.id;
 RETURN jsonb_build_object('id',j.id,'owner',j.owner_id,'handle',j.batch_handle,'pages',j.pdf_pages,'book',j.catalog);
END
$$;
REVOKE ALL ON FUNCTION public.fable_poll() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fable_poll() TO service_role;


CREATE OR REPLACE FUNCTION public.fable_packet(p_id uuid,p_owner uuid,p_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE j public.fable_estimates; r public.astra_runs; book jsonb;
BEGIN
 SELECT * INTO j FROM public.fable_estimates WHERE id=p_id AND owner_id=p_owner AND finished_at IS NULL
    AND requested_at>clock_timestamp()-interval '4 minutes' AND digest IS NULL FOR UPDATE;
 IF NOT FOUND OR NOT public.fable_allowed(j.bid_id,p_owner)
    OR (j.automatic AND NOT EXISTS (SELECT FROM public.bids b WHERE b.id=j.bid_id AND nullif(b.bid_review->>'revisit','') IS NULL
          AND b.plans_robot_readable IS TRUE AND b.project_name !~* '^\s*zz\y')) OR p_digest IS NULL OR p_digest !~ '^[a-f0-9]{64}$' THEN RETURN NULL; END IF;
 SELECT * INTO r FROM public.astra_runs WHERE id=j.run_id AND owner_id=p_owner;
 IF NOT FOUND OR NOT public.astra_current(r) OR r.state='cancelled' OR (j.automatic AND (r.digest IS NULL OR NOT EXISTS(
      SELECT FROM public.twin_credentials c WHERE c.id=r.credential_id AND c.stopped_at IS NULL))) OR (r.digest IS NOT NULL AND r.digest<>p_digest) THEN RETURN NULL; END IF;
 SELECT jsonb_build_object('entries',jsonb_agg(jsonb_build_object('name',f.name,'rate',e.total_price,
     'id',e.id,'version',v.id,'labor',l.hours) ORDER BY e.sequence_order,e.id),
     'miles',CASE WHEN trim(b.distance_from_office::text) ~ '^[0-9]+([.][0-9]+)?$' THEN b.distance_from_office::numeric END)
 INTO book FROM public.bids b
 JOIN public.price_book_versions v ON v.service_type_id=b.service_type_id AND v.is_robot AND v.bid_id IS NULL
 JOIN public.price_book_entries e ON e.version_id=v.id
 JOIN public.fixture_types f ON f.id=e.fixture_type_id
 LEFT JOIN LATERAL (SELECT max(x.rough_in_hrs+x.top_out_hrs+x.trim_set_hrs) AS hours
  FROM public.labor_book_versions a JOIN public.labor_book_entries x ON x.version_id=a.id
  WHERE a.is_robot AND a.archived_at IS NULL AND a.service_type_id=b.service_type_id AND x.fixture_type_id=f.id) l ON true
 WHERE b.id=j.bid_id GROUP BY b.distance_from_office;
 IF book IS NULL THEN RETURN NULL; END IF;
 UPDATE public.fable_estimates SET digest=p_digest,catalog=book WHERE id=p_id;
 RETURN book;
END
$$;
REVOKE ALL ON FUNCTION public.fable_packet(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fable_packet(uuid,uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.fable_complete(p_id uuid,p_owner uuid,p_result jsonb,p_problem text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE j public.fable_estimates; r public.astra_runs;
BEGIN
 SELECT * INTO j FROM public.fable_estimates WHERE id=p_id AND owner_id=p_owner AND finished_at IS NULL
  AND requested_at>clock_timestamp()-(CASE WHEN batch_handle IS NULL THEN interval '4 minutes' ELSE interval '25 hours' END) FOR UPDATE;
 IF NOT FOUND THEN RETURN; END IF;
 SELECT * INTO r FROM public.astra_runs WHERE id=j.run_id AND owner_id=p_owner;
 IF NOT FOUND OR NOT public.fable_allowed(j.bid_id,p_owner) OR NOT public.astra_current(r)
    OR r.state='cancelled' OR (j.automatic AND (r.digest IS NULL OR NOT EXISTS(
      SELECT FROM public.twin_credentials c WHERE c.id=r.credential_id AND c.stopped_at IS NULL))) OR (r.digest IS NOT NULL AND r.digest<>j.digest) THEN p_problem:='changed'; END IF;
 IF p_problem IS NULL AND NOT coalesce(j.digest IS NOT NULL AND j.catalog IS NOT NULL AND
    p_result->>'model'='claude-fable-5-2' AND (p_result->>'total')::numeric>0 AND
    jsonb_array_length(p_result->'items') BETWEEN 1 AND 200 AND octet_length(p_result::text)<400000,false)
    THEN p_problem:='invalid'; END IF;
 UPDATE public.fable_estimates SET finished_at=clock_timestamp(),problem=p_problem,
  result=CASE WHEN p_problem IS NULL THEN p_result END WHERE id=p_id;
END
$$;
REVOKE ALL ON FUNCTION public.fable_complete(uuid,uuid,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fable_complete(uuid,uuid,jsonb,text) TO service_role;

-- Reuse Astra's own release boundary, including training, unassigned and blind modes.
CREATE OR REPLACE FUNCTION public.fable_bid(p_bid uuid,p_action text DEFAULT 'status',p_event uuid DEFAULT NULL,
 p_job uuid DEFAULT NULL,p_review jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE me uuid:=auth.uid(); v jsonb; r public.astra_runs; j public.fable_estimates; a jsonb;
 state text; reason text; paired boolean:=false; history jsonb; staff boolean; closed boolean; qty jsonb;
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('both','add','retry','status','save','history') THEN RETURN NULL; END IF;
 SELECT b.bid_date_sent IS NOT NULL INTO closed FROM public.bids b JOIN public.users u ON u.id=b.estimator_id
  WHERE b.id=p_bid AND u.id=me AND b.twin_source_bid_id IS NULL AND NOT u.is_sample AND NOT u.is_walk_tester;
 IF NOT FOUND THEN RETURN NULL; END IF;
 staff:=public.fable_allowed(p_bid,me);
 IF NOT staff AND NOT (closed AND p_action IN ('history','status')) THEN RETURN NULL; END IF;
 IF p_action NOT IN ('status','history') THEN
  PERFORM pg_advisory_xact_lock(hashtextextended('fable:'||me::text,0));
  PERFORM 1 FROM public.bids WHERE id=p_bid AND estimator_id=me FOR UPDATE;
  IF NOT FOUND OR NOT public.fable_allowed(p_bid,me) THEN RETURN NULL; END IF;
 END IF;
 v:=public.astra_bid(p_bid,'status');
 IF v IS NULL OR coalesce(v->>'visibility','beside')<>'beside' OR
   (closed AND (NOT coalesce((v->>'closed')::boolean,false) OR v->'result'->'estimate' IS NULL)) THEN RETURN NULL; END IF;
 IF p_action='history' THEN
   SELECT jsonb_agg(jsonb_build_object('id',h.id,'at',h.finished_at,'total',h.result->'total','model',h.result->'model',
     'reviews',h.reviews,'estimate',h.result,'digest',left(h.digest,10)) ORDER BY h.requested_at DESC) INTO history FROM (
      SELECT * FROM public.fable_estimates WHERE bid_id=p_bid AND owner_id=me AND result IS NOT NULL
      ORDER BY requested_at DESC LIMIT 12) h;
   RETURN coalesce(history,'[]');
 END IF;
 IF p_action IN ('both','add','retry','save') AND (v->>'event')::uuid IS DISTINCT FROM p_event THEN RETURN NULL; END IF;
 IF p_action='both' AND v->>'state' IN ('ready','stale','cancelled') AND (v->>'enabled')::boolean THEN
   v:=public.astra_bid(p_bid,'request',p_event);
   IF v->>'state' IS DISTINCT FROM 'queued' THEN RAISE EXCEPTION 'Check Astra availability'; END IF;
 ELSIF p_action='both' THEN RETURN NULL;
 END IF;
 IF v->>'state' IN ('ready','stale','cancelled') AND (v->>'enabled')::boolean AND p_action='status'
  THEN RETURN jsonb_build_object('state','empty','event',v->>'event'); END IF;
 SELECT * INTO r FROM public.astra_runs WHERE bid_id=p_bid AND owner_id=me AND event_id=(v->>'event')::uuid;
 IF NOT FOUND OR v->>'state' NOT IN ('queued','running','review','approved','waiting','held')
  OR (NOT closed AND NOT public.astra_current(r)) THEN RETURN NULL; END IF;
 SELECT * INTO j FROM public.fable_estimates WHERE run_id=r.id AND owner_id=me ORDER BY requested_at DESC LIMIT 1;
 a:=v#>'{result,estimate}';
 state:=CASE WHEN j.id IS NULL THEN 'available' WHEN j.problem IS NOT NULL THEN 'held'
   WHEN j.result IS NULL AND j.requested_at<=clock_timestamp()-(CASE WHEN j.batch_handle IS NULL THEN interval '4 minutes' ELSE interval '25 hours' END) THEN 'held'
   WHEN j.result IS NULL THEN 'running' WHEN a IS NULL THEN 'waiting' ELSE 'done' END;
 reason:=coalesce(j.problem,CASE WHEN state='held' THEN 'timeout' END);
 IF j.result IS NOT NULL AND r.digest IS DISTINCT FROM j.digest AND r.digest IS NOT NULL THEN
    state:='changed'; reason:='changed';
 ELSIF state='done' THEN
   paired:=r.digest IS NOT DISTINCT FROM j.digest AND j.digest IS NOT NULL
    AND (a->>'miles')::numeric=(j.catalog->>'miles')::numeric
    AND (a->>'travelRate')::numeric=(j.result->>'travelRate')::numeric
    AND NOT EXISTS(SELECT FROM jsonb_array_elements(a->'items') x WHERE NOT EXISTS(
     SELECT FROM jsonb_array_elements(j.catalog->'entries') e
      WHERE e->>'name'=x->>'entry' AND e->>'version'=x->>'book' AND (e->>'rate')::numeric=(x->>'rate')::numeric));
   IF paired IS NOT TRUE THEN state:='changed'; reason:='rates'; END IF;
 END IF;
 IF p_action IN ('both','add','retry') THEN
   IF NOT ((p_action IN ('both','add') AND state='available') OR
    (p_action='retry' AND state='held' AND j.id IS NOT DISTINCT FROM p_job)) THEN RETURN jsonb_build_object('state','refresh'); END IF;
   IF (SELECT count(*) FROM public.fable_estimates WHERE owner_id=me AND requested_at>now()-interval '24 hours')>=20
    OR (SELECT count(*) FROM public.fable_estimates WHERE run_id=r.id)>=5 THEN RAISE EXCEPTION 'Fable request limit'; END IF;
   INSERT INTO public.fable_estimates(bid_id,run_id,owner_id) VALUES(p_bid,r.id,me) RETURNING id INTO j.id;
   RETURN jsonb_build_object('state','claimed','id',j.id,'bid',p_bid);
 END IF;
 IF p_action='save' THEN
   IF state<>'done' OR j.id IS DISTINCT FROM p_job OR paired IS NOT TRUE THEN RETURN NULL; END IF;
   SELECT * INTO j FROM public.fable_estimates WHERE id=p_job FOR UPDATE;
   IF jsonb_typeof(p_review) IS DISTINCT FROM 'object' OR octet_length(p_review::text)>64000
     OR jsonb_typeof(p_review->'lines') IS DISTINCT FROM 'array' OR jsonb_array_length(p_review->'lines') NOT BETWEEN 1 AND 400
     OR (p_review->>'revision')::int IS DISTINCT FROM jsonb_array_length(j.reviews) OR jsonb_array_length(j.reviews)>=32
     OR EXISTS(SELECT FROM jsonb_array_elements(p_review->'lines') x WHERE NOT coalesce(
       jsonb_typeof(x->'item')='string' AND coalesce(jsonb_typeof(x->'note'),'string')='string'
       AND coalesce(jsonb_typeof(x->'question'),'string')='string' AND coalesce(jsonb_typeof(x->'unit'),'string')='string'
       AND jsonb_typeof(x->'qty')='number' AND length(x->>'item') BETWEEN 1 AND 200 AND
       (x->>'qty') ~ '^[0-9]{1,6}(\.[0-9]{1,2})?$' AND length(coalesce(x->>'note',''))<=500 AND
       length(coalesce(x->>'question',''))<=500,false)) THEN RETURN NULL; END IF;
   UPDATE public.fable_estimates SET reviews=reviews||jsonb_build_array(jsonb_build_object(
     'lines',p_review->'lines','by',me,'at',clock_timestamp())) WHERE id=j.id RETURNING * INTO j;
 END IF;
 IF state='done' THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('fixture',c.fixture,'count',c.count,'unit',c.unit)),'[]') INTO qty
    FROM public.bids_count_rows c JOIN public.bids b ON b.id=c.bid_id
    WHERE c.bid_id=p_bid AND c.bid_version_id IS NOT DISTINCT FROM b.selected_bid_version_id;
 END IF;
 RETURN jsonb_build_object('state',state,'event',r.event_id,'job',j.id,'automatic',j.automatic,'reason',reason,'closed',closed,'astraState',v->>'state',
    'assisted',jsonb_array_length(r.history)>0,'digest',j.digest,'reviews',j.reviews,
    'fable',CASE WHEN state IN ('done','waiting') THEN j.result END,
    'astra',CASE WHEN state='done' THEN a END,'counts',qty);
END
$$;
REVOKE ALL ON FUNCTION public.fable_bid(uuid,text,uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fable_bid(uuid,text,uuid,uuid,jsonb) TO authenticated;

-- Wake only for work. The endpoint authenticates the cron secret, never a caller-selected bid.
DO $schedule$
BEGIN
 IF EXISTS (SELECT FROM pg_extension WHERE extname='pg_cron') THEN
   PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname='fable-estimate';
   PERFORM cron.schedule('fable-estimate','* * * * *',$task$
     SELECT net.http_post(
       url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='PROJECT_URL')||'/functions/v1/fable-estimate',
       headers := jsonb_build_object('Content-Type','application/json','X-Cron-Secret',
         (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='CRON_SECRET')),
       body := '{}'::jsonb, timeout_milliseconds := 55000)
     WHERE EXISTS(SELECT FROM public.fable_estimates WHERE finished_at IS NULL AND poll_after<=now())
       OR EXISTS(SELECT FROM public.fable_ready());
   $task$);
 END IF;
END $schedule$;
