SET lock_timeout = '3s';

-- Per-estimator state, outside the API schemas. Only a current authorized
-- astra_bid response can seed a comparison. Never copy an unseen shadow.
CREATE SCHEMA IF NOT EXISTS robot_review_private;
REVOKE ALL ON SCHEMA robot_review_private FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS robot_review_private.visits (
  bid_id uuid REFERENCES public.bids(id) ON DELETE CASCADE,
  actor uuid REFERENCES public.users(id) ON DELETE CASCADE,
  seen_at timestamptz NOT NULL,
  snapshot jsonb NOT NULL,
  previous_at timestamptz,
  previous jsonb,
  PRIMARY KEY (bid_id,actor)
);
CREATE TABLE IF NOT EXISTS robot_review_private.decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bid_id uuid NOT NULL REFERENCES public.bids(id) ON DELETE CASCADE,
  actor uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  revision text NOT NULL,
  run_id uuid NOT NULL,
  event_id uuid NOT NULL,
  subject text NOT NULL,
  choice text NOT NULL,
  detail text NOT NULL,
  supersedes uuid
);
CREATE INDEX IF NOT EXISTS review_decisions_by_owner
  ON robot_review_private.decisions (bid_id, actor, recorded_at DESC, id DESC);
ALTER TABLE robot_review_private.visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE robot_review_private.decisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON robot_review_private.visits, robot_review_private.decisions FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION robot_review_private.review(p_bid uuid,p_action text,p_event uuid,p_answer text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  me uuid := auth.uid();
  b public.bids;
  r public.astra_runs;
  v robot_review_private.visits;
  payload jsonb;
  released jsonb;
  snap jsonb;
  revision text;
  history jsonb;
  old_answers jsonb;
  current_id uuid;
  saved uuid;
  changed boolean := false;
  seen timestamptz;
BEGIN
  IF me IS NULL OR p_event IS NULL OR p_answer IS NULL OR length(p_answer)>24000 THEN RETURN NULL; END IF;
  -- Same lock order as an answer. A stale tab cannot write through a change
  -- of estimator, visibility, worker event or source.
  SELECT * INTO b FROM public.bids WHERE id=p_bid AND estimator_id=me
    AND robot_way='beside' AND NOT coalesce(robot_opt_out,false)
    AND bid_date_sent IS NULL AND outcome IS NULL AND twin_source_bid_id IS NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  released:=public.astra_bid(p_bid,'status');
  IF released->>'reviewKey' IS NULL OR released->>'event' IS DISTINCT FROM p_event::text
     OR jsonb_typeof(released->'decisions') IS DISTINCT FROM 'array'
     OR released->>'state' NOT IN ('review','approved','waiting','queued','running','held')
     OR released->>'step'='changed' THEN RETURN NULL; END IF;
  payload:=p_answer::jsonb;
  IF payload->>'reviewKey' IS DISTINCT FROM released->>'reviewKey' THEN RETURN NULL; END IF;
  SELECT * INTO r FROM public.astra_runs WHERE bid_id=p_bid AND owner_id=me AND event_id=p_event;
  IF NOT FOUND OR NOT public.astra_current(r) THEN RETURN NULL; END IF;
  revision:=md5(jsonb_build_array(r.revision,r.digest)::text);
  snap:=jsonb_build_object('revision',revision,'state',released->>'state','step',released->>'step',
    'draft',CASE WHEN released#>>'{result,kind}'='draft' THEN released->'result' ELSE released->'checkpoint' END,
    'question',released#>>'{result,question}','decisions',released->'decisions',
    'counts', (SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id',x->>'receipt','item',released#>>ARRAY['result','lines',x->>'line','name'],
      'action',x->>'action','at',x->>'at','before',x->>'before','quantity',x->>'quantity')
      ORDER BY x->>'at' DESC),'[]'::jsonb)
      FROM jsonb_array_elements(coalesce(to_jsonb(r)->'count_log','[]'::jsonb)) x WHERE x->>'by'=me::text),
    'due',b.bid_due_date,'miles',b.distance_from_office,'planDate',b.design_drawing_plan_date);
  SELECT * INTO v FROM robot_review_private.visits WHERE bid_id=p_bid AND actor=me FOR UPDATE;
  IF p_action='review_visit' THEN
    seen:=v.seen_at;
    changed:=seen IS NOT NULL AND v.snapshot IS DISTINCT FROM snap;
    INSERT INTO robot_review_private.visits(bid_id,actor,seen_at,snapshot,previous_at,previous)
      VALUES(p_bid,me,clock_timestamp(),snap,
        CASE WHEN changed THEN v.seen_at ELSE v.previous_at END,
        CASE WHEN changed THEN v.snapshot ELSE v.previous END)
      ON CONFLICT(bid_id,actor) DO UPDATE SET seen_at=excluded.seen_at,snapshot=excluded.snapshot,
        previous_at=excluded.previous_at,previous=excluded.previous
      RETURNING * INTO v;
  ELSIF p_action='review_decide' THEN
    IF v.snapshot IS DISTINCT FROM snap OR jsonb_typeof(payload->'subject') IS DISTINCT FROM 'string'
      OR length(btrim(payload->>'subject')) NOT BETWEEN 1 AND 10000
      OR coalesce(payload->>'choice','') NOT IN ('checked','reopen','answered','corrected','fee','call','basis','followup')
      OR jsonb_typeof(payload->'detail') IS DISTINCT FROM 'string' OR length(payload->>'detail')>3000
      OR (payload->>'choice' NOT IN ('checked','reopen') AND btrim(payload->>'detail')='')
      THEN RETURN NULL; END IF;
    SELECT d.id INTO current_id FROM robot_review_private.decisions d
      WHERE d.bid_id=p_bid AND d.actor=me AND d.subject=btrim(payload->>'subject')
      ORDER BY d.recorded_at DESC,d.id DESC LIMIT 1;
    IF current_id::text IS DISTINCT FROM payload->>'supersedes' THEN RETURN NULL; END IF;
    INSERT INTO robot_review_private.decisions(bid_id,actor,revision,run_id,event_id,subject,choice,detail,supersedes)
      VALUES(p_bid,me,revision,r.id,p_event,btrim(payload->>'subject'),payload->>'choice',
        btrim(payload->>'detail'),current_id) RETURNING id INTO saved;
    RETURN jsonb_build_object('saved',saved,'at',(SELECT recorded_at FROM robot_review_private.decisions WHERE id=saved));
  ELSE RETURN NULL; END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object('id',d.id,'at',d.recorded_at,'subject',d.subject,
    'choice',d.choice,'detail',d.detail,'revision',d.revision,'supersedes',d.supersedes)
    ORDER BY d.recorded_at DESC,d.id DESC),'[]'::jsonb) INTO history
    FROM robot_review_private.decisions d WHERE d.bid_id=p_bid AND d.actor=me;
  -- Show only answers this same estimator deliberately submitted on older runs.
  SELECT coalesce(jsonb_agg(a.answer ORDER BY a.answer->>'at' DESC),'[]'::jsonb) INTO old_answers
    FROM public.astra_runs prior CROSS JOIN LATERAL jsonb_array_elements(prior.history) a(answer)
    WHERE prior.bid_id=p_bid AND prior.owner_id=me AND prior.id<>r.id AND a.answer->>'by'=me::text;
  RETURN jsonb_build_object('seen',seen,'changed',changed,'current',snap,
    'previous',v.previous,'previousAt',v.previous_at,'history',history,'oldAnswers',old_answers);
