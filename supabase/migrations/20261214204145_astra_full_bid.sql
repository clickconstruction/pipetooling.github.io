SET lock_timeout = '3s';

-- Lock only complete plumbing estimates. Prices and extensions stay private to
-- the estimator through astra_bid. Fleet snapshots carry only completion flags.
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
      AND NOT (last_run.automatic IS TRUE AND s.shadow_bid_id=last_run.shadow_id AND s.status IN ('open','locked')))
    AND (last_run.id IS NULL OR (last_run.automatic AND last_run.state IN ('held','review','approved','waiting')
       AND (last_run.revision<>public.astra_pickup_revision(b.id)
         OR (last_run.state IN ('review','approved') AND last_run.result ? 'estimate'
             AND (last_run.result#>>'{estimate,miles}')::numeric IS DISTINCT FROM (CASE WHEN trim(b.distance_from_office::text) ~ '^[0-9]+([.][0-9]+)?$' THEN b.distance_from_office::numeric END))
         OR (last_run.state='held' AND last_run.step='plans'
             AND last_run.thread_id IS NULL AND last_run.result IS NULL AND last_run.history='[]'::jsonb
             AND last_run.updated_at <= now()-interval '10 minutes'
             AND NOT EXISTS (SELECT FROM public.astra_runs prior
                WHERE prior.bid_id=b.id AND prior.revision=last_run.revision AND prior.id<>last_run.id)))))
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
      -- Recheck the full rule under the run lock, including the one permitted preflight retry.
      IF NOT r.automatic OR r.state NOT IN ('held','review','approved','waiting')
         OR NOT EXISTS (SELECT FROM public.astra_ready_ids() a(id) WHERE a.id=b.id)
        THEN RETURN NULL; END IF;
      UPDATE public.twin_shadow_runs SET status='void' WHERE shadow_bid_id=r.shadow_id AND status IN ('open','locked');
      UPDATE public.astra_runs SET state='cancelled',lease=NULL,updated_at=clock_timestamp()
        WHERE id=r.id AND state<>'approved';
    END IF;
    INSERT INTO public.bids(project_name,address,customer_id,service_type_id,distance_from_office,
      plans_link,gc_builder_id,bid_due_date,twin_source_bid_id,created_by,estimator_id)
    VALUES ('ZZ Shadow ' || upper(b.project_name),b.address,b.customer_id,b.service_type_id,(CASE WHEN trim(b.distance_from_office::text) ~ '^[0-9]+([.][0-9]+)?$' THEN b.distance_from_office::numeric END),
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
      WHERE s.reference_bid_id=r.bid_id AND b.id=r.shadow_id AND (s.status='open' OR
          (s.status='locked' AND r.state IN ('review','approved') AND r.result ? 'estimate'
            AND s.locked_total=(r.result#>>'{estimate,total}')::numeric
            AND (r.result#>>'{estimate,miles}')::numeric=(CASE WHEN trim(src.distance_from_office::text) ~ '^[0-9]+([.][0-9]+)?$' THEN src.distance_from_office::numeric END)))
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
  IF (r.automatic OR r.result ? 'estimate') AND r.owner_id=me AND b.bid_date_sent IS NOT NULL AND r.state IN ('review','approved','waiting')
      AND (r.revision=public.astra_pickup_revision(b.id) OR (r.result ? 'estimate' AND EXISTS
       (SELECT FROM public.twin_shadow_runs s WHERE s.shadow_bid_id=r.shadow_id AND s.status IN ('scored','locked')))) THEN
    RETURN jsonb_build_object('state','review','event',r.event_id,'closed',true,'enabled',false,'result',r.result-'counts');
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
        UPDATE public.twin_shadow_runs SET status='void' WHERE shadow_bid_id=r.shadow_id AND status IN ('open','locked');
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
        history=history || jsonb_build_array(jsonb_build_object('event',event_id,'question',result-'counts',
          'answer',trim(p_answer),'by',me,'at',stamp)), result=result->'counts', step=CASE WHEN result ? 'counts' THEN 'takeoff' END, lease=NULL, updated_at=stamp
        WHERE id=r.id RETURNING * INTO r;
    ELSIF r.id IS NOT NULL AND ((p_action='approve' AND cur AND r.state='review')
       OR (p_action='cancel' AND r.state NOT IN ('approved','cancelled'))) THEN
      -- Approval retains the sealed comparison. A cancellation releases the reservation.
      UPDATE public.twin_shadow_runs SET status='void' WHERE shadow_bid_id=r.shadow_id
        AND (status='open' OR (status='locked' AND p_action='cancel'));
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
        OR (r.state='approved' AND (CASE WHEN r.automatic THEN public.astra_pickup_revision(b.id) ELSE rev END)=r.revision)) THEN r.result-'counts' END);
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
  full_worker boolean := coalesce(p_command->>'step'='takeoff',false);
  entry_id uuid; count_id uuid; takeoff boolean; original jsonb; amounts jsonb:='[]'; matched int[]:='{}';
  section text; item text; entry text; idx int; qty numeric; subtotal numeric:=0; amount numeric;
  miles numeric; days int; travel numeric; hours numeric:=0; crew int; sheet_count int; i int;
  travel_name constant text:='Travel & Rentals (per mile from office)';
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
    IF NOT FOUND AND full_worker AND EXISTS (SELECT FROM public.astra_seat() WHERE id=p_cred AND astra_auto) THEN
      -- Existing automatic drafts keep their own plan digest, event, count choices and thread.
      SELECT a.* INTO r FROM public.astra_runs a JOIN public.bids b ON b.id=a.bid_id
        WHERE a.credential_id=p_cred AND a.automatic AND a.state='review'
          AND a.result->>'kind'='draft' AND NOT (a.result ? 'estimate')
          AND a.thread_id IS NOT NULL AND public.astra_current(a)
          AND NOT EXISTS (SELECT FROM public.astra_runs newer WHERE newer.bid_id=a.bid_id AND newer.queue_order>a.queue_order)
        ORDER BY b.robot_requested_at NULLS LAST,b.bid_due_date NULLS LAST,a.queue_order
        LIMIT 1 FOR UPDATE OF a SKIP LOCKED;
    END IF;
    IF r.id IS NULL THEN
      r:=public.astra_take_ready(p_cred);
      IF r.id IS NULL THEN RETURN '{"state":"idle"}'; END IF;
    END IF;
    IF NOT public.astra_current(r) THEN
      UPDATE public.astra_runs SET state='held',step='changed',updated_at=stamp WHERE id=r.id;
      RETURN '{"state":"stale"}';
    END IF;
    UPDATE public.astra_runs SET state='running',lease=gen_random_uuid(),expires_at=stamp+interval '3 minutes',
      step='fetching',pickup_at=stamp,completed_at=NULL,updated_at=stamp WHERE id=r.id RETURNING * INTO r;
    RETURN jsonb_build_object('state','claimed','event',r.event_id,'lease',r.lease,'run',r.id,
      'thread',r.thread_id,'digest',r.digest,'history',r.history,
      'full',full_worker,'counts',CASE WHEN r.result->>'kind'='draft' THEN r.result END);
  END IF;
  SELECT * INTO r FROM public.astra_runs WHERE credential_id=p_cred AND id=(p_command->>'run')::uuid
    AND event_id=(p_command->>'event')::uuid AND lease=(p_command->>'lease')::uuid FOR UPDATE;
  IF NOT FOUND OR NOT public.astra_current(r) THEN RETURN '{"state":"stale"}'; END IF;
  receipt := jsonb_build_object('state','saved','event',r.event_id);
  IF op='finish' AND r.state IN ('review','waiting','queued') THEN RETURN receipt; END IF;
  IF r.state<>'running' OR r.expires_at<=clock_timestamp() THEN RETURN '{"state":"lost"}'; END IF;
  takeoff := coalesce(r.result->>'kind'='draft' AND NOT (r.result ? 'estimate'),false);
  IF op='inputs' THEN
    SELECT jsonb_agg(f.name ORDER BY e.sequence_order) INTO book
      FROM public.price_book_versions v JOIN public.price_book_entries e ON e.version_id=v.id
      JOIN public.fixture_types f ON f.id=e.fixture_type_id JOIN public.bids b ON b.service_type_id=v.service_type_id
      WHERE b.id=r.shadow_id AND v.is_robot AND v.bid_id IS NULL;
    IF takeoff THEN
      -- The existing plan bridge only forwards this field alongside the single leased PDF.
      SELECT jsonb_build_object('entries',book,'miles',(CASE WHEN trim(b.distance_from_office::text) ~ '^[0-9]+([.][0-9]+)?$' THEN b.distance_from_office::numeric END),
        'labor',(SELECT jsonb_object_agg(f.name,e.rough_in_hrs+e.top_out_hrs+e.trim_set_hrs)
          FROM public.labor_book_versions v JOIN public.labor_book_entries e ON e.version_id=v.id
          JOIN public.fixture_types f ON f.id=e.fixture_type_id
          WHERE v.is_robot AND v.archived_at IS NULL AND v.service_type_id=b.service_type_id))
      INTO book FROM public.bids b WHERE b.id=r.bid_id;
    END IF;
    RETURN jsonb_build_object('state','inputs','shadow',r.shadow_id,'names',coalesce(book,'[]'));
  ELSIF op='pulse' THEN
    IF coalesce(p_command->>'step','') NOT IN ('reading','checking','validating','takeoff','pricing') THEN RETURN '{"state":"invalid"}'; END IF;
    UPDATE public.astra_runs SET expires_at=clock_timestamp()+interval '3 minutes',
      step=p_command->>'step',updated_at=stamp WHERE id=r.id;
    RETURN '{"state":"active"}';
  ELSIF op='fail' THEN
    -- A file outside the worker limit must not prevent an ordinary robot from trying.
    IF NOT takeoff AND r.automatic AND p_command->>'reason'='plans' THEN
      UPDATE public.twin_shadow_runs SET status='void' WHERE shadow_bid_id=r.shadow_id AND status='open';
    END IF;
    UPDATE public.astra_runs SET state='held',expires_at=NULL,updated_at=stamp,
      step=CASE WHEN p_command->>'reason' IN ('login','plans','changed','model','invalid','timeout','pricing')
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
    body := jsonb_build_object('kind','question','question',body->>'question')
      || CASE WHEN takeoff THEN jsonb_build_object('counts',r.result) ELSE '{}'::jsonb END;
  ELSIF takeoff THEN
    -- A second pass can neither replace the counts nor name a price. Resolve
    -- exact book labels and recompute every extension inside the claim transaction.
    IF body->>'kind' IS DISTINCT FROM 'estimate'
       OR jsonb_typeof(body->'items') IS DISTINCT FROM 'array'
       OR jsonb_typeof(body->'sheets') IS DISTINCT FROM 'array'
       OR NOT coalesce((body->>'pages') ~ '^([1-9]|1[0-6])$'
           AND (body->>'crew') ~ '^([1-9]|1[0-9]|20)$'
           AND (body->>'scheduledDays') ~ '^[0-9]{1,3}$'
           AND length(trim(body->>'basis')) BETWEEN 1 AND 1200,false)
      THEN RETURN '{"state":"invalid"}'; END IF;
    crew:=(body->>'crew')::int;
    sheet_count:=(body->>'pages')::int;
    IF jsonb_array_length(body->'sheets')<>sheet_count OR jsonb_array_length(body->'items') NOT BETWEEN 1 AND 200
      OR EXISTS (SELECT FROM jsonb_array_elements(body->'sheets') x
                 WHERE jsonb_typeof(x)<>'string' OR length(trim(x#>>'{}')) NOT BETWEEN 1 AND 350)
      THEN RETURN '{"state":"invalid"}'; END IF;
    SELECT (CASE WHEN trim(b.distance_from_office::text) ~ '^[0-9]+([.][0-9]+)?$' THEN b.distance_from_office::numeric END) INTO miles FROM public.bids b WHERE b.id=r.bid_id
      AND b.bid_date_sent IS NULL AND b.outcome IS NULL AND NOT coalesce(b.robot_opt_out,false)
      FOR UPDATE;
    IF NOT FOUND OR NOT public.astra_current(r) OR miles IS NULL OR miles NOT BETWEEN 0 AND 5000 OR miles<>round(miles,2)
        OR miles IS DISTINCT FROM (body->>'miles')::numeric THEN RETURN '{"state":"stale"}'; END IF;
    rows:=r.result->'lines';
    FOR line IN SELECT value FROM jsonb_array_elements(body->'items') LOOP
      section:=line->>'section'; entry:=line->>'entry'; item:=trim(line->>'item');
      IF NOT coalesce(section IN ('fixture','pipe','fitting','equipment','demolition','other')
         AND length(item) BETWEEN 1 AND 200 AND length(trim(line->>'source')) BETWEEN 1 AND 400
         AND (line->>'ref') ~ '^[0-9]{1,3}$' AND (line->>'page') ~ '^[0-9]{1,2}$'
         AND (line->>'qty') ~ '^[0-9]{1,5}(\.[0-9]{1,2})?$'
         AND (line->>'hours') ~ '^[0-9]{1,5}(\.[0-9]{1,2})?$'
         AND (line->>'match') IN ('direct','proxy')
         AND (line->>'method') IN ('counted','measured','modeled','allowance')
         AND entry<>travel_name AND length(entry) BETWEEN 1 AND 200,false)
        THEN RETURN '{"state":"invalid"}'; END IF;
      idx:=(line->>'ref')::int; qty:=(line->>'qty')::numeric;
      i:=(line->>'page')::int;
      IF i NOT BETWEEN 1 AND sheet_count OR qty<=0 OR (entry NOT LIKE 'ft of %' AND qty<>trunc(qty))
        OR (section='fixture')<>(idx>0)
        OR (idx=0 AND entry LIKE 'ft of %' AND line->>'method'='counted')
        OR EXISTS (SELECT FROM jsonb_array_elements(amounts) a WHERE idx=0 AND a->>'ref'='0'
          AND lower(a->>'item')=lower(item) AND (a->>'page')::integer=i
          AND a->>'entry'=entry AND a->>'source'=line->>'source') THEN RETURN '{"state":"invalid"}'; END IF;
      IF idx>0 THEN
        original:=rows->(idx-1);
        IF original IS NULL OR idx=ANY(matched) OR (original->>'count')::numeric<>qty
          OR (original->>'page')::integer<>i OR entry LIKE 'ft of %' THEN RETURN '{"state":"invalid"}'; END IF;
        matched:=array_append(matched,idx);
        item:=original->>'name';
      END IF;
      SELECT count(*),min(e.total_price),min(v.id::text)::uuid,min(e.id::text)::uuid INTO price_count,rate,price_version,entry_id
        FROM public.price_book_versions v JOIN public.price_book_entries e ON e.version_id=v.id
        JOIN public.fixture_types f ON f.id=e.fixture_type_id JOIN public.bids b ON b.service_type_id=v.service_type_id
        WHERE b.id=r.shadow_id AND v.is_robot AND v.bid_id IS NULL AND f.name=entry;
      IF price_count<>1 OR rate IS NULL OR rate NOT BETWEEN 0.01 AND 10000000 THEN RETURN '{"state":"invalid"}'; END IF;
      amount:=round(qty*rate,2);
      IF idx>0 THEN
        rows:=jsonb_set(rows,ARRAY[(idx-1)::text],original||jsonb_build_object('book',price_version,'rate',rate,'amount',amount));
      END IF;
      subtotal:=subtotal+amount;
      hours:=hours+(line->>'hours')::numeric;
      amounts:=amounts||jsonb_build_array(jsonb_build_object('section',section,'item',item,'ref',idx,
        'qty',qty,'unit',CASE WHEN entry LIKE 'ft of %' THEN 'ft' ELSE 'ea' END,'entry',entry,
        'page',i,'source',line->>'source','method',line->>'method','match',line->>'match',
        'hours',(line->>'hours')::numeric,'rate',rate,'amount',amount,'book',price_version,'entryId',entry_id));
    END LOOP;
    IF cardinality(matched)<>jsonb_array_length(rows) OR subtotal<=0 OR hours<=0
        OR (jsonb_array_length(amounts)=cardinality(matched) AND nullif(trim(body->>'noExtras'),'') IS NULL)
      THEN RETURN '{"state":"invalid"}'; END IF;
    days:=coalesce(nullif((body->>'scheduledDays')::int,0),ceil(hours/(8*crew))::int);
    SELECT count(*),min(e.total_price),min(v.id::text)::uuid,min(e.id::text)::uuid INTO price_count,rate,price_version,entry_id
      FROM public.price_book_versions v JOIN public.price_book_entries e ON e.version_id=v.id
      JOIN public.fixture_types f ON f.id=e.fixture_type_id JOIN public.bids b ON b.service_type_id=v.service_type_id
      WHERE b.id=r.shadow_id AND v.is_robot AND v.bid_id IS NULL AND f.name=travel_name;
    IF days NOT BETWEEN 1 AND 999 OR price_count<>1 OR rate IS NULL OR rate NOT BETWEEN 0.01 AND 10000
      THEN RETURN '{"state":"invalid"}'; END IF;
    travel:=round(rate*miles*days,2);
    -- Mirror the priced lines on this robot's own sealed copy so the ordinary
    -- audit can compare rows after send. Never overwrite a populated worksheet.
    IF EXISTS (SELECT FROM public.bids_count_rows x WHERE x.bid_id=r.shadow_id)
      THEN RETURN '{"state":"invalid"}'; END IF;
    i:=0;
    FOR line IN SELECT value FROM jsonb_array_elements(amounts ||
      CASE WHEN miles>0 THEN jsonb_build_array(jsonb_build_object('item',travel_name,'qty',round(miles*days,2),
        'unit','ea','section','travel','entryId',entry_id,'book',price_version,'rate',rate)) ELSE '[]'::jsonb END)
    LOOP
      i:=i+1;
      INSERT INTO public.bids_count_rows(bid_id,fixture,count,unit,page,group_tag,sequence_order)
        VALUES(r.shadow_id,line->>'item',(line->>'qty')::numeric,line->>'unit',line->>'page',line->>'section',i)
        RETURNING id INTO count_id;
      INSERT INTO public.bid_pricing_assignments(bid_id,count_row_id,price_book_entry_id,
        price_book_version_id,unit_price_override,is_fixed_price)
        VALUES(r.shadow_id,count_id,(line->>'entryId')::uuid,(line->>'book')::uuid,(line->>'rate')::numeric,false);
    END LOOP;
    body:=r.result||jsonb_build_object('lines',rows,'estimate',jsonb_build_object(
      'items',amounts,'sheets',body->'sheets','basis',body->>'basis','noExtras',body->>'noExtras',
      'assumptions',body->>'assumptions','exclusions',body->>'exclusions','uncertainty',body->>'uncertainty',
      'building',subtotal,'hours',hours,'crew',crew,'days',days,'scheduled',(body->>'scheduledDays')::int>0,
      'miles',miles,'travelRate',rate,'travel',travel,'total',subtotal+travel,'sealedAt',stamp));
    UPDATE public.twin_shadow_runs SET status='locked',locked_total=subtotal+travel,locked_at=stamp
      WHERE shadow_bid_id=r.shadow_id AND reference_bid_id=r.bid_id AND status='open';
    IF NOT FOUND THEN RAISE EXCEPTION 'Astra reservation changed during pricing'; END IF;
    next_state:='review';

  ELSIF body->>'kind'='draft' AND jsonb_typeof(body->'lines')='array'
    AND jsonb_array_length(body->'lines') BETWEEN 1 AND 150 THEN
    next_state := CASE WHEN full_worker THEN 'queued' ELSE 'review' END;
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
  UPDATE public.astra_runs SET state=next_state,
    enqueued_at=CASE WHEN next_state='queued' THEN stamp ELSE enqueued_at END,
    front_ticket=NULL,previous_ticket=NULL,
    completed_at=CASE WHEN next_state='review' THEN stamp END, step=CASE WHEN next_state='queued' OR (takeoff AND next_state='waiting') THEN 'takeoff' END, result=body, thread_id=(p_command->>'thread')::uuid,
    digest=p_command->>'digest', updated_at=stamp, expires_at=NULL WHERE id=r.id;
  RETURN receipt;
END;
$$;
REVOKE ALL ON FUNCTION public.astra_round(uuid,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.astra_round(uuid,jsonb) TO service_role;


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
      r.automatic, (r.result ? 'estimate') AS priced, r.step, (r.thread_id IS NOT NULL AND r.step IS DISTINCT FROM 'takeoff') AS resumed, r.pickup_at, r.completed_at, r.event_id, r.front_ticket,
      coalesce(-r.front_ticket, public.astra_priority(r.thread_id,r.queue_order)) AS priority,
      CASE WHEN r.owner_id IS NOT NULL AND b.estimator_id IS DISTINCT FROM r.owner_id THEN 'reassigned'
           WHEN r.state='cancelled' THEN 'cancelled'
           WHEN (r.automatic OR r.result ? 'estimate') AND b.bid_date_sent IS NOT NULL AND r.state IN ('approved','waiting','review')
             AND (r.revision=public.astra_pickup_revision(r.bid_id) OR (r.result ? 'estimate' AND EXISTS
               (SELECT FROM public.twin_shadow_runs s WHERE s.shadow_bid_id=r.shadow_id AND s.status IN ('scored','locked')))) THEN 'review'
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
      q.priced, q.updated_at, q.enqueued_at, q.resumed, q.place, q.pickup_at, q.completed_at, q.event_id, q.front_ticket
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
      'id',id,'mine',coalesce(mine,false),'state',status,'hidden',coalesce(hidden,false),'automatic',coalesce(automatic,false),'priced',coalesce(priced,false),'step',CASE WHEN status IN ('running','held','queued','waiting') THEN step END,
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

CREATE OR REPLACE FUNCTION public.score_locked_shadows(p_reference_bid_id uuid DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r record;
  v_ref_value numeric;
  v_kind text;
  v_delta numeric;
  v_teacher_id uuid;
  v_teacher_name text;
  v_teacher_standard boolean;
  v_teacher_label text;
  v_line text;
  v_scored integer := 0;
  v_pull_id uuid;
  v_fx jsonb;
  v_fx_line text;
  v_fx_version uuid;
BEGIN
  FOR r IN
    SELECT s.id, s.shadow_bid_id, s.reference_bid_id, s.axis, s.locked_total, s.twin_user_id,
           b.bid_number, b.project_name, b.bid_value, b.bid_date_sent,
           b.estimator_id, b.bid_date_sent_attested_by, b.created_by,
           be.value AS best_effort_value, be.recorded_by AS best_effort_by,
           COALESCE((
             SELECT sum((g.value->>'amount')::numeric)
               FROM jsonb_each(COALESCE(b.cover_letter_alt_texts->'groups', '{}'::jsonb)) AS g
              WHERE jsonb_typeof(b.cover_letter_alt_texts->'groups') = 'object'
                AND COALESCE(g.value->>'offered', 'true') <> 'false'
                AND (g.value->>'amount') ~ '^[0-9]+(\.[0-9]+)?$'
                AND (g.value->>'amount')::numeric > 0
           ), 0) AS alt_add_ons
      FROM public.twin_shadow_runs s
      JOIN public.bids b ON b.id = s.reference_bid_id
      LEFT JOIN public.bid_best_efforts be ON be.bid_id = b.id
     WHERE s.status = 'locked'
       -- A recorded best effort alone must not open an Astra training comparison.
       AND (b.bid_date_sent IS NOT NULL OR NOT EXISTS
          (SELECT FROM public.astra_runs ar WHERE ar.shadow_id=s.shadow_bid_id))
       AND (p_reference_bid_id IS NULL OR s.reference_bid_id = p_reference_bid_id)
       AND (
         be.value IS NOT NULL
         OR (b.bid_date_sent IS NOT NULL AND b.bid_value IS NOT NULL AND b.bid_value > 0)
       )
     ORDER BY s.locked_at NULLS LAST, s.created_at
  LOOP
    -- The blind human number when one was recorded; the sent value otherwise —
    -- the WHOLE bid (v2.4199): the base plus every offered alternate's stamped add-on
    -- (cover_letter_alt_texts.groups[*].amount where offered is not false). Mirrors
    -- supabase/functions/_shared/referenceWhole.ts.
    v_kind := CASE WHEN r.best_effort_value IS NOT NULL THEN 'best_effort' ELSE 'sent' END;
    v_ref_value := COALESCE(r.best_effort_value, r.bid_value + r.alt_add_ons);
    -- Mirrors twin-mcp score_shadows: round((locked - human) / human * 100, 1).
    v_delta := round(((r.locked_total - v_ref_value) / v_ref_value) * 100, 1);

    -- WHOSE number was this? Assigned estimator, else whoever recorded the best
    -- effort, else the sender who attested the send, else the creator.
    v_teacher_id := COALESCE(
      r.estimator_id,
      CASE WHEN v_kind = 'best_effort' THEN r.best_effort_by END,
      r.bid_date_sent_attested_by,
      r.created_by
    );
    v_teacher_name := NULL;
    v_teacher_standard := false;
    IF v_teacher_id IS NOT NULL THEN
      SELECT u.name, COALESCE(u.calibration_standard, false)
        INTO v_teacher_name, v_teacher_standard
        FROM public.users u
       WHERE u.id = v_teacher_id;
    END IF;

    UPDATE public.twin_shadow_runs
       SET status = 'scored',
           reference_value = v_ref_value,
           reference_kind = v_kind,
           delta_pct = v_delta,
           scored_at = now(),
           teacher_user_id = v_teacher_id,
           teacher_name = v_teacher_name
     WHERE id = r.id
       AND status = 'locked';
    IF NOT FOUND THEN
      CONTINUE; -- raced with score_shadows; that path stamped the ledger.
    END IF;

    v_teacher_label := CASE
      WHEN v_teacher_name IS NOT NULL THEN
        ' by ' || v_teacher_name || ' (' ||
        CASE WHEN v_teacher_standard THEN 'calibration standard' ELSE 'practice teacher — not a gate run' END || ')'
      ELSE ''
    END;

    v_line := '[shadow SCORECARD] Twin locked $' || public.shadow_fmt_money(r.locked_total)
      || ' (blind, pre-send) vs human '
      || CASE WHEN v_kind = 'best_effort' THEN 'best effort $' ELSE '$' END
      || public.shadow_fmt_money(v_ref_value)
      || CASE WHEN v_kind = 'best_effort' THEN ' (recorded before the reveal, unsent)' ELSE ' (sent)' END
      || v_teacher_label
      || ' = ' || CASE WHEN v_delta > 0 THEN '+' ELSE '' END || public.shadow_fmt_pct(v_delta) || '%'
      || ' — axis ' || COALESCE(r.axis, 'unclassified')
      || ', reference b' || COALESCE(r.bid_number, '?') || ' (' || COALESCE(r.project_name, '') || ').';

    INSERT INTO public.bids_submission_entries (bid_id, notes, created_by)
    VALUES (r.shadow_bid_id, v_line, r.twin_user_id);
    INSERT INTO public.bids_submission_entries (bid_id, notes, created_by)
    VALUES (r.reference_bid_id, v_line, r.twin_user_id);

    -- v2.6180 (punch list #221): the fixtures score, when the reference bid holds a robot pull.
    -- Her rows are read on the version she took the robot's rows on; with none taken, the newest version.
    SELECT p.id INTO v_pull_id FROM public.bid_fixture_pulls p WHERE p.bid_id = r.reference_bid_id ORDER BY p.read_at DESC LIMIT 1;
    IF v_pull_id IS NOT NULL THEN
      SELECT c.bid_version_id INTO v_fx_version
        FROM public.bid_fixture_pull_rows x
        JOIN public.bids_count_rows c ON c.id = x.count_row_id
       WHERE x.pull_id = v_pull_id
       LIMIT 1;
      IF NOT FOUND THEN
        SELECT v.id INTO v_fx_version FROM public.bid_versions v WHERE v.bid_id = r.reference_bid_id ORDER BY v.created_at DESC LIMIT 1;
      END IF;
      SELECT jsonb_build_object(
        'found', count(*),
        'taken', count(*) FILTER (WHERE x.taken_at IS NOT NULL AND c.id IS NOT NULL AND c.count = x.count),
        'changed', count(*) FILTER (WHERE x.taken_at IS NOT NULL AND c.id IS NOT NULL AND c.count <> x.count),
        'set_aside', count(*) FILTER (WHERE x.set_aside_at IS NOT NULL),
        'left', count(*) FILTER (WHERE x.taken_at IS NULL AND x.set_aside_at IS NULL),
        'reasons', COALESCE((
          SELECT jsonb_object_agg(t.reason, t.n)
            FROM (SELECT y.set_aside_reason AS reason, count(*) AS n
                    FROM public.bid_fixture_pull_rows y
                   WHERE y.pull_id = v_pull_id AND y.set_aside_reason IS NOT NULL
                   GROUP BY y.set_aside_reason) t), '{}'::jsonb),
        'missed', (
          SELECT count(*) FROM public.bids_count_rows m
           WHERE m.bid_id = r.reference_bid_id
             AND m.bid_version_id IS NOT DISTINCT FROM v_fx_version
             AND m.fixture !~* '^ft of'
             AND m.fixture !~* '(^|[\s·])(90|45|tee|ell|wye|coupling)($|[\s·/])'
             AND NOT EXISTS (
               SELECT 1 FROM public.bid_fixture_pull_rows z
                WHERE z.pull_id = v_pull_id
                  AND (z.count_row_id = m.id
                       OR (m.plan_tag IS NOT NULL AND lower(m.plan_tag) = lower(z.tag))
                       OR lower(m.fixture) = lower(z.name))))
      ) INTO v_fx
      FROM public.bid_fixture_pull_rows x
      LEFT JOIN public.bids_count_rows c ON c.id = x.count_row_id
      WHERE x.pull_id = v_pull_id;
      UPDATE public.twin_shadow_runs SET fixtures_score = v_fx WHERE id = r.id;
      v_fx_line := '[robot fixtures SCORE] ' || COALESCE(v_fx->>'taken', '0') || ' of ' || COALESCE(v_fx->>'found', '0')
        || ' taken as found, ' || COALESCE(v_fx->>'changed', '0') || ' changed, ' || COALESCE(v_fx->>'set_aside', '0')
        || ' set aside, ' || COALESCE(v_fx->>'left', '0') || ' left, ' || COALESCE(v_fx->>'missed', '0') || ' the robot missed.';
      INSERT INTO public.bids_submission_entries (bid_id, notes, created_by)
      VALUES (r.shadow_bid_id, v_fx_line, r.twin_user_id);
      INSERT INTO public.bids_submission_entries (bid_id, notes, created_by)
      VALUES (r.reference_bid_id, v_fx_line, r.twin_user_id);
    END IF;

    v_scored := v_scored + 1;
  END LOOP;

  RETURN v_scored;
END;
$$;
