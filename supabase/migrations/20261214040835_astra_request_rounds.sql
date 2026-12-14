SET lock_timeout = '3s';

-- A dedicated estimator credential, provisioned by a dev only after twin-mcp is deployed.
-- The worker cannot choose the bid. One open shadow reserves it across both dispatchers.
ALTER TABLE public.twin_credentials ADD COLUMN IF NOT EXISTS astra_only boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS astra_one_seat ON public.twin_credentials (astra_only)
  WHERE astra_only AND revoked_at IS NULL;

-- A checker key is never a general-purpose twin credential, even after revocation.
CREATE OR REPLACE FUNCTION public.astra_separate_keys()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP='UPDATE' AND (OLD.astra_only<>NEW.astra_only OR
     (OLD.astra_only AND OLD.twin_user_id<>NEW.twin_user_id)) THEN
    RAISE EXCEPTION 'Issue a new dedicated key instead.';
  END IF;
  IF NEW.revoked_at IS NULL THEN
    IF NEW.astra_only AND NEW.token_hash !~ '^astra:[0-9a-f]{64}$' THEN
      RAISE EXCEPTION 'Issue a dedicated Astra key.';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended('astra seat '||NEW.twin_user_id::text,0));
    IF EXISTS (SELECT FROM public.twin_credentials c WHERE c.twin_user_id=NEW.twin_user_id
      AND c.revoked_at IS NULL AND c.id<>NEW.id AND c.astra_only<>NEW.astra_only) THEN
      RAISE EXCEPTION 'Astra needs its own estimator twin.';
    END IF;
    IF NEW.astra_only AND NOT EXISTS (SELECT FROM public.users WHERE id=NEW.twin_user_id AND is_digital_twin
      AND role='estimator' AND coalesce(twin_kind,'estimator')='estimator' AND archived_at IS NULL) THEN
      RAISE EXCEPTION 'Choose an active estimator twin.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.astra_separate_keys() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS astra_separate_keys ON public.twin_credentials;
CREATE TRIGGER astra_separate_keys BEFORE INSERT OR UPDATE OF twin_user_id,astra_only,revoked_at,token_hash
  ON public.twin_credentials FOR EACH ROW EXECUTE FUNCTION public.astra_separate_keys();

