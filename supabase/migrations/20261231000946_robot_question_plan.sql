SET lock_timeout = '3s';

-- Verify the bytes the viewer independently obtained through plan-fetch.
-- Never project a digest, assignment, answer or private snapshot to the team.
DO $migration$
DECLARE
  bid text := pg_get_functiondef('public.astra_bid(uuid,text,uuid,text)'::regprocedure);
  anchor text := $a$IF p_action='review_recap' THEN$a$;
BEGIN
  IF position('''question_plan''' IN bid)>0 THEN RETURN; END IF;
  IF position(anchor IN bid)=0 OR position('robot_review_private.recap(' IN bid)=0 THEN
    RAISE EXCEPTION 'Check the read-only Robot Review dispatch';
  END IF;
  EXECUTE replace(bid,anchor,$s$IF p_action='question_plan' THEN
    IF me IS NULL OR p_bid IS NULL OR p_answer IS NULL OR length(p_answer)>6500
      OR NOT pg_catalog.pg_input_is_valid(p_answer,'jsonb') THEN RETURN NULL; END IF;
    DECLARE
      args jsonb:=p_answer::jsonb;
      question_text text:=args->>'question';
    BEGIN
      IF question_text IS NULL OR length(trim(question_text)) NOT BETWEEN 1 AND 1000
        OR coalesce(args->>'digest','') !~ '^[a-f0-9]{64}$' THEN RETURN NULL; END IF;
      SELECT * INTO r FROM public.astra_runs WHERE bid_id=p_bid ORDER BY queue_order DESC LIMIT 1;
      IF NOT FOUND OR r.step='changed' OR r.digest IS DISTINCT FROM (args->>'digest')
        OR public.astra_current(r) IS NOT TRUE THEN RETURN NULL; END IF;
      IF args->>'kind'='open' AND r.state='waiting' AND EXISTS (
        SELECT FROM jsonb_array_elements(public.astra_fleet()->'teamQuestions') q
        WHERE q->>'id'=p_bid::text AND q->>'owner'=r.owner_id::text
          AND trim(q->>'question')=trim(question_text)
      ) THEN RETURN 'true'::jsonb; END IF;
      IF args->>'kind'='answer' AND r.owner_id=me AND robot_review_private.recap(p_bid) IS NOT NULL
        AND EXISTS (SELECT FROM jsonb_array_elements(r.history) h WHERE h->>'by'=me::text
          AND h#>>'{question,question}'=question_text)
      THEN RETURN 'true'::jsonb; END IF;
      RETURN NULL;
    END;
  END IF;
  $s$||anchor);
END
$migration$;
