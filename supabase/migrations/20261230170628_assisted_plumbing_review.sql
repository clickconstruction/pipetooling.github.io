SET lock_timeout = '3s';

-- Resolve an omitted way before the existing two-value check. Never infer a
-- preference from a stored blind row, even when it is picked up much later.
CREATE OR REPLACE FUNCTION public.astra_start_way()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.robot_way = 'blind' THEN RETURN NEW; END IF;
  IF NEW.robot_way IN ('auto','beside') AND NEW.estimator_id IS NOT NULL
     AND public.astra_training(NEW.estimator_id) THEN
    NEW.robot_way := 'blind';
  ELSIF NEW.robot_way = 'auto' THEN
    NEW.robot_way := CASE WHEN NEW.twin_source_bid_id IS NULL AND NEW.outcome IS NULL
      AND NEW.bid_date_sent IS NULL AND NEW.working_board_archived_at IS NULL
      AND NEW.adopted_into_bid_id IS NULL AND NOT coalesce(NEW.robot_opt_out,false)
      AND NOT coalesce(NEW.astra_end_only,false)
      AND EXISTS (SELECT FROM public.service_types t WHERE t.id=NEW.service_type_id AND lower(t.name)='plumbing')
      AND (NEW.estimator_id IS NULL OR EXISTS (SELECT FROM public.users u WHERE u.id=NEW.estimator_id
        AND NOT u.is_digital_twin AND NOT u.read_only AND u.archived_at IS NULL
        AND u.role IN ('dev','estimator','master_technician','controller','assistant')))
      THEN 'beside' ELSE 'blind' END;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.astra_start_way() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE TRIGGER astra_start_way BEFORE INSERT ON public.bids
  FOR EACH ROW EXECUTE FUNCTION public.astra_start_way();
ALTER TABLE public.bids ALTER COLUMN robot_way SET DEFAULT 'auto';
COMMENT ON COLUMN public.bids.robot_way IS
  'beside for assisted work, blind for independent work. The insert trigger resolves auto before storage. robot_opt_out stops pickup.';

-- A reveal is permanent for scoring, including via the bid editor. Never
-- clear a stamp on re-hide. A new pass carries prior assistance forward.
CREATE OR REPLACE FUNCTION public.astra_mark_assisted()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- Other workers stamp their own fixture reveals and can still be blind.
  UPDATE public.twin_shadow_runs s SET assisted_at=clock_timestamp()
    WHERE s.reference_bid_id=NEW.id AND s.assisted_at IS NULL AND s.status IN ('open','locked')
      AND EXISTS (SELECT FROM public.astra_runs a WHERE a.bid_id=NEW.id AND a.shadow_id=s.shadow_bid_id);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.astra_mark_assisted() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE TRIGGER astra_mark_assisted AFTER UPDATE OF robot_way ON public.bids
  FOR EACH ROW WHEN (NEW.robot_way='beside' AND OLD.robot_way IS DISTINCT FROM NEW.robot_way
    AND NEW.bid_date_sent IS NULL AND NEW.twin_source_bid_id IS NULL)
  EXECUTE FUNCTION public.astra_mark_assisted();

-- Retain installed grants and the existing lease, event, seat and revision
-- checks. Abort on definition drift. No historical row or worker is restarted.
DO $migration$
DECLARE
  pickup text := pg_get_functiondef('public.astra_take_ready(uuid)'::regprocedure);
  bid text := pg_get_functiondef('public.astra_bid(uuid,text,uuid,text)'::regprocedure);
  score text := pg_get_functiondef('public.score_locked_shadows(uuid)'::regprocedure);
  anchor text;
BEGIN
  IF position('prior.assisted_at' in pickup)=0 THEN
    anchor := 'VALUES (shell,b.id,c.twin_user_id,clock_timestamp());';
    IF position(anchor in pickup)=0 THEN RAISE EXCEPTION 'Check Astra pickup stamp'; END IF;
    EXECUTE replace(pickup,anchor,$sql$VALUES (shell,b.id,c.twin_user_id,
        CASE WHEN b.robot_way='beside' OR EXISTS (SELECT FROM public.twin_shadow_runs prior
          WHERE prior.reference_bid_id=b.id AND prior.assisted_at IS NOT NULL)
        THEN clock_timestamp() END);$sql$);
  END IF;
  IF position('''checkpoint''' in bid)=0 THEN
    anchor := $sql$'training',training,'state',CASE$sql$;
    IF position(anchor in bid)=0 OR position('''planDigest''' in bid)=0
       OR position('IF r.automatic AND (training OR mode' in bid)=0 THEN
      RAISE EXCEPTION 'Check Astra review projection';
    END IF;
    -- A manual run must respect a later training restriction too.
    bid := replace(bid,'IF r.automatic AND (training OR mode','IF (r.automatic OR training) AND (training OR mode');
    EXECUTE replace(bid,anchor,$sql$'training',training,
    'checkpoint',CASE WHEN cur AND r.owner_id=me AND NOT training AND mode='beside'
      AND rev IS NOT NULL AND r.state IN ('running','waiting','queued','held')
      AND r.step IS DISTINCT FROM 'changed' THEN
      CASE WHEN r.result#>>'{counts,kind}'='draft' THEN r.result->'counts'
        WHEN r.result->>'kind'='draft' AND NOT (r.result ? 'estimate') THEN r.result
      END || jsonb_build_object('planDigest',r.digest) END,
    'decisions',CASE WHEN cur AND r.owner_id=me AND NOT training AND mode='beside'
      AND rev IS NOT NULL AND r.state IN ('running','waiting','queued','held','review','approved')
      AND r.step IS DISTINCT FROM 'changed' THEN r.history END,
    'state',CASE$sql$);
  END IF;
  IF position('(assisted, pre-send)' in score)=0 THEN
    anchor := 's.axis, s.locked_total, s.twin_user_id,';
    IF position(anchor in score)=0 OR position($sql$' (blind, pre-send) vs human '$sql$ in score)=0 THEN
      RAISE EXCEPTION 'Check shadow comparison label';
    END IF;
    score := replace(score,anchor,anchor||' s.assisted_at,');
    EXECUTE replace(score,$sql$' (blind, pre-send) vs human '$sql$,
      $sql$CASE WHEN r.assisted_at IS NULL THEN ' (blind, pre-send) vs human ' ELSE ' (assisted, pre-send) vs human ' END$sql$);
  END IF;
END
$migration$;
