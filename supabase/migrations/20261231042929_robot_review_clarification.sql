SET lock_timeout = '3s';

-- A request belongs to the person who asked and the exact waiting event.
-- Never borrow the estimate lease, session, history, or queue position.
CREATE TABLE IF NOT EXISTS robot_review_private.clarifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES public.astra_runs(id) ON DELETE CASCADE,
  actor uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  event_id uuid NOT NULL,
  request_id uuid NOT NULL,
  asked timestamptz NOT NULL DEFAULT clock_timestamp(),
  sheet text NOT NULL,
  prompt text NOT NULL,
  state text NOT NULL DEFAULT 'queued',
  lease uuid UNIQUE,
  expires timestamptz,
  reply text,
  UNIQUE(actor,event_id,request_id)
);
ALTER TABLE robot_review_private.clarifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON robot_review_private.clarifications FROM PUBLIC,anon,authenticated,service_role;
CREATE INDEX IF NOT EXISTS pending_clarifications ON robot_review_private.clarifications(asked)
  WHERE state IN ('queued','working');

-- Check the team audience again when the checker has no user JWT.
CREATE OR REPLACE FUNCTION robot_review_private.can_clarify(r public.astra_runs, actor uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
  SELECT r.state='waiting' AND r.result->>'kind'='question' AND public.astra_current(r)
    AND NOT public.astra_training(actor) AND NOT public.astra_training(r.owner_id)
    AND NOT EXISTS (SELECT FROM public.astra_runs n WHERE n.bid_id=r.bid_id AND n.queue_order>r.queue_order)
    AND EXISTS (SELECT FROM public.bids b WHERE b.id=r.bid_id AND b.estimator_id=r.owner_id
      AND b.robot_way='beside' AND NOT coalesce(b.astra_end_only,false) AND NOT coalesce(b.robot_opt_out,false)
      AND b.bid_date_sent IS NULL AND b.outcome IS NULL AND b.working_board_archived_at IS NULL
      AND b.adopted_into_bid_id IS NULL AND b.twin_source_bid_id IS NULL
      AND public.astra_revision(b.id,b.estimator_id) IS NOT NULL)
    AND EXISTS (SELECT FROM public.users u WHERE u.id=actor AND u.archived_at IS NULL
      AND NOT u.is_digital_twin AND NOT u.read_only AND (u.role IN ('dev','estimator')
        OR (u.role IN ('assistant','controller','master_technician') AND EXISTS (
          SELECT FROM public.bids a WHERE a.estimator_id=actor AND a.twin_source_bid_id IS NULL
          AND a.outcome IS NULL AND a.bid_date_sent IS NULL AND a.working_board_archived_at IS NULL
          AND a.adopted_into_bid_id IS NULL))))
$$;
REVOKE ALL ON FUNCTION robot_review_private.can_clarify(public.astra_runs,uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION robot_review_private.clarify(bid uuid, ev uuid, args jsonb, sending boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  r public.astra_runs;
  me uuid:=auth.uid();
  msg text:=trim(args->>'prompt');
  label text:=args->>'sheet';
  request uuid;
BEGIN
  IF me IS NULL OR args->>'kind' IS DISTINCT FROM 'open' THEN RETURN NULL; END IF;
  SELECT * INTO r FROM public.astra_runs WHERE bid_id=bid ORDER BY queue_order DESC LIMIT 1 FOR UPDATE;
  IF NOT FOUND OR robot_review_private.can_clarify(r,me) IS NOT TRUE
    OR (ev IS NOT NULL AND ev<>r.event_id)
    OR public.astra_bid(bid,'question_plan',NULL,(args-'focus')::text) IS DISTINCT FROM 'true'::jsonb
    THEN RETURN NULL; END IF;
  IF sending THEN
    IF ev IS NULL OR coalesce(length(msg),0) NOT BETWEEN 1 AND 800 OR msg !~ '[^[:space:]]'
      OR coalesce(label,'') !~ '^[A-Z]{1,3}[.-]?[0-9]{1,4}([.-][0-9]{1,4}){0,3}[A-Z]?$'
      OR strpos(upper(r.result->>'question'),label)=0
      OR coalesce(args->>'request','') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      OR NOT EXISTS (SELECT FROM public.astra_seat() WHERE id=r.credential_id)
      THEN RETURN NULL; END IF;
    request:=(args->>'request')::uuid;
    IF NOT EXISTS (SELECT FROM robot_review_private.clarifications WHERE actor=me AND event_id=ev AND request_id=request) THEN
      IF EXISTS (SELECT FROM robot_review_private.clarifications WHERE actor=me AND event_id=ev
        AND (state='queued' OR (state='working' AND expires>clock_timestamp())))
        THEN RETURN NULL; END IF;
      INSERT INTO robot_review_private.clarifications(run_id,actor,event_id,request_id,sheet,prompt)
        VALUES(r.id,me,ev,request,label,msg);
    END IF;
  END IF;
  RETURN jsonb_build_object('event',r.event_id,'messages',coalesce((SELECT jsonb_agg(jsonb_build_object(
    'request',request_id,'sheet',sheet,'prompt',prompt,'reply',reply,
    'state',CASE WHEN state='working' AND expires<=clock_timestamp() THEN 'failed' ELSE state END)
    ORDER BY asked) FROM robot_review_private.clarifications WHERE actor=me AND event_id=r.event_id AND run_id=r.id),'[]'));
END $$;
REVOKE ALL ON FUNCTION robot_review_private.clarify(uuid,uuid,jsonb,boolean) FROM PUBLIC,anon,authenticated;

-- A fresh, tool-free model turn receives only the sheet set, shared question,
-- and this reader's own exchange. No bid book, saved answers or pricing.
CREATE OR REPLACE FUNCTION robot_review_private.clarification_round(cred uuid, cmd jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  c robot_review_private.clarifications;
  r public.astra_runs;
  op text:=cmd->>'op';
  stamp timestamptz:=clock_timestamp();
  body jsonb:=cmd->'result';
  status text:=body->>'verdict';
  receipt jsonb;
BEGIN
  IF op='claim' THEN
    UPDATE robot_review_private.clarifications SET state='failed' WHERE state='working' AND expires<=stamp;
    IF EXISTS (SELECT FROM robot_review_private.clarifications WHERE state='working')
      THEN RETURN '{"state":"busy"}'; END IF;
    IF cmd#>>'{result,clarify}' IS DISTINCT FROM '1' OR EXISTS (
      SELECT FROM public.astra_runs WHERE credential_id=cred AND state='queued') THEN RETURN NULL; END IF;
    SELECT x.* INTO c FROM robot_review_private.clarifications x JOIN public.astra_runs a ON a.id=x.run_id
      WHERE x.state='queued' AND a.credential_id=cred AND a.event_id=x.event_id
        AND robot_review_private.can_clarify(a,x.actor)
      ORDER BY x.asked LIMIT 1 FOR UPDATE OF x;
    IF NOT FOUND THEN RETURN NULL; END IF;
    SELECT * INTO r FROM public.astra_runs WHERE id=c.run_id FOR UPDATE;
    IF r.event_id<>c.event_id OR robot_review_private.can_clarify(r,c.actor) IS NOT TRUE THEN RETURN '{"state":"stale"}'; END IF;
    UPDATE robot_review_private.clarifications SET state='working',lease=gen_random_uuid(),expires=stamp+interval '3 minutes'
      WHERE id=c.id RETURNING * INTO c;
    RETURN jsonb_build_object('state','claimed','run',r.id,'event',r.event_id,'lease',c.lease,'digest',r.digest,
      'clarification',jsonb_build_object('question',r.result->>'question','sheet',c.sheet,'prompt',c.prompt,
        'previous',(SELECT jsonb_agg(t) FROM (SELECT sheet,prompt,reply FROM robot_review_private.clarifications
          WHERE event_id=c.event_id AND actor=c.actor AND reply IS NOT NULL AND run_id=r.id
          ORDER BY asked DESC LIMIT 4) t)));
  END IF;
  SELECT * INTO c FROM robot_review_private.clarifications WHERE lease=(cmd->>'lease')::uuid
    AND run_id=(cmd->>'run')::uuid AND event_id=(cmd->>'event')::uuid FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT * INTO r FROM public.astra_runs WHERE id=c.run_id AND event_id=c.event_id AND credential_id=cred FOR UPDATE;
  IF NOT FOUND OR robot_review_private.can_clarify(r,c.actor) IS NOT TRUE THEN RETURN '{"state":"stale"}'; END IF;
  receipt:=jsonb_build_object('state','saved','event',c.event_id);
  IF op='finish' AND c.reply IS NOT NULL THEN RETURN receipt; END IF;
  IF c.state<>'working' OR c.expires<=stamp THEN RETURN '{"state":"lost"}'; END IF;
  IF op='inputs' THEN RETURN jsonb_build_object('state','inputs','shadow',r.shadow_id,'names','[]'::jsonb);
  ELSIF op='pulse' THEN
    UPDATE robot_review_private.clarifications SET expires=stamp+interval '3 minutes' WHERE id=c.id;
    RETURN '{"state":"active"}';
  ELSIF op='fail' THEN
    UPDATE robot_review_private.clarifications SET state='failed' WHERE id=c.id;
    RETURN receipt;
  ELSIF op='finish' AND r.digest=cmd->>'digest' AND body->>'kind'='clarification'
    AND status IN ('explained','corrected','withdrawn','uncertain')
    AND jsonb_typeof(body->'reply')='string' AND length(trim(body->>'reply')) BETWEEN 1 AND 1600
    AND body->>'reply' ~ '[^[:space:]]' THEN
    UPDATE robot_review_private.clarifications SET state=status,reply=trim(body->>'reply') WHERE id=c.id;
    RETURN receipt;
  END IF;
  RETURN '{"state":"invalid"}';
END $$;
REVOKE ALL ON FUNCTION robot_review_private.clarification_round(uuid,jsonb) FROM PUBLIC,anon,authenticated;

DO $migration$
DECLARE
  worker text:=pg_get_functiondef('public.astra_round(uuid,jsonb)'::regprocedure);
  bid text:=pg_get_functiondef('public.astra_bid(uuid,text,uuid,text)'::regprocedure);
  claim text:=$s$SELECT * INTO r FROM public.astra_runs WHERE credential_id=p_cred AND state='queued'$s$;
  act text:=$s$SELECT * INTO r FROM public.astra_runs WHERE credential_id=p_cred AND id=(p_command->>'run')::uuid$s$;
  gate text:=$s$IF p_action='question_plan' THEN$s$;
BEGIN
  IF position('robot_review_private.clarification_round' IN worker)>0 AND position('robot_review_private.clarify(' IN bid)>0 THEN RETURN; END IF;
  IF position(claim IN worker)=0 OR position(act IN worker)=0 OR position(gate IN bid)=0
    OR position('public.astra_seat()' IN worker)=0 THEN RAISE EXCEPTION 'Check Astra seat and question guards'; END IF;
  FOR act IN SELECT unnest(ARRAY[claim,act]) LOOP
    worker:=replace(worker,act,$s$receipt:=robot_review_private.clarification_round(p_cred,p_command);
    IF receipt IS NOT NULL THEN RETURN receipt; END IF;
    $s$||act);
  END LOOP;
  EXECUTE worker;
  EXECUTE replace(bid,gate,$s$IF p_action IN ('clarifications','clarify') THEN
    IF p_answer IS NULL OR length(p_answer)>6500 OR NOT pg_catalog.pg_input_is_valid(p_answer,'jsonb') THEN RETURN NULL; END IF;
    RETURN robot_review_private.clarify(p_bid,p_event,p_answer::jsonb,p_action='clarify');
  END IF;
  $s$||gate);
END
$migration$;
SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
