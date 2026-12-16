SET lock_timeout = '3s';

-- After a failed first plan read, allow one more automatic pickup after ten minutes.
-- Preserve the original run as history. No retries here after a model result or a reply.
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
       AND (last_run.revision<>public.astra_pickup_revision(b.id)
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
