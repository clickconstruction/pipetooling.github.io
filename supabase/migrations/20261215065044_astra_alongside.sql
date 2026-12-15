SET lock_timeout = '3s';

-- The fleet gives a dev status on unassigned pickups, never their work.
-- Bind actions to the same signed-in human and exact fleet update. For owners
-- also match the event from astra_bid. Do not give observers a run handle.
CREATE OR REPLACE FUNCTION public.astra_alongside(
  p_bid uuid, p_viewer uuid, p_updated timestamptz, p_event uuid, p_action text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  me uuid := auth.uid();
  ops boolean;
  b public.bids;
  r public.astra_runs;
  s public.twin_shadow_runs;
  claim boolean;
  beside boolean;
  can_flash boolean;
  changed constant jsonb := '{"state":"changed"}';
BEGIN
  IF me IS NULL OR me IS DISTINCT FROM p_viewer OR p_action IS NULL OR
     p_action NOT IN ('options','join','claim_join','resume','flash','claim_flash')
    THEN RETURN NULL; END IF;
  SELECT role='dev' INTO ops FROM public.users WHERE id=me
    AND role IN ('dev','estimator','master_technician','controller','assistant')
    AND archived_at IS NULL AND NOT is_digital_twin AND NOT read_only;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF public.astra_training(me) THEN RETURN '{"state":"training"}'; END IF;

  -- Same lock order as the bid sheet. Self-assignment is a compare and set
  -- for the sole role which sees unassigned pickups in astra_fleet.
  SELECT * INTO b FROM public.bids WHERE id=p_bid AND twin_source_bid_id IS NULL
    AND (estimator_id=me OR (ops AND estimator_id IS NULL))
    AND bid_date_sent IS NULL AND outcome IS NULL AND working_board_archived_at IS NULL
    AND adopted_into_bid_id IS NULL AND NOT coalesce(robot_opt_out,false) FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  claim := b.estimator_id IS NULL;
  SELECT * INTO r FROM public.astra_runs WHERE bid_id=b.id ORDER BY queue_order DESC LIMIT 1 FOR UPDATE;
  IF NOT FOUND OR r.updated_at IS DISTINCT FROM p_updated
     OR r.state NOT IN ('queued','running','waiting','review')
     OR (r.state='running' AND (r.expires_at IS NULL OR r.expires_at<=clock_timestamp()))
     OR (claim AND (NOT r.automatic OR r.owner_id IS NOT NULL OR p_event IS NOT NULL))
     OR (NOT claim AND (r.event_id IS DISTINCT FROM p_event OR r.owner_id IS DISTINCT FROM me))
    THEN RETURN changed; END IF;
  SELECT * INTO s FROM public.twin_shadow_runs WHERE shadow_bid_id=r.shadow_id
    AND reference_bid_id=b.id AND status IN ('open','locked') FOR UPDATE;
  -- Astra creates assisted shadows. Never turn a blind score into a preview.
  IF NOT FOUND OR s.assisted_at IS NULL OR public.astra_current(r) IS NOT TRUE
    THEN RETURN changed; END IF;

  beside := b.robot_way='beside';
  IF NOT r.automatic AND NOT beside THEN RETURN changed; END IF;
  can_flash := coalesce(r.state='review' AND s.status='locked'
    AND r.result->>'kind'='draft' AND jsonb_typeof(r.result#>'{estimate,total}')='number'
    AND s.locked_total>0 AND s.locked_total<'Infinity'::numeric
    AND s.locked_total=(r.result#>>'{estimate,total}')::numeric,false);
  IF p_action='options' THEN
    RETURN jsonb_build_object('state','available','claim',claim,'beside',beside,'flash',can_flash);
  END IF;
  IF claim <> (p_action IN ('claim_join','claim_flash'))
     OR (p_action IN ('flash','claim_flash') AND NOT can_flash)
     OR (p_action='resume' AND NOT beside)
    THEN RETURN changed; END IF;

  IF claim THEN
    UPDATE public.bids SET estimator_id=me WHERE id=b.id AND estimator_id IS NULL;
    IF NOT FOUND THEN RETURN changed; END IF;
    UPDATE public.astra_runs SET owner_id=me WHERE id=r.id AND owner_id IS NULL RETURNING * INTO STRICT r;
    IF public.astra_current(r) IS NOT TRUE THEN RAISE EXCEPTION 'Pickup changed'; END IF;
  END IF;

  -- No visibility write, draft, lines, counts or human price on this path.
  IF p_action IN ('flash','claim_flash') THEN
    RETURN jsonb_build_object('state','shown','total',s.locked_total);
  END IF;

  -- Reuse the existing per-bid choice, with all of its eligibility checks.
  -- A resume writes nothing. No request, approval, or change to saved checks.
  IF NOT beside THEN
    PERFORM public.astra_bid(b.id,'visibility',r.event_id,'beside');
  END IF;
  IF public.astra_revision(b.id,me) IS NULL OR public.astra_current(r) IS NOT TRUE
    THEN RAISE EXCEPTION 'Cannot join this bid'; END IF;
  RETURN '{"state":"joined"}';
END;
$$;
REVOKE ALL ON FUNCTION public.astra_alongside(uuid,uuid,timestamptz,uuid,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.astra_alongside(uuid,uuid,timestamptz,uuid,text) TO authenticated;
