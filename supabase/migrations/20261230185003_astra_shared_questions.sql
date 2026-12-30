SET lock_timeout = '3s';

-- Extend the existing authenticated snapshot, without widening rows or astra_bid.
-- Use the same latest-run decision as the queue. No new grants or stored copies.
DO $migration$
DECLARE
  fleet text := pg_get_functiondef('public.astra_fleet()'::regprocedure);
  latest text := 'SELECT DISTINCT ON (r.bid_id) r.bid_id,';
  projection text := $s$'blocked',(SELECT count(*) FROM latest WHERE status='waiting'),$s$;
  empty_check text := $s$IF NOT ops AND jsonb_array_length(snapshot->'rows')=0 THEN RETURN NULL; END IF;$s$;
BEGIN
  IF position('''teamQuestions''' IN fleet)>0 THEN RETURN; END IF;
  IF position(latest IN fleet)=0 OR position(projection IN fleet)=0 OR position(empty_check IN fleet)=0
     OR position('NOT u.is_digital_twin AND NOT u.read_only AND u.archived_at IS NULL' IN fleet)=0
     OR position('NOT public.astra_current(r)' IN fleet)=0 THEN
    RAISE EXCEPTION 'Check the Astra fleet visibility rules before sharing questions';
  END IF;
  fleet := replace(fleet,latest,latest || ' r.id AS run_id,');
  fleet := replace(fleet,projection,projection || $s$
    'teamQuestions',CASE WHEN NOT public.astra_training(me) AND EXISTS (
      SELECT FROM public.users viewer WHERE viewer.id=me AND (
        viewer.role IN ('estimator','dev') OR
        (viewer.role IN ('assistant','controller','master_technician') AND EXISTS (
          SELECT FROM public.bids assigned WHERE assigned.estimator_id=me
            AND assigned.twin_source_bid_id IS NULL AND assigned.outcome IS NULL
            AND assigned.bid_date_sent IS NULL AND assigned.working_board_archived_at IS NULL
            AND assigned.adopted_into_bid_id IS NULL))))
      THEN coalesce((SELECT jsonb_agg(jsonb_build_object(
          'id',b.id,'owner',b.estimator_id,'question',r.result->>'question')
          ORDER BY b.bid_due_date NULLS LAST,b.id)
        FROM latest q JOIN public.astra_runs r ON r.id=q.run_id
        JOIN public.bids b ON b.id=q.bid_id
        WHERE q.status='waiting' AND r.state='waiting' AND r.owner_id=b.estimator_id
          AND b.robot_way='beside' AND NOT coalesce(b.astra_end_only,false)
          AND NOT coalesce(b.robot_opt_out,false) AND NOT public.astra_training(b.estimator_id)
          AND public.astra_revision(b.id,b.estimator_id) IS NOT NULL
          AND r.result->>'kind'='question' AND jsonb_typeof(r.result->'question')='string'
          AND nullif(trim(r.result->>'question'),'') IS NOT NULL),'[]'::jsonb)
      ELSE '[]'::jsonb END,$s$);
  fleet := replace(fleet,empty_check,$s$IF NOT ops AND jsonb_array_length(snapshot->'rows')=0
    AND jsonb_array_length(snapshot->'teamQuestions')=0 THEN RETURN NULL; END IF;$s$);
  EXECUTE fleet;
END;
$migration$;
