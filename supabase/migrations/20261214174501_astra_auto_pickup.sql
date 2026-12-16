SET lock_timeout = '3s';

-- Per seat. Replacing the worker never turns a new seat on by accident.
ALTER TABLE public.twin_credentials
 ADD COLUMN IF NOT EXISTS astra_auto boolean NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS astra_switch_version uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE public.astra_runs ADD COLUMN IF NOT EXISTS automatic boolean NOT NULL DEFAULT false,
 ALTER COLUMN owner_id DROP NOT NULL;
ALTER TABLE public.bids ADD COLUMN IF NOT EXISTS astra_end_only boolean NOT NULL DEFAULT false;

-- Ordinary dev-only credential policies and the existing writer fences also apply.
-- Serialize a switch with the next claim and reject stale tabs, even after a seat change.
CREATE OR REPLACE FUNCTION public.set_astra_pickup(p_enabled boolean,p_version uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF p_enabled IS NULL OR NOT EXISTS (SELECT FROM public.users u WHERE u.id=auth.uid()
    AND u.role='dev' AND NOT u.is_digital_twin AND NOT u.read_only AND u.archived_at IS NULL)
  THEN RAISE EXCEPTION 'Only an active developer can change Astra pickup.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('astra_round',0));
  UPDATE public.twin_credentials SET astra_auto=p_enabled,astra_switch_version=gen_random_uuid()
   WHERE astra_only AND revoked_at IS NULL AND astra_switch_version=p_version
     AND (NOT p_enabled OR stopped_at IS NULL);
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.set_astra_pickup(boolean,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_astra_pickup(boolean,uuid) TO authenticated;

-- A plan or robot-book revision is new work. Timing, display choice and a
-- developer toggling the worker are not. Bump the first value when counting rules change.
CREATE OR REPLACE FUNCTION public.astra_pickup_revision(p_bid uuid)
RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
 SELECT md5(jsonb_build_array('fixtures-v1',b.plans_link,b.service_type_id,b.design_drawing_plan_date,
    b.priced_on_set_id,b.selected_bid_version_id,b.plan_pages,
    (SELECT jsonb_agg(jsonb_build_array(s.id,s.link,s.updated_at) ORDER BY s.id)
       FROM public.bid_plan_sets s WHERE s.bid_id=b.id),
    (SELECT jsonb_agg(jsonb_build_array(v.id,f.id,f.name,e.total_price) ORDER BY v.id,f.id,e.total_price)
       FROM public.price_book_versions v JOIN public.price_book_entries e ON e.version_id=v.id
       JOIN public.fixture_types f ON f.id=e.fixture_type_id
       WHERE v.service_type_id=b.service_type_id AND v.is_robot AND v.bid_id IS NULL))::text)
 FROM public.bids b JOIN public.service_types t ON t.id=b.service_type_id
 WHERE b.id=p_bid AND lower(t.name)='plumbing' AND b.twin_source_bid_id IS NULL
   AND b.adopted_into_bid_id IS NULL AND b.working_board_archived_at IS NULL
   AND NOT coalesce(b.robot_opt_out,false) AND b.plans_robot_readable IS NOT FALSE
   AND nullif(trim(b.plans_link),'') IS NOT NULL;
$$;
REVOKE ALL ON FUNCTION public.astra_pickup_revision(uuid) FROM PUBLIC,anon,authenticated;

-- The Console's personal switch controls early access, never the worker.
CREATE OR REPLACE FUNCTION public.astra_training(p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
 SELECT EXISTS (SELECT FROM public.app_settings s WHERE s.key='robots_beside_v1' AND
   CASE WHEN nullif(trim(s.value_text),'') IS NULL THEN false
        WHEN pg_input_is_valid(s.value_text,'jsonb') THEN coalesce((s.value_text::jsonb->'off') ? p_user::text,false)
        ELSE true END);
$$;
REVOKE ALL ON FUNCTION public.astra_training(uuid) FROM PUBLIC,anon,authenticated;

-- Same calendar, age limits and ordering as shadowEligibility.ts, plus the Astra
-- revision and reservation checks. Manual requests and replies run first.
CREATE OR REPLACE FUNCTION public.astra_ready_ids()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT b.id FROM public.bids b
  LEFT JOIN LATERAL (SELECT r.* FROM public.astra_runs r WHERE r.bid_id=b.id
      ORDER BY r.queue_order DESC LIMIT 1) last_run ON true
  WHERE b.twin_source_bid_id IS NULL AND b.bid_date_sent IS NULL AND b.outcome IS NULL
    AND b.working_board_archived_at IS NULL AND b.adopted_into_bid_id IS NULL
    AND NOT coalesce(b.robot_opt_out,false)
    AND (b.estimator_id IS NULL OR EXISTS (SELECT FROM public.users u WHERE u.id=b.estimator_id
       AND NOT u.is_digital_twin AND NOT u.read_only AND u.archived_at IS NULL
       AND u.role IN ('dev','master_technician','controller','assistant','estimator')))
    AND coalesce(b.project_name,'') !~* '^\s*zz\y'
    AND (b.created_at IS NULL OR b.created_at>=now()-interval '720 hours' OR b.robot_requested_at IS NOT NULL)
    AND (b.bid_due_date IS NULL OR b.bid_due_date >= (now() AT TIME ZONE 'America/Chicago')::date-30)
    AND NOT EXISTS (SELECT FROM public.twin_shadow_runs s WHERE s.reference_bid_id=b.id AND s.status<>'void'
      AND NOT (last_run.automatic IS TRUE AND s.shadow_bid_id=last_run.shadow_id AND s.status='open'))
    AND (last_run.id IS NULL OR (last_run.automatic AND last_run.state IN ('held','review','approved','waiting')
       AND last_run.revision<>public.astra_pickup_revision(b.id)))
    AND public.astra_pickup_revision(b.id) IS NOT NULL;
$$;
REVOKE ALL ON FUNCTION public.astra_ready_ids() FROM PUBLIC,anon,authenticated;

-- Called only on an empty queue under the existing one-turn lock. The common
-- live-reference unique index also arbitrates races with the ordinary dispatcher.
CREATE OR REPLACE FUNCTION public.astra_take_ready(p_cred uuid)
RETURNS public.astra_runs LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  b public.bids; c public.twin_credentials; r public.astra_runs; shell uuid; rev text;
BEGIN
  SELECT * INTO c FROM public.astra_seat() WHERE id=p_cred AND astra_auto;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT src.* INTO b FROM public.bids src JOIN public.astra_ready_ids() a(id) ON a.id=src.id
    ORDER BY src.robot_requested_at NULLS LAST, src.bid_due_date NULLS LAST,src.created_at,src.id
    LIMIT 1 FOR UPDATE OF src SKIP LOCKED;
  IF NOT FOUND OR NOT EXISTS (SELECT FROM public.astra_ready_ids() a(id) WHERE a.id=b.id)
    THEN RETURN NULL; END IF;
  rev:=public.astra_pickup_revision(b.id);
  IF rev IS NULL THEN RETURN NULL; END IF;
  BEGIN
    SELECT * INTO r FROM public.astra_runs WHERE bid_id=b.id ORDER BY queue_order DESC LIMIT 1 FOR UPDATE;
    IF FOUND THEN
      IF NOT r.automatic OR r.revision=rev OR r.state NOT IN ('held','review','approved','waiting')
        THEN RETURN NULL; END IF;
      UPDATE public.twin_shadow_runs SET status='void' WHERE shadow_bid_id=r.shadow_id AND status='open';
      UPDATE public.astra_runs SET state='cancelled',lease=NULL,updated_at=clock_timestamp()
        WHERE id=r.id AND state<>'approved';
    END IF;
    INSERT INTO public.bids(project_name,address,customer_id,service_type_id,distance_from_office,
      plans_link,gc_builder_id,bid_due_date,twin_source_bid_id,created_by,estimator_id)
    VALUES ('ZZ Shadow ' || upper(b.project_name),b.address,b.customer_id,b.service_type_id,b.distance_from_office,
      b.plans_link,b.gc_builder_id,b.bid_due_date,b.id,c.twin_user_id,c.twin_user_id) RETURNING id INTO shell;
    INSERT INTO public.twin_shadow_runs(shadow_bid_id,reference_bid_id,twin_user_id,assisted_at)
      VALUES (shell,b.id,c.twin_user_id,clock_timestamp());
    INSERT INTO public.astra_runs(bid_id,shadow_id,owner_id,credential_id,revision,automatic)
      VALUES (b.id,shell,b.estimator_id,c.id,rev,true) RETURNING * INTO r;
  EXCEPTION WHEN unique_violation THEN
    IF EXISTS (SELECT FROM public.twin_shadow_runs WHERE reference_bid_id=b.id AND status<>'void')
      THEN RETURN NULL; END IF;
    RAISE;
  END;
  RETURN r;
END;
$$;
REVOKE ALL ON FUNCTION public.astra_take_ready(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.astra_current(r public.astra_runs)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (CASE WHEN r.automatic THEN public.astra_pickup_revision(r.bid_id)
    ELSE public.astra_revision(r.bid_id,r.owner_id) END) IS NOT DISTINCT FROM r.revision
    AND EXISTS (SELECT FROM public.twin_shadow_runs s JOIN public.bids b ON b.id=s.shadow_bid_id
      JOIN public.twin_credentials c ON c.twin_user_id=s.twin_user_id
      JOIN public.bids src ON src.id=s.reference_bid_id
      WHERE s.reference_bid_id=r.bid_id AND b.id=r.shadow_id AND s.status='open'
        AND b.twin_source_bid_id=src.id AND b.estimator_id=c.twin_user_id
        AND src.bid_date_sent IS NULL AND src.outcome IS NULL
        AND (r.owner_id IS NULL OR src.estimator_id=r.owner_id)
        AND c.id=r.credential_id AND c.astra_only AND c.revoked_at IS NULL
        AND b.plans_link=src.plans_link AND b.service_type_id=src.service_type_id);
$$;
REVOKE ALL ON FUNCTION public.astra_current(public.astra_runs) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.astra_bid(p_bid uuid, p_action text DEFAULT 'status',
  p_event uuid DEFAULT NULL, p_answer text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  b public.bids; c public.twin_credentials; r public.astra_runs; rev text; shell uuid;
  me uuid := auth.uid(); cur boolean; training boolean; mode text; auto boolean; stamp timestamptz := clock_timestamp();
BEGIN
  IF p_action IN ('front','undo_front') THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('astra_round', 0));
  END IF;
  IF p_action <> 'status' THEN
    PERFORM 1 FROM public.bids WHERE id=p_bid AND estimator_id=me FOR UPDATE;
  END IF;
  SELECT * INTO b FROM public.bids WHERE id=p_bid AND estimator_id=me AND twin_source_bid_id IS NULL;
  IF NOT FOUND OR NOT EXISTS (SELECT FROM public.users WHERE id=me AND NOT is_digital_twin
     AND role IN ('dev','estimator','master_technician','controller','assistant')
     AND archived_at IS NULL AND NOT read_only) THEN RETURN NULL; END IF;
  SELECT * INTO c FROM public.astra_seat();
  SELECT * INTO r FROM public.astra_runs WHERE bid_id=b.id ORDER BY queue_order DESC LIMIT 1 FOR UPDATE;
  auto:=coalesce(r.automatic,false) OR (r.id IS NULL AND c.astra_auto AND
    EXISTS (SELECT FROM public.astra_ready_ids() a(id) WHERE a.id=b.id));
  training:=public.astra_training(me);
  -- An unassigned pickup stays private. Bind it only to the actual assigned estimator.
  IF r.automatic AND r.owner_id IS NULL AND r.bid_id=b.id AND EXISTS (
      SELECT FROM public.bids WHERE id=b.id AND estimator_id=me) THEN
    UPDATE public.astra_runs SET owner_id=me WHERE id=r.id AND owner_id IS NULL RETURNING * INTO r;
  END IF;
  IF r.automatic AND r.owner_id=me AND b.bid_date_sent IS NOT NULL AND r.state IN ('review','approved','waiting')
      AND r.revision=public.astra_pickup_revision(b.id) THEN
    RETURN jsonb_build_object('state','review','event',r.event_id,'closed',true,'enabled',false,'result',r.result);
  END IF;
  IF auto AND p_action='visibility' AND p_event IS NOT DISTINCT FROM r.event_id
     AND (r.id IS NULL OR r.owner_id=me) AND p_answer IN ('beside','later','end')
     AND NOT training AND b.bid_date_sent IS NULL AND b.outcome IS NULL
     AND public.astra_pickup_revision(b.id) IS NOT NULL THEN
    UPDATE public.bids SET robot_way=CASE WHEN p_answer='beside' THEN 'beside' ELSE 'blind' END,
      astra_end_only=(p_answer='end') WHERE id=b.id AND estimator_id=me RETURNING * INTO b;
    IF p_answer='beside' AND public.robots_beside_refusal(b.id,me) IS NOT NULL
      THEN RAISE EXCEPTION 'Beside me is unavailable for this bid.'; END IF;
  END IF;
  mode:=CASE WHEN training THEN 'end' WHEN b.robot_way='beside' THEN 'beside'
    WHEN b.astra_end_only THEN 'end' ELSE 'later' END;
  rev := public.astra_revision(b.id,me);
  IF auto AND r.id IS NULL AND rev IS NULL THEN
    RETURN jsonb_build_object('state','ready','event',NULL,'enabled',false,'visibility',mode,'training',training);
  END IF;
  IF r.id IS NULL AND (c.id IS NULL OR rev IS NULL OR EXISTS
    (SELECT FROM public.twin_shadow_runs s WHERE s.reference_bid_id=b.id AND s.status <> 'void')) THEN RETURN NULL; END IF;
  IF r.id IS NOT NULL AND r.owner_id IS DISTINCT FROM me AND (p_action <> 'request' OR p_event IS DISTINCT FROM r.event_id) THEN
    RETURN jsonb_build_object('state','reassigned','event',r.event_id,'enabled',c.id IS NOT NULL AND rev IS NOT NULL);
  END IF;
  cur := r.id IS NOT NULL AND public.astra_current(r);
  -- No draft, reply, question, Counts approval or RFI can cross this gate.
  IF r.automatic AND (training OR mode<>'beside' OR rev IS NULL)
      AND (p_action IS DISTINCT FROM 'cancel' OR p_event IS DISTINCT FROM r.event_id) THEN
    RETURN jsonb_build_object('event',r.event_id,'state',CASE
       WHEN r.state='cancelled' THEN 'cancelled'
       WHEN r.state='approved' THEN 'approved'
       WHEN r.automatic AND r.state='held' AND r.step='plans' AND r.revision=public.astra_pickup_revision(b.id) THEN 'held'
       WHEN NOT cur THEN 'stale'
       WHEN r.state='running' AND r.expires_at<=stamp THEN 'held' ELSE r.state END,
       'enabled',false,'visibility',mode,'training',training,'step',r.step);
  END IF;
  IF p_action IN ('front','undo_front') AND p_event IS DISTINCT FROM r.event_id THEN
    RETURN jsonb_build_object('state','changed');
  END IF;
  IF p_event IS NOT DISTINCT FROM r.event_id THEN
    -- Rotate the queued event so a stale tab or a retried undo cannot change a later move.
    IF p_action IN ('front','undo_front') AND cur AND r.state='queued' AND r.owner_id=me
       AND r.credential_id=c.id THEN
      IF p_action='front' THEN
        UPDATE public.astra_runs SET previous_ticket=front_ticket,
          front_ticket=nextval(pg_get_serial_sequence('public.astra_runs','queue_order')),
          event_id=gen_random_uuid(),updated_at=stamp WHERE id=r.id RETURNING * INTO r;
      ELSIF r.front_ticket IS NOT NULL THEN
        UPDATE public.astra_runs SET front_ticket=previous_ticket,previous_ticket=NULL,
          event_id=gen_random_uuid(),updated_at=stamp WHERE id=r.id RETURNING * INTO r;
      END IF;
    ELSIF p_action='request' AND c.id IS NOT NULL AND rev IS NOT NULL
       AND (r.id IS NULL OR r.state IN ('approved','cancelled','held') OR NOT cur
            OR (r.state='running' AND r.expires_at <= stamp)) THEN
      IF r.id IS NOT NULL THEN
        UPDATE public.twin_shadow_runs SET status='void' WHERE shadow_bid_id=r.shadow_id AND status='open';
        UPDATE public.astra_runs SET state='cancelled', updated_at=stamp WHERE id=r.id AND state NOT IN ('approved','cancelled');
      END IF;
      IF EXISTS (SELECT FROM public.twin_shadow_runs WHERE reference_bid_id=b.id AND status <> 'void') THEN
        RAISE EXCEPTION 'A robot already holds this bid.';
      END IF;
      INSERT INTO public.bids(project_name,address,customer_id,service_type_id,distance_from_office,
        plans_link,gc_builder_id,bid_due_date,twin_source_bid_id,created_by,estimator_id)
        VALUES ('ZZ Shadow ' || upper(b.project_name),b.address,b.customer_id,b.service_type_id,b.distance_from_office,
          b.plans_link,b.gc_builder_id,b.bid_due_date,b.id,c.twin_user_id,c.twin_user_id) RETURNING id INTO shell;
      INSERT INTO public.twin_shadow_runs(shadow_bid_id,reference_bid_id,twin_user_id,assisted_at)
        VALUES (shell,b.id,c.twin_user_id,stamp);
      INSERT INTO public.astra_runs(bid_id,shadow_id,owner_id,credential_id,revision)
        VALUES (b.id,shell,me,c.id,rev) RETURNING * INTO r;
      cur := true;
    ELSIF p_action='answer' AND cur AND r.state='waiting' AND length(trim(p_answer)) BETWEEN 1 AND 2000 THEN
      UPDATE public.astra_runs SET state='queued', event_id=gen_random_uuid(), enqueued_at=stamp, front_ticket=NULL, previous_ticket=NULL, pickup_at=NULL, completed_at=NULL,
        queue_order=nextval(pg_get_serial_sequence('public.astra_runs','queue_order')),
        history=history || jsonb_build_array(jsonb_build_object('event',event_id,'question',result,
          'answer',trim(p_answer),'by',me,'at',stamp)), result=NULL, step=NULL, lease=NULL, updated_at=stamp
        WHERE id=r.id RETURNING * INTO r;
    ELSIF r.id IS NOT NULL AND ((p_action='approve' AND cur AND r.state='review')
       OR (p_action='cancel' AND r.state NOT IN ('approved','cancelled'))) THEN
      UPDATE public.twin_shadow_runs SET status='void' WHERE shadow_bid_id=r.shadow_id AND status='open';
      UPDATE public.astra_runs SET state=CASE WHEN p_action='approve' THEN 'approved' ELSE 'cancelled' END,
        updated_at=stamp, lease=NULL, expires_at=NULL WHERE id=r.id RETURNING * INTO r;
    END IF;
  END IF;
  RETURN jsonb_build_object('event',r.event_id,'visibility',CASE WHEN auto THEN mode END,'training',training,'state',CASE
    WHEN r.id IS NULL THEN 'ready'
    WHEN r.state='approved' AND r.revision IS DISTINCT FROM (CASE WHEN r.automatic THEN public.astra_pickup_revision(b.id) ELSE rev END) THEN 'stale'
    WHEN r.state IN ('approved','cancelled') THEN r.state
    WHEN r.automatic AND r.state='held' AND r.step='plans' AND r.revision=public.astra_pickup_revision(b.id) THEN 'held'
       WHEN NOT cur THEN 'stale'
    WHEN r.state='running' AND r.expires_at<=stamp THEN 'held'
    ELSE r.state END,
    'enabled', c.id IS NOT NULL AND rev IS NOT NULL,
    'step',r.step,'updated',r.updated_at,
    'waitingSince',CASE WHEN r.state='queued' THEN r.enqueued_at END,
    'result',CASE WHEN r.owner_id=me AND ((cur AND r.state IN ('waiting','review'))
        OR (r.state='approved' AND (CASE WHEN r.automatic THEN public.astra_pickup_revision(b.id) ELSE rev END)=r.revision)) THEN r.result END);
END;
$$;
REVOKE ALL ON FUNCTION public.astra_bid(uuid,text,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.astra_bid(uuid,text,uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.astra_round(p_cred uuid, p_command jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  op text := p_command->>'op'; r public.astra_runs; body jsonb := p_command->'result';
  receipt jsonb; stamp timestamptz; next_state text; book jsonb; line jsonb; rate numeric;
  rows jsonb := '[]'; line_count int; price_count int; price_version uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('astra_round', 0));
  IF NOT EXISTS (SELECT FROM public.astra_seat() WHERE id=p_cred) THEN
    RETURN '{"state":"stopped"}';
  END IF;
  stamp := clock_timestamp();
  IF op='claim' THEN
    UPDATE public.twin_credentials SET astra_checked_at=stamp WHERE id=p_cred;
    UPDATE public.astra_runs SET state='held', step='interrupted', updated_at=stamp
      WHERE credential_id=p_cred AND state='running' AND expires_at<=stamp;
    IF EXISTS (SELECT FROM public.astra_runs WHERE credential_id=p_cred AND state='running') THEN
      RETURN '{"state":"busy"}';
    END IF;
    SELECT * INTO r FROM public.astra_runs WHERE credential_id=p_cred AND state='queued'
      ORDER BY coalesce(-front_ticket, public.astra_priority(thread_id,queue_order)) LIMIT 1 FOR UPDATE;
    IF NOT FOUND THEN
      r:=public.astra_take_ready(p_cred);
      IF r.id IS NULL THEN RETURN '{"state":"idle"}'; END IF;
    END IF;
    IF NOT public.astra_current(r) THEN
      UPDATE public.astra_runs SET state='held',step='changed',updated_at=stamp WHERE id=r.id;
      RETURN '{"state":"stale"}';
    END IF;
    UPDATE public.astra_runs SET state='running',lease=gen_random_uuid(),expires_at=stamp+interval '3 minutes',
      step='fetching',pickup_at=stamp,updated_at=stamp WHERE id=r.id RETURNING * INTO r;
    RETURN jsonb_build_object('state','claimed','event',r.event_id,'lease',r.lease,'run',r.id,
      'thread',r.thread_id,'digest',r.digest,'history',r.history);
  END IF;
  SELECT * INTO r FROM public.astra_runs WHERE credential_id=p_cred AND id=(p_command->>'run')::uuid
    AND event_id=(p_command->>'event')::uuid AND lease=(p_command->>'lease')::uuid FOR UPDATE;
  IF NOT FOUND OR NOT public.astra_current(r) THEN RETURN '{"state":"stale"}'; END IF;
  receipt := jsonb_build_object('state','saved','event',r.event_id);
  IF op='finish' AND r.state IN ('review','waiting') THEN RETURN receipt; END IF;
  IF r.state<>'running' OR r.expires_at<=clock_timestamp() THEN RETURN '{"state":"lost"}'; END IF;
  IF op='inputs' THEN
    SELECT jsonb_agg(f.name ORDER BY e.sequence_order) INTO book
      FROM public.price_book_versions v JOIN public.price_book_entries e ON e.version_id=v.id
      JOIN public.fixture_types f ON f.id=e.fixture_type_id JOIN public.bids b ON b.service_type_id=v.service_type_id
      WHERE b.id=r.shadow_id AND v.is_robot AND v.bid_id IS NULL;
    RETURN jsonb_build_object('state','inputs','shadow',r.shadow_id,'names',coalesce(book,'[]'));
  ELSIF op='pulse' THEN
    IF coalesce(p_command->>'step','') NOT IN ('reading','checking','validating') THEN RETURN '{"state":"invalid"}'; END IF;
    UPDATE public.astra_runs SET expires_at=clock_timestamp()+interval '3 minutes',
      step=p_command->>'step',updated_at=stamp WHERE id=r.id;
    RETURN '{"state":"active"}';
  ELSIF op='fail' THEN
    -- A file outside the worker limit must not prevent an ordinary robot from trying.
    IF r.automatic AND p_command->>'reason'='plans' THEN
      UPDATE public.twin_shadow_runs SET status='void' WHERE shadow_bid_id=r.shadow_id AND status='open';
    END IF;
    UPDATE public.astra_runs SET state='held',expires_at=NULL,updated_at=stamp,
      step=CASE WHEN p_command->>'reason' IN ('login','plans','changed','model','invalid','timeout')
        THEN p_command->>'reason' ELSE 'interrupted' END WHERE id=r.id;
    RETURN receipt;
  ELSIF op IS DISTINCT FROM 'finish' THEN RETURN '{"state":"invalid"}'; END IF;

  IF (p_command->>'thread') IS NULL OR nullif(p_command->>'digest','') IS NULL
    OR (p_command->>'digest') !~ '^[a-f0-9]{64}$'
    OR (r.thread_id IS NOT NULL AND r.thread_id IS DISTINCT FROM (p_command->>'thread')::uuid)
    OR (r.digest IS NOT NULL AND r.digest IS DISTINCT FROM p_command->>'digest')
    OR body IS NULL OR length(body::text)>65536 THEN RETURN '{"state":"invalid"}'; END IF;
  IF body->>'kind'='question' AND length(trim(body->>'question')) BETWEEN 1 AND 1000 THEN
    next_state := 'waiting';
    body := jsonb_build_object('kind','question','question',body->>'question');
  ELSIF body->>'kind'='draft' AND jsonb_typeof(body->'lines')='array'
    AND jsonb_array_length(body->'lines') BETWEEN 1 AND 150 THEN
    next_state := 'review';
    -- Rates come from the current global robot book, never from the model.
    FOR line IN SELECT value FROM jsonb_array_elements(body->'lines') LOOP
      IF NOT coalesce((line->>'count') ~ '^[1-9][0-9]{0,4}$' AND (line->>'page') ~ '^[1-9][0-9]?$'
        AND length(trim(line->>'name')) BETWEEN 1 AND 200 AND length(trim(line->>'source')) BETWEEN 1 AND 400,false)
        THEN RETURN '{"state":"invalid"}'; END IF;
      line_count := (line->>'count')::int;
      SELECT count(*),min(e.total_price),min(v.id::text)::uuid INTO price_count,rate,price_version
        FROM public.price_book_versions v JOIN public.price_book_entries e ON e.version_id=v.id
        JOIN public.fixture_types f ON f.id=e.fixture_type_id JOIN public.bids b ON b.service_type_id=v.service_type_id
        WHERE b.id=r.shadow_id AND v.is_robot AND v.bid_id IS NULL AND f.name=line->>'name';
      IF price_count<>1 OR rate IS NULL OR rate<=0 THEN rate:=NULL; price_version:=NULL; END IF;
      rows := rows || jsonb_build_array(jsonb_build_object('name',line->>'name','count',line_count,
        'page',(line->>'page')::int,'source',line->>'source','rate',rate,'book',price_version,'amount',rate*line_count));
    END LOOP;
    body := jsonb_build_object('kind','draft','lines',rows,'assumptions',body->>'assumptions',
      'exclusions',body->>'exclusions','uncertainty',body->>'uncertainty');
  ELSE RETURN '{"state":"invalid"}'; END IF;
  UPDATE public.astra_runs SET state=next_state, completed_at=CASE WHEN next_state='review' THEN stamp END, step=NULL, result=body, thread_id=(p_command->>'thread')::uuid,
    digest=p_command->>'digest', updated_at=stamp, expires_at=NULL WHERE id=r.id;
  RETURN receipt;
END;
$$;
REVOKE ALL ON FUNCTION public.astra_round(uuid,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.astra_round(uuid,jsonb) TO service_role;

-- One snapshot. The shared totals are anonymous. Only the assigned person can
-- read a question or draft, and only via astra_bid. Devs see operational metadata.
CREATE OR REPLACE FUNCTION public.astra_fleet()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  me uuid := auth.uid(); ops boolean; seat public.twin_credentials;
  available boolean; stamp timestamptz := statement_timestamp(); snapshot jsonb;
BEGIN
  SELECT u.role='dev' INTO ops FROM public.users u
    WHERE u.id=me AND NOT u.is_digital_twin AND NOT u.read_only AND u.archived_at IS NULL
      AND u.role IN ('dev','estimator','master_technician','controller','assistant');
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT * INTO seat FROM public.twin_credentials WHERE astra_only AND revoked_at IS NULL;
  available := EXISTS (SELECT FROM public.astra_seat());
  WITH latest AS MATERIALIZED (
    SELECT DISTINCT ON (r.bid_id) r.bid_id, r.credential_id, r.updated_at, r.enqueued_at,
      r.automatic, r.step, r.thread_id IS NOT NULL AS resumed, r.pickup_at, r.completed_at, r.event_id, r.front_ticket,
      coalesce(-r.front_ticket, public.astra_priority(r.thread_id,r.queue_order)) AS priority,
      CASE WHEN r.owner_id IS NOT NULL AND b.estimator_id IS DISTINCT FROM r.owner_id THEN 'reassigned'
           WHEN r.state='cancelled' THEN 'cancelled'
           WHEN r.automatic AND b.bid_date_sent IS NOT NULL AND r.state IN ('approved','waiting','review')
             AND r.revision=public.astra_pickup_revision(r.bid_id) THEN 'review'
           WHEN r.state='approved' THEN CASE WHEN r.revision=(CASE WHEN r.automatic THEN public.astra_pickup_revision(r.bid_id)
             ELSE public.astra_revision(r.bid_id,r.owner_id) END)
                                               THEN 'approved' ELSE 'stale' END
           WHEN r.automatic AND r.state='held' AND r.step='plans' AND r.revision=public.astra_pickup_revision(b.id) THEN 'held'
           WHEN NOT public.astra_current(r) THEN 'stale'
           WHEN r.state='running' AND r.expires_at<=stamp THEN 'held'
           ELSE r.state END AS status,
      r.state='running' AND r.credential_id=seat.id AND r.expires_at>stamp AS occupied
    FROM public.astra_runs r JOIN public.bids b ON b.id=r.bid_id
    WHERE b.twin_source_bid_id IS NULL
    ORDER BY r.bid_id,r.queue_order DESC
  ), ranked AS (
    SELECT *, CASE WHEN status='queued' THEN row_number() OVER (PARTITION BY status ORDER BY priority) END AS place
    FROM latest
  ), visible AS (
    SELECT b.id, b.estimator_id=me AS mine, coalesce(q.status,'ready') AS status, q.step,
      coalesce(q.automatic,seat.astra_auto,false) AS automatic,
      (q.automatic AND b.bid_date_sent IS NULL AND (b.robot_way='blind' OR public.astra_training(b.estimator_id))) AS hidden,
      q.updated_at, q.enqueued_at, q.resumed, q.place, q.pickup_at, q.completed_at, q.event_id, q.front_ticket
    FROM public.bids b LEFT JOIN ranked q ON q.bid_id=b.id
    WHERE b.twin_source_bid_id IS NULL
      AND (b.estimator_id=me OR (ops AND q.bid_id IS NOT NULL))
      AND (q.bid_id IS NOT NULL OR (available AND seat.astra_auto AND b.id IN (SELECT public.astra_ready_ids()))
        OR (available AND b.robot_way='beside' AND b.outcome IS NULL
        AND b.bid_date_sent IS NULL AND b.working_board_archived_at IS NULL
        AND NOT EXISTS (SELECT FROM public.twin_shadow_runs s WHERE s.reference_bid_id=b.id AND s.status <> 'void')
        AND public.astra_revision(b.id,me) IS NOT NULL))
  )
  SELECT jsonb_build_object(
    'asOf',stamp, 'checkedAt',seat.astra_checked_at,
    'checker',CASE WHEN seat.id IS NULL THEN 'missing' WHEN seat.stopped_at IS NOT NULL THEN 'stopped'
                   WHEN NOT available THEN 'unavailable' ELSE 'enabled' END,
    'busy',EXISTS (SELECT FROM latest WHERE occupied),
    'queued',(SELECT count(*) FROM latest WHERE status='queued'),
    'blocked',(SELECT count(*) FROM latest WHERE status='waiting'),
    'review',(SELECT count(*) FROM latest WHERE status='review'),
    'recovery',(SELECT count(*) FROM latest WHERE status IN ('stale','reassigned','held')),
    'rows',coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id',id,'mine',coalesce(mine,false),'state',status,'hidden',coalesce(hidden,false),'automatic',coalesce(automatic,false),'step',CASE WHEN status IN ('running','held') THEN step END,
      'updated',updated_at,'position',place,'queuedAt',CASE WHEN status='queued' THEN enqueued_at END,
      'pickupAt',pickup_at,'completedAt',completed_at,
      'queueEvent',CASE WHEN mine AND status='queued' AND available THEN event_id END,
      'promoted',status='queued' AND front_ticket IS NOT NULL,
      'answered',coalesce(status='queued' AND resumed,false))
      ORDER BY CASE status WHEN 'running' THEN 0 WHEN 'queued' THEN 1 WHEN 'waiting' THEN 2 WHEN 'review' THEN 3
        WHEN 'ready' THEN 5 WHEN 'cancelled' THEN 6 WHEN 'approved' THEN 7 ELSE 4 END,place,updated_at DESC,id)
      FROM visible),'[]'::jsonb)
  ) INTO snapshot;
  IF ops AND seat.id IS NOT NULL THEN
    snapshot:=snapshot || jsonb_build_object('pickup',jsonb_build_object(
      'enabled',seat.astra_auto,'version',seat.astra_switch_version,
      'ready',(SELECT count(*) FROM public.astra_ready_ids())));
  END IF;
  IF NOT ops AND jsonb_array_length(snapshot->'rows')=0 THEN RETURN NULL; END IF;
  RETURN snapshot;
END;
$$;
REVOKE ALL ON FUNCTION public.astra_fleet() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.astra_fleet() TO authenticated;
