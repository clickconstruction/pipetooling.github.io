SET lock_timeout = '3s';

-- Only a successful checker contact counts. A pulse belongs to a bid, not to this clock.
ALTER TABLE public.twin_credentials ADD COLUMN IF NOT EXISTS astra_checked_at timestamptz;

-- An answer retains its thread and gets a new sequence number. Fresh work stays FIFO.
CREATE OR REPLACE FUNCTION public.astra_priority(thread uuid, ticket bigint)
RETURNS bigint LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN thread IS NULL THEN ticket ELSE -ticket END;
$$;
REVOKE ALL ON FUNCTION public.astra_priority(uuid,bigint) FROM PUBLIC, anon, authenticated;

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
      ORDER BY public.astra_priority(thread_id,queue_order) LIMIT 1 FOR UPDATE;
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
      r.step, r.thread_id IS NOT NULL AS resumed, public.astra_priority(r.thread_id,r.queue_order) AS priority,
      CASE WHEN b.estimator_id IS DISTINCT FROM r.owner_id THEN 'reassigned'
           WHEN r.state='cancelled' THEN 'cancelled'
           WHEN r.state='approved' THEN CASE WHEN r.revision=public.astra_revision(r.bid_id,r.owner_id)
                                               THEN 'approved' ELSE 'stale' END
           WHEN NOT public.astra_current(r) THEN 'stale'
           WHEN r.state='running' AND r.expires_at<=stamp THEN 'held'
           ELSE r.state END AS status,
      r.state='running' AND r.credential_id=seat.id AND r.expires_at>stamp AS occupied
    FROM public.astra_runs r JOIN public.bids b ON b.id=r.bid_id
    WHERE b.project_name ILIKE 'ZZ Test %' AND b.twin_source_bid_id IS NULL
    ORDER BY r.bid_id,r.queue_order DESC
  ), ranked AS (
    SELECT *, CASE WHEN status='queued' THEN row_number() OVER (PARTITION BY status ORDER BY priority) END AS place
    FROM latest
  ), visible AS (
    SELECT b.id, b.estimator_id=me AS mine, coalesce(q.status,'ready') AS status, q.step,
      q.updated_at, q.enqueued_at, q.resumed, q.place
    FROM public.bids b LEFT JOIN ranked q ON q.bid_id=b.id
    WHERE b.project_name ILIKE 'ZZ Test %' AND b.twin_source_bid_id IS NULL
      AND (b.estimator_id=me OR (ops AND q.bid_id IS NOT NULL))
      AND (q.bid_id IS NOT NULL OR (available AND public.astra_revision(b.id,me) IS NOT NULL))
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