END;
$$;
REVOKE ALL ON FUNCTION robot_review_private.review(uuid,text,uuid,text) FROM PUBLIC, anon, authenticated, service_role;

-- Preserve the status RPC's authorization, signature and all worker behavior.
-- The key compares versions only. Authorization is rechecked on every action.
DO $migration$
DECLARE
  bid text:=pg_get_functiondef('public.astra_bid(uuid,text,uuid,text)'::regprocedure);
  entry text:=$q$IF p_action IN ('front','undo_front') THEN$q$;
  projection text:=$q$'checkpoint',CASE WHEN cur AND r.owner_id=me AND NOT training AND mode='beside'$q$;
BEGIN
  IF position('robot_review_private.review' in bid)=0 THEN
    IF position(entry in bid)=0 OR position(projection in bid)=0 THEN RAISE EXCEPTION 'Check the Astra review gates'; END IF;
    bid:=replace(bid,entry,$q$IF p_action IN ('review_visit','review_decide') THEN
      RETURN robot_review_private.review(p_bid,p_action,p_event,p_answer);
    END IF;
    $q$||entry);
    EXECUTE replace(bid,projection,$q$'reviewKey',CASE WHEN cur AND r.owner_id=me AND NOT training
      AND mode='beside' AND rev IS NOT NULL AND r.step IS DISTINCT FROM 'changed'
      AND r.state IN ('review','approved','waiting','queued','running','held') THEN
      md5(jsonb_build_array(r.id,r.event_id,r.revision,r.digest,r.result,r.state,r.step,to_jsonb(r)->'count_log',
        b.bid_due_date,b.distance_from_office,b.design_drawing_plan_date)::text) END,
    $q$||projection);
  END IF;
END
$migration$;

SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
