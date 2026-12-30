SET lock_timeout = '3s';

CREATE SCHEMA IF NOT EXISTS robot_review_private;
REVOKE ALL ON SCHEMA robot_review_private FROM PUBLIC, anon, authenticated, service_role;
CREATE TABLE IF NOT EXISTS robot_review_private.holds (
  run_id uuid PRIMARY KEY REFERENCES public.astra_runs(id) ON DELETE CASCADE,
  event_id uuid NOT NULL,
  lease uuid NOT NULL,
  detail text NOT NULL
);
ALTER TABLE robot_review_private.holds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON robot_review_private.holds FROM PUBLIC, anon, authenticated, service_role;

-- Capture only bounded codes from a valid lease. No rejected values, files or
-- error text. Keep existing broad reasons and plan fallback behavior unchanged.
DO $migration$
DECLARE
  worker text:=pg_get_functiondef('public.astra_round(uuid,jsonb)'::regprocedure);
  bid text:=pg_get_functiondef('public.astra_bid(uuid,text,uuid,text)'::regprocedure);
  fail text:=$q$ELSIF op='fail' THEN$q$;
  answer text:=$q$ELSIF p_action='answer' AND cur AND r.state='waiting'$q$;
  allowed text:=$q$cur AND rev IS NOT NULL AND NOT training AND mode='beside' AND b.robot_way='beside'
       AND NOT coalesce(b.robot_opt_out,false) AND b.bid_date_sent IS NULL AND b.outcome IS NULL
       AND r.owner_id=me AND r.credential_id=c.id AND r.state='held'
       AND r.step IN ('invalid','timeout','pricing','model','interrupted','login','plans')
       AND r.thread_id IS NOT NULL AND r.digest IS NOT NULL AND r.result->>'kind'='draft'
       AND NOT (r.result ? 'estimate') AND EXISTS (SELECT FROM public.twin_shadow_runs s
         WHERE s.shadow_bid_id=r.shadow_id AND s.reference_bid_id=b.id AND s.status='open')$q$;
  status text:=$q$'step',r.step,'updated',r.updated_at,$q$;
BEGIN
  IF position('robot_review_private.holds' in worker)=0 THEN
    IF position(fail in worker)=0 OR position('r.expires_at<=clock_timestamp()' in worker)=0 THEN
      RAISE EXCEPTION 'Check the worker lease guard';
    END IF;
    EXECUTE replace(worker,fail,fail||$q$
    IF (CASE p_command->>'reason'
      WHEN 'invalid' THEN (p_command->>'step') ~ '^(items|sheets|session|length|server|(fixture|fixture_qty|fixture_page|fixture_source|book|page|reference|mismatch|qty|hours|omitted):([1-9][0-9]?|1[0-9]{2}|200))$'
      WHEN 'plans' THEN p_command->>'step' IN ('over_limit','size','render_timeout','unreadable','incomplete')
      WHEN 'pricing' THEN p_command->>'step' IN ('mileage','travel_rate')
      ELSE false END) THEN
      INSERT INTO robot_review_private.holds(run_id,event_id,lease,detail)
        VALUES(r.id,r.event_id,r.lease,p_command->>'step')
        ON CONFLICT(run_id) DO UPDATE SET event_id=excluded.event_id,lease=excluded.lease,detail=excluded.detail;
    END IF;
    $q$);
  END IF;
  IF position('robot_review_private.holds' in bid)=0 THEN
    IF position(answer in bid)=0 OR position(status in bid)=0 OR position('''checkpoint''' in bid)=0 THEN
      RAISE EXCEPTION 'Check the assisted status projection';
    END IF;
    -- Inside the existing event check and row locks. Keep the same verified
    -- counts, PDF digest, history and thread. Never reuse a stale lease.
    bid:=replace(bid,answer,$q$ELSIF p_action='resume_takeoff' AND $q$||allowed||$q$ THEN
      UPDATE public.astra_runs SET state='queued', event_id=gen_random_uuid(), enqueued_at=stamp,
        queue_order=nextval(pg_get_serial_sequence('public.astra_runs','queue_order')),
        front_ticket=NULL,previous_ticket=NULL,pickup_at=NULL,completed_at=NULL,
        step='takeoff',lease=NULL,expires_at=NULL,updated_at=stamp WHERE id=r.id RETURNING * INTO r;
    $q$||answer);
    EXECUTE replace(bid,status,status||$q$
    'canResume',coalesce(($q$||allowed||$q$),false),
    'holdDetail',CASE WHEN cur AND r.owner_id=me AND NOT training AND mode='beside' AND rev IS NOT NULL THEN
      CASE WHEN r.state='running' AND r.expires_at<=stamp THEN 'expired'
        WHEN r.state='held' AND r.step IN ('invalid','pricing','plans') THEN
          (SELECT h.detail FROM robot_review_private.holds h
           WHERE h.run_id=r.id AND h.event_id=r.event_id AND h.lease=r.lease) END END,$q$);
  END IF;
END
$migration$;

SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