CREATE TABLE IF NOT EXISTS public.astra_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bid_id uuid NOT NULL REFERENCES public.bids(id) ON DELETE CASCADE,
  shadow_id uuid NOT NULL UNIQUE REFERENCES public.bids(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL,
  credential_id uuid NOT NULL,
  revision text NOT NULL,
  state text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','running','waiting','review','approved','held','cancelled')),
  event_id uuid NOT NULL DEFAULT gen_random_uuid(),
  queue_order bigserial NOT NULL,
  enqueued_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  lease uuid,
  expires_at timestamptz,
  thread_id uuid UNIQUE,
  digest text,
  step text,
  result jsonb,
  history jsonb NOT NULL DEFAULT '[]',
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS astra_by_bid ON public.astra_runs(bid_id, queue_order DESC);
CREATE INDEX IF NOT EXISTS astra_ready ON public.astra_runs(credential_id, queue_order)
  WHERE state IN ('queued','running');
ALTER TABLE public.astra_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.astra_runs FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.astra_seat()
RETURNS SETOF public.twin_credentials LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.* FROM public.twin_credentials c JOIN public.users u ON u.id = c.twin_user_id
  WHERE c.astra_only AND c.revoked_at IS NULL AND c.stopped_at IS NULL
    AND u.is_digital_twin AND u.role = 'estimator' AND u.archived_at IS NULL
    AND coalesce(u.twin_kind, 'estimator') = 'estimator'
    AND NOT EXISTS (SELECT FROM public.twin_credentials other WHERE other.twin_user_id = u.id
                    AND other.id <> c.id AND other.revoked_at IS NULL);
$$;
REVOKE ALL ON FUNCTION public.astra_seat() FROM PUBLIC, anon, authenticated;

-- A changed set, including a newly filed addendum, invalidates the checkpoint.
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
    AND b.project_name ILIKE 'ZZ Test %' AND b.twin_source_bid_id IS NULL
    AND b.bid_date_sent IS NULL AND b.outcome IS NULL AND b.adopted_into_bid_id IS NULL
    AND b.working_board_archived_at IS NULL AND nullif(trim(b.plans_link),'') IS NOT NULL
    AND b.plans_robot_readable IS NOT FALSE AND public.robots_beside_refusal(b.id,u.id) IS NULL;
$$;
REVOKE ALL ON FUNCTION public.astra_revision(uuid,uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.astra_current(r public.astra_runs)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.astra_revision(r.bid_id,r.owner_id) IS NOT DISTINCT FROM r.revision
    AND EXISTS (SELECT FROM public.twin_shadow_runs s JOIN public.bids b ON b.id=s.shadow_bid_id
      JOIN public.twin_credentials c ON c.twin_user_id=s.twin_user_id
      JOIN public.bids src ON src.id=s.reference_bid_id
      WHERE s.reference_bid_id=r.bid_id AND b.id=r.shadow_id AND s.status='open'
        AND b.twin_source_bid_id=src.id AND b.estimator_id=c.twin_user_id
        AND c.id=r.credential_id AND c.astra_only AND c.revoked_at IS NULL
        AND b.plans_link=src.plans_link AND b.service_type_id=src.service_type_id);
$$;
REVOKE ALL ON FUNCTION public.astra_current(public.astra_runs) FROM PUBLIC, anon, authenticated;

-- An estimator action always carries the exact event last displayed. Replaying a
-- request or an old answer only returns the current view. No receipt can enqueue work.
CREATE OR REPLACE FUNCTION public.astra_bid(p_bid uuid, p_action text DEFAULT 'status',
  p_event uuid DEFAULT NULL, p_answer text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  b public.bids; c public.twin_credentials; r public.astra_runs; rev text; shell uuid;
  me uuid := auth.uid(); cur boolean; stamp timestamptz := clock_timestamp();
BEGIN
  IF p_action <> 'status' THEN
    PERFORM 1 FROM public.bids WHERE id=p_bid AND estimator_id=me FOR UPDATE;
  END IF;
  SELECT * INTO b FROM public.bids WHERE id=p_bid AND estimator_id=me AND project_name ILIKE 'ZZ Test %';
  IF NOT FOUND OR NOT EXISTS (SELECT FROM public.users WHERE id=me AND NOT is_digital_twin
     AND role IN ('dev','estimator','master_technician','controller','assistant')
     AND archived_at IS NULL AND NOT read_only) THEN RETURN NULL; END IF;
  SELECT * INTO c FROM public.astra_seat();
  SELECT * INTO r FROM public.astra_runs WHERE bid_id=b.id ORDER BY queue_order DESC LIMIT 1 FOR UPDATE;
  rev := public.astra_revision(b.id,me);
  IF r.id IS NULL AND (c.id IS NULL OR rev IS NULL) THEN RETURN NULL; END IF;
  IF r.id IS NOT NULL AND r.owner_id <> me AND (p_action <> 'request' OR p_event IS DISTINCT FROM r.event_id) THEN
    RETURN jsonb_build_object('state','reassigned','event',r.event_id,'enabled',c.id IS NOT NULL AND rev IS NOT NULL);
  END IF;
  cur := r.id IS NOT NULL AND public.astra_current(r);
  IF p_event IS NOT DISTINCT FROM r.event_id THEN
    IF p_action='request' AND c.id IS NOT NULL AND rev IS NOT NULL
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
      UPDATE public.astra_runs SET state='queued', event_id=gen_random_uuid(), enqueued_at=stamp,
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

-- Only the authenticated edge handler supplies p_cred. An expired or ambiguous
-- turn is held for a new human request, never turned back into a queued answer.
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
    UPDATE public.astra_runs SET state='held', step='interrupted', updated_at=stamp
      WHERE credential_id=p_cred AND state='running' AND expires_at<=stamp;
    IF EXISTS (SELECT FROM public.astra_runs WHERE credential_id=p_cred AND state='running') THEN
      RETURN '{"state":"busy"}';
    END IF;
    SELECT * INTO r FROM public.astra_runs WHERE credential_id=p_cred AND state='queued'
      ORDER BY queue_order LIMIT 1 FOR UPDATE;
    IF NOT FOUND THEN RETURN '{"state":"idle"}'; END IF;
    IF NOT public.astra_current(r) THEN
      UPDATE public.astra_runs SET state='held',step='changed',updated_at=stamp WHERE id=r.id;
      RETURN '{"state":"stale"}';
    END IF;
    UPDATE public.astra_runs SET state='running',lease=gen_random_uuid(),expires_at=stamp+interval '3 minutes',
      step='fetching',updated_at=stamp WHERE id=r.id RETURNING * INTO r;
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
  UPDATE public.astra_runs SET state=next_state, step=NULL, result=body, thread_id=(p_command->>'thread')::uuid,
    digest=p_command->>'digest', updated_at=stamp, expires_at=NULL WHERE id=r.id;
  RETURN receipt;
END;
$$;
REVOKE ALL ON FUNCTION public.astra_round(uuid,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.astra_round(uuid,jsonb) TO service_role;

-- Stop also fences a process that is still finishing when the operator restarts the rounds.
CREATE OR REPLACE FUNCTION public.astra_stop()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.astra_runs SET state='held',step='interrupted',updated_at=clock_timestamp(),lease=NULL
    WHERE credential_id=OLD.id AND state='running';
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.astra_stop() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS astra_stop ON public.twin_credentials;
CREATE TRIGGER astra_stop AFTER UPDATE OF stopped_at,revoked_at,astra_only ON public.twin_credentials
  FOR EACH ROW WHEN (OLD.astra_only AND (NEW.stopped_at IS NOT NULL OR NEW.revoked_at IS NOT NULL OR NOT NEW.astra_only))
  EXECUTE FUNCTION public.astra_stop();

SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
