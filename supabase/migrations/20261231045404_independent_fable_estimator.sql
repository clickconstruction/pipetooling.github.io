SET lock_timeout = '3s';

-- The request, independent takeoff and estimator decisions stay on one bid. No additional
-- shell bid. A retry gets a new receipt. Only the edge worker can seal an estimate.
CREATE TABLE IF NOT EXISTS public.fable_estimates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bid_id uuid NOT NULL REFERENCES public.bids(id) ON DELETE CASCADE,
  run_id uuid NOT NULL REFERENCES public.astra_runs(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES public.users(id),
  requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  finished_at timestamptz, digest text, catalog jsonb, result jsonb, problem text,
  reviews jsonb NOT NULL DEFAULT '[]'
);
CREATE INDEX IF NOT EXISTS fable_run_order ON public.fable_estimates(run_id,requested_at DESC);
CREATE INDEX IF NOT EXISTS fable_by_owner ON public.fable_estimates(owner_id,requested_at DESC);
CREATE INDEX IF NOT EXISTS fable_bid_order ON public.fable_estimates(bid_id,requested_at DESC);
ALTER TABLE public.fable_estimates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.fable_estimates FROM PUBLIC, anon, authenticated;
DROP POLICY IF EXISTS fable_rpc_only ON public.fable_estimates;
CREATE POLICY fable_rpc_only ON public.fable_estimates FOR ALL TO authenticated USING (false) WITH CHECK (false);

-- Fail closed on assignment, mode, revision or eligibility changes, including during a call.
CREATE OR REPLACE FUNCTION public.fable_allowed(p_bid uuid,p_owner uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public,pg_temp AS $$
 SELECT EXISTS(SELECT FROM public.bids b JOIN public.users u ON u.id=b.estimator_id
  WHERE b.id=p_bid AND u.id=p_owner AND u.archived_at IS NULL AND NOT u.read_only
    AND NOT u.is_digital_twin AND NOT u.is_sample AND NOT u.is_walk_tester
    AND u.role IN ('dev','master_technician','estimator','assistant','controller')
    AND b.twin_source_bid_id IS NULL AND b.outcome IS NULL AND b.bid_date_sent IS NULL
    AND b.working_board_archived_at IS NULL AND b.robot_way='beside' AND NOT coalesce(b.robot_opt_out,false)
    AND NOT b.astra_end_only AND NOT public.astra_training(p_owner)
    AND public.astra_revision(p_bid,p_owner) IS NOT NULL)
$$;
REVOKE ALL ON FUNCTION public.fable_allowed(uuid,uuid) FROM PUBLIC,anon,authenticated;

-- Only the catalog and mileage go to the pricing worker. Neither takeoff, comments,
-- submitted value nor answers are an input. No caller-supplied URLs.
CREATE OR REPLACE FUNCTION public.fable_packet(p_id uuid,p_owner uuid,p_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE j public.fable_estimates; r public.astra_runs; book jsonb;
BEGIN
 SELECT * INTO j FROM public.fable_estimates WHERE id=p_id AND owner_id=p_owner AND finished_at IS NULL
    AND requested_at>clock_timestamp()-interval '4 minutes' AND digest IS NULL FOR UPDATE;
 IF NOT FOUND OR NOT public.fable_allowed(j.bid_id,p_owner) OR p_digest IS NULL OR p_digest !~ '^[a-f0-9]{64}$' THEN RETURN NULL; END IF;
 SELECT * INTO r FROM public.astra_runs WHERE id=j.run_id AND owner_id=p_owner;
 IF NOT FOUND OR NOT public.astra_current(r) OR r.state='cancelled' OR (r.digest IS NOT NULL AND r.digest<>p_digest) THEN RETURN NULL; END IF;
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
  AND requested_at>clock_timestamp()-interval '4 minutes' FOR UPDATE;
 IF NOT FOUND THEN RETURN; END IF;
 SELECT * INTO r FROM public.astra_runs WHERE id=j.run_id AND owner_id=p_owner;
 IF NOT FOUND OR NOT public.fable_allowed(j.bid_id,p_owner) OR NOT public.astra_current(r)
    OR r.state='cancelled' OR (r.digest IS NOT NULL AND r.digest<>j.digest) THEN p_problem:='changed'; END IF;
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
   WHEN j.result IS NULL AND j.requested_at<=clock_timestamp()-interval '4 minutes' THEN 'held'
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
 RETURN jsonb_build_object('state',state,'event',r.event_id,'job',j.id,'reason',reason,'closed',closed,'astraState',v->>'state',
    'assisted',jsonb_array_length(r.history)>0,'digest',j.digest,'reviews',j.reviews,
    'fable',CASE WHEN state IN ('done','waiting') THEN j.result END,
    'astra',CASE WHEN state='done' THEN a END,'counts',qty);
END
$$;
REVOKE ALL ON FUNCTION public.fable_bid(uuid,text,uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fable_bid(uuid,text,uuid,uuid,jsonb) TO authenticated;

SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
