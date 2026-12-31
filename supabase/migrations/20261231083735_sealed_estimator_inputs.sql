SET lock_timeout = '3s';

-- Leave human decisions on the review side. A live worker must speak this
-- protocol before it can take a lease. Upgrade without changing the queue,
-- ownership/visibility checks, same-file checks, pricing or receipt handling.
DO $seal$
DECLARE
  worker text := pg_get_functiondef('public.astra_round(uuid,jsonb)'::regprocedure);
  claim text := $s$IF op='claim' THEN$s$;
  packet text := $s$'thread',r.thread_id,'digest',r.digest,'history',r.history,
      'full',full_worker,'counts',CASE WHEN r.result->>'kind'='draft' THEN r.result END$s$;
  price_pass text := $s$takeoff := coalesce(r.result->>'kind'='draft' AND NOT (r.result ? 'estimate'),false);$s$;
  session_guard text := $s$OR (r.thread_id IS NOT NULL AND r.thread_id IS DISTINCT FROM (p_command->>'thread')::uuid)$s$;
  save_draft text := $s$body := jsonb_build_object('kind','draft','lines',rows,$s$;
  save_price text := $s$'sealedAt',stamp$s$;
  anchor text;
BEGIN
  IF position('sealed_input_v1' IN worker)>0 THEN RETURN; END IF;
  FOREACH anchor IN ARRAY ARRAY[claim,packet,price_pass,session_guard,save_draft,save_price] LOOP
    IF (length(worker)-length(replace(worker,anchor,'')))<>length(anchor)
      THEN RAISE EXCEPTION 'Check Astra seal anchor %',anchor; END IF;
  END LOOP;
  worker := replace(worker,claim,claim || $s$
    IF p_command#>>'{result,seal}' IS DISTINCT FROM '1' THEN RETURN '{"state":"stopped"}'; END IF; /* sealed_input_v1 */$s$);
  -- No previous thread, human history, rates or arbitrary result fields on the worker ticket.
  -- Unmarked legacy checkpoints are recounted independently on the next authorized turn.
  worker := replace(worker,packet,$s$'seal',1,'digest',r.digest,'full',full_worker,
      'counts',CASE WHEN r.result->>'kind'='draft' AND r.result->>'inputSeal'='1' AND NOT (r.result ? 'estimate')
       THEN jsonb_build_object('lines',(SELECT jsonb_agg(jsonb_build_object(
         'name',x->'name','page',x->'page','count',x->'count','source',x->'source',
         'links',x->'links','planCheck',x->'planCheck') ORDER BY ord)
         FROM jsonb_array_elements(r.result->'lines') WITH ORDINALITY AS f(x,ord)),
         'assumptions',r.result->'assumptions','exclusions',r.result->'exclusions','uncertainty',r.result->'uncertainty') END$s$);
  worker := replace(worker,price_pass,$s$takeoff := coalesce(r.result->>'kind'='draft'
    AND r.result->>'inputSeal'='1' AND NOT (r.result ? 'estimate'),false);$s$);
  worker := replace(worker,session_guard,$s$OR body->>'seal' IS DISTINCT FROM '1'
    OR EXISTS (SELECT FROM public.astra_runs old WHERE old.thread_id=(p_command->>'thread')::uuid)$s$);
  worker := replace(worker,save_draft,save_draft || $s$'inputSeal',1,$s$);
  worker := replace(worker,save_price,save_price || $s$,'inputSeal',1$s$);
  EXECUTE worker;
END
$seal$;

-- Retain the older shell's timing and review records. The dispatcher needs
-- only permission to proceed. Never build or return the reviewer's picks.
DO $handoff$
DECLARE
  go_on text;
  start_at int;
  stop_at int;
BEGIN
  IF to_regprocedure('public.robot_fixtures_go_on(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Missing fixture handoff';
  END IF;
  go_on := pg_get_functiondef('public.robot_fixtures_go_on(uuid)'::regprocedure);
  IF position('sealed_input_v1' IN go_on)>0 THEN RETURN; END IF;
  start_at := strpos(go_on,$s$IF v_kind = 'checked' THEN$s$);
  stop_at := strpos(go_on,$s$RETURN jsonb_build_object('state', 'go_on'$s$);
  IF start_at=0 OR stop_at<=start_at OR position('v_check := jsonb_build_object' IN go_on)=0 THEN
    RAISE EXCEPTION 'Check fixture handoff before sealing';
  END IF;
  EXECUTE left(go_on,start_at-1) || '/* sealed_input_v1 */ ' || substr(go_on,stop_at);
END
$handoff$;
COMMENT ON FUNCTION public.robot_fixtures_go_on(uuid) IS
  'Service-only timing gate. Checked and expired waits both continue with robot quantities. Human selections stay private.';
