SET lock_timeout = '3s';

-- Manual rounds on assigned plumbing bids. No mass conversion of blind bids, no scheduler.
ALTER TABLE public.astra_runs
 ADD COLUMN IF NOT EXISTS pickup_at timestamptz,
 ADD COLUMN IF NOT EXISTS completed_at timestamptz,
 ADD COLUMN IF NOT EXISTS front_ticket bigint,
 ADD COLUMN IF NOT EXISTS previous_ticket bigint;

-- Leave the company default and personal exclusions in force. The exception
-- requires a saved, explicitly Beside me, assigned plumbing bid. Pausing the seat must not invalidate a completed draft.
CREATE OR REPLACE FUNCTION public.robots_beside_refusal(p_bid_id uuid, p_user uuid)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_way text;
  v_out boolean;
  v_name text;
  v_raw text;
  v_set jsonb := '{}'::jsonb;
BEGIN
  SELECT b.robot_way, b.robot_opt_out, b.project_name INTO v_way, v_out, v_name FROM public.bids b WHERE b.id = p_bid_id;
  IF NOT FOUND THEN RETURN 'No such bid.'; END IF;
  IF COALESCE(v_out, false) THEN RETURN 'This bid is left to you, so no robot is on it.'; END IF;
  IF v_way IS DISTINCT FROM 'beside' THEN RETURN 'This bid is set Blind. Set it Beside me to check the robot''s fixtures.'; END IF;
  IF EXISTS (SELECT 1 FROM public.users u WHERE u.id = p_user AND u.is_digital_twin) THEN RETURN 'A robot does not check a robot.'; END IF;
  SELECT s.value_text INTO v_raw FROM public.app_settings s WHERE s.key = 'robots_beside_v1';
  BEGIN
    v_set := COALESCE(NULLIF(btrim(COALESCE(v_raw, '')), '')::jsonb, '{}'::jsonb);
  EXCEPTION WHEN others THEN
    v_set := '{}'::jsonb;
  END;
  IF jsonb_typeof(v_set) IS DISTINCT FROM 'object' THEN v_set := '{}'::jsonb; END IF;
  IF jsonb_typeof(v_set->'off') = 'array' AND (v_set->'off') ? p_user::text THEN RETURN 'Beside me is switched off for you.'; END IF;
  IF (v_set->'liveBids') IS DISTINCT FROM 'true'::jsonb AND COALESCE(v_name, '') !~* '^\s*zz\y'
     AND NOT EXISTS (
       SELECT FROM public.bids b JOIN public.service_types t ON t.id=b.service_type_id
       WHERE b.id=p_bid_id AND b.estimator_id=p_user AND lower(t.name)='plumbing'
         AND b.twin_source_bid_id IS NULL AND b.bid_date_sent IS NULL AND b.outcome IS NULL
         AND b.adopted_into_bid_id IS NULL AND b.working_board_archived_at IS NULL
         AND EXISTS (SELECT FROM public.twin_credentials c WHERE c.astra_only AND c.revoked_at IS NULL)
     ) THEN
    RETURN 'Check the Astra worker and make sure this is an open, unsent plumbing bid assigned to you.';
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.robots_beside_refusal(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.robots_beside_refusal(uuid,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.astra_revision(p_bid uuid, p_owner uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT md5(jsonb_build_array(b.plans_link, b.service_type_id, b.design_drawing_plan_date,
    b.priced_on_set_id, b.selected_bid_version_id, b.plan_pages,
    (SELECT jsonb_agg(jsonb_build_array(s.id,s.link,s.updated_at) ORDER BY s.id)
       FROM public.bid_plan_sets s WHERE s.bid_id=b.id))::text)
  FROM public.bids b JOIN public.users u ON u.id=b.estimator_id
    JOIN public.service_types t ON t.id=b.service_type_id
  WHERE b.id=p_bid AND u.id=p_owner AND u.archived_at IS NULL AND NOT u.read_only
    AND u.role IN ('dev','estimator','master_technician','controller','assistant')
    AND NOT u.is_digital_twin AND lower(t.name)='plumbing'
    AND b.twin_source_bid_id IS NULL
    AND b.bid_date_sent IS NULL AND b.outcome IS NULL AND b.adopted_into_bid_id IS NULL
    AND b.working_board_archived_at IS NULL AND nullif(trim(b.plans_link),'') IS NOT NULL
    AND b.plans_robot_readable IS NOT FALSE AND public.robots_beside_refusal(b.id,u.id) IS NULL;
$$;
REVOKE ALL ON FUNCTION public.astra_revision(uuid,uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.astra_bid(p_bid uuid, p_action text DEFAULT 'status',
  p_event uuid DEFAULT NULL, p_answer text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  b public.bids; c public.twin_credentials; r public.astra_runs; rev text; shell uuid;
  me uuid := auth.uid(); cur boolean; stamp timestamptz := clock_timestamp();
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
  rev := public.astra_revision(b.id,me);
  IF r.id IS NULL AND (c.id IS NULL OR rev IS NULL OR EXISTS
    (SELECT FROM public.twin_shadow_runs s WHERE s.reference_bid_id=b.id AND s.status <> 'void')) THEN RETURN NULL; END IF;
  IF r.id IS NOT NULL AND r.owner_id <> me AND (p_action <> 'request' OR p_event IS DISTINCT FROM r.event_id) THEN
    RETURN jsonb_build_object('state','reassigned','event',r.event_id,'enabled',c.id IS NOT NULL AND rev IS NOT NULL);
  END IF;
  cur := r.id IS NOT NULL AND public.astra_current(r);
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
  RETURN jsonb_build_object('event',r.event_id,'state',CASE
    WHEN r.id IS NULL THEN 'ready'
    WHEN r.state='approved' AND r.revision IS DISTINCT FROM rev THEN 'stale'
    WHEN r.state IN ('approved','cancelled') THEN r.state
    WHEN NOT cur THEN 'stale'
    WHEN r.state='running' AND r.expires_at<=stamp THEN 'held'
    ELSE r.state END,
    'enabled', c.id IS NOT NULL AND rev IS NOT NULL,
    'step',r.step,'updated',r.updated_at,
    'waitingSince',CASE WHEN r.state='queued' THEN r.enqueued_at END,
    'result',CASE WHEN r.owner_id=me AND ((cur AND r.state IN ('waiting','review'))
        OR (r.state='approved' AND rev=r.revision)) THEN r.result END);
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
    IF NOT FOUND THEN RETURN '{"state":"idle"}'; END IF;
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
      r.step, r.thread_id IS NOT NULL AS resumed, r.pickup_at, r.completed_at, r.event_id, r.front_ticket,
      coalesce(-r.front_ticket, public.astra_priority(r.thread_id,r.queue_order)) AS priority,
      CASE WHEN b.estimator_id IS DISTINCT FROM r.owner_id THEN 'reassigned'
           WHEN r.state='cancelled' THEN 'cancelled'
           WHEN r.state='approved' THEN CASE WHEN r.revision=public.astra_revision(r.bid_id,r.owner_id)
                                               THEN 'approved' ELSE 'stale' END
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
      q.updated_at, q.enqueued_at, q.resumed, q.place, q.pickup_at, q.completed_at, q.event_id, q.front_ticket
    FROM public.bids b LEFT JOIN ranked q ON q.bid_id=b.id
    WHERE b.twin_source_bid_id IS NULL
      AND (b.estimator_id=me OR (ops AND q.bid_id IS NOT NULL))
      AND (q.bid_id IS NOT NULL OR (available AND b.robot_way='beside' AND b.outcome IS NULL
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
      'id',id,'mine',coalesce(mine,false),'state',status,'step',CASE WHEN status IN ('running','held') THEN step END,
      'updated',updated_at,'position',place,'queuedAt',CASE WHEN status='queued' THEN enqueued_at END,
      'pickupAt',pickup_at,'completedAt',completed_at,
      'queueEvent',CASE WHEN mine AND status='queued' AND available THEN event_id END,
      'promoted',status='queued' AND front_ticket IS NOT NULL,
      'answered',coalesce(status='queued' AND resumed,false))
      ORDER BY CASE status WHEN 'running' THEN 0 WHEN 'queued' THEN 1 WHEN 'waiting' THEN 2 WHEN 'review' THEN 3
        WHEN 'ready' THEN 5 WHEN 'cancelled' THEN 6 WHEN 'approved' THEN 7 ELSE 4 END,place,updated_at DESC,id)
      FROM visible),'[]'::jsonb)
  ) INTO snapshot;
  IF NOT ops AND jsonb_array_length(snapshot->'rows')=0 THEN RETURN NULL; END IF;
  RETURN snapshot;
END;
$$;
REVOKE ALL ON FUNCTION public.astra_fleet() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.astra_fleet() TO authenticated;
