SET lock_timeout = '3s';

-- A picker read must neither claim an unassigned automatic run nor advance
-- review_visit. Stay off the status path, which can lock and bind a run.
CREATE OR REPLACE FUNCTION robot_review_private.recap(p_bid uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  me uuid := auth.uid();
  b public.bids;
  r public.astra_runs;
  v robot_review_private.visits;
  snap jsonb;
  rev text;
  draft jsonb;
  counts jsonb;
  notes jsonb;
  answers jsonb;
BEGIN
  IF me IS NULL OR public.astra_training(me) THEN RETURN NULL; END IF;
  SELECT * INTO b FROM public.bids WHERE id=p_bid AND estimator_id=me
    AND robot_way='beside' AND NOT coalesce(robot_opt_out,false) AND NOT coalesce(astra_end_only,false)
    AND bid_date_sent IS NULL AND outcome IS NULL AND twin_source_bid_id IS NULL
    AND working_board_archived_at IS NULL AND adopted_into_bid_id IS NULL;
  -- astra_revision checks the estimator's active role, read-only and twin
  -- exclusions, plan access, trade and Beside me eligibility.
  IF NOT FOUND OR public.astra_revision(p_bid,me) IS NULL THEN RETURN NULL; END IF;
  SELECT * INTO r FROM public.astra_runs WHERE bid_id=p_bid ORDER BY queue_order DESC LIMIT 1;
  IF NOT FOUND OR r.owner_id IS DISTINCT FROM me OR r.event_id IS NULL
     OR r.state NOT IN ('review','approved','waiting','queued','running','held')
     OR r.step='changed' OR public.astra_current(r) IS NOT TRUE THEN RETURN NULL; END IF;

  SELECT * INTO v FROM robot_review_private.visits WHERE bid_id=p_bid AND actor=me;
  IF NOT FOUND THEN RETURN jsonb_build_object('id',p_bid,'seen',NULL); END IF;
  rev:=md5(jsonb_build_array(r.revision,r.digest)::text);
  -- Match the released draft/checkpoint and review_visit's comparison fields.
  draft:=CASE
    WHEN r.state IN ('review','approved') AND r.result->>'kind'='draft' THEN r.result-'counts'
    WHEN r.state IN ('waiting','running','queued','held') THEN
      CASE WHEN r.result#>>'{counts,kind}'='draft' THEN r.result->'counts'
        WHEN r.result->>'kind'='draft' AND NOT (r.result ? 'estimate') THEN r.result END
    END || jsonb_build_object('planDigest',r.digest);
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id',x->>'receipt','item',CASE WHEN r.state IN ('review','approved')
      THEN r.result#>>ARRAY['lines',x->>'line','name'] END,
    'action',x->>'action','at',x->>'at','before',x->>'before','quantity',x->>'quantity')
    ORDER BY x->>'at' DESC),'[]'::jsonb) INTO counts
    FROM jsonb_array_elements(coalesce(to_jsonb(r)->'count_log','[]'::jsonb)) x WHERE x->>'by'=me::text;
  snap:=jsonb_build_object('revision',rev,'state',CASE WHEN r.state='running' AND r.expires_at<=now()
       THEN 'held' ELSE r.state END,'step',r.step,'draft',draft,
    'question',CASE WHEN r.state='waiting' THEN r.result->>'question' END,
    'decisions',r.history,'counts',counts,'due',b.bid_due_date,
    'miles',b.distance_from_office,'planDate',b.design_drawing_plan_date);
  -- Latest entry per topic. Keep superseded notes in the full review only.
  SELECT coalesce(jsonb_agg(to_jsonb(rec) ORDER BY rec.at DESC),'[]') INTO notes FROM (
    SELECT * FROM (
      SELECT DISTINCT ON (d.subject) d.id,d.subject,d.choice,d.detail,d.recorded_at AS at,d.revision
      FROM robot_review_private.decisions d WHERE d.bid_id=p_bid AND d.actor=me
      ORDER BY d.subject,d.recorded_at DESC,d.id DESC
    ) latest ORDER BY latest.at DESC LIMIT 5
  ) rec;
  SELECT coalesce(jsonb_agg(rec.entry ORDER BY rec.entry->>'at' DESC),'[]') INTO answers FROM (
    SELECT jsonb_build_object('question',a#>>'{question,question}','answer',a->>'answer','at',a->>'at',
      'earlier',prior.id<>r.id) AS entry
    FROM public.astra_runs prior CROSS JOIN LATERAL jsonb_array_elements(prior.history) a
    WHERE prior.bid_id=p_bid AND prior.owner_id=me AND a->>'by'=me::text
    ORDER BY a->>'at' DESC LIMIT 5
  ) rec;
  RETURN jsonb_build_object('id',p_bid,'seen',v.seen_at,'revision',rev,
    'notes',notes,'answers',answers,'counts',counts,
    'previous',CASE WHEN v.snapshot IS DISTINCT FROM snap THEN v.snapshot END,
    'current',CASE WHEN v.snapshot IS DISTINCT FROM snap THEN snap END);
END;
$$;
REVOKE ALL ON FUNCTION robot_review_private.recap(uuid) FROM PUBLIC, anon, authenticated, service_role;

-- Keep the existing RPC signature and grants. Dispatch a bounded read before
-- any worker or bid locks. Never add personal information to the team snapshot.
DO $migration$
DECLARE
  bid text:=pg_get_functiondef('public.astra_bid(uuid,text,uuid,text)'::regprocedure);
  entry text:=$q$IF p_action IN ('review_visit','review_decide') THEN$q$;
BEGIN
  IF position('robot_review_private.recap(' in bid)>0 THEN RETURN; END IF;
  IF position(entry in bid)=0 OR position('robot_review_private.review(' in bid)=0
     THEN RAISE EXCEPTION 'Check the review dispatch'; END IF;
  EXECUTE replace(bid,entry,$q$IF p_action='review_recap' THEN
    IF me IS NULL OR p_bid IS NULL OR p_answer IS NULL OR length(p_answer)>1000
      OR jsonb_typeof(p_answer::jsonb) IS DISTINCT FROM 'array' THEN RETURN NULL; END IF;
    IF jsonb_array_length(p_answer::jsonb)>11 THEN RETURN NULL; END IF;
    RETURN (WITH wanted AS (
      SELECT p_bid AS id UNION SELECT value::uuid FROM jsonb_array_elements_text(p_answer::jsonb)
    ), replies AS MATERIALIZED (
      SELECT robot_review_private.recap(id) AS item FROM wanted
    ) SELECT coalesce(jsonb_agg(item) FILTER (WHERE item IS NOT NULL),'[]'::jsonb) FROM replies);
  END IF;
  $q$||entry);
END
$migration$;
