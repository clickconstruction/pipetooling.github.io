SET lock_timeout = '3s';

-- Only coordinates on a cited sheet and exact excerpts of the question.
-- Discard invalid optional evidence without losing the question.
CREATE OR REPLACE FUNCTION robot_review_private.question_focus(body jsonb)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  pin jsonb;
  pins jsonb := '[]';
  q text := body->>'question';
BEGIN
  IF jsonb_typeof(body->'focus') IS DISTINCT FROM 'array' THEN RETURN '{}'; END IF;
  FOR pin IN SELECT value FROM jsonb_array_elements(body->'focus') LIMIT 16 LOOP
    IF jsonb_typeof(pin->'phrase')='string' AND length(trim(pin->>'phrase')) BETWEEN 2 AND 90
       AND strpos(q,pin->>'phrase')>0 AND pin->>'role' IN ('drawing','note')
       AND jsonb_typeof(pin->'sheet')='string' AND pin->>'sheet' ~ '^[A-Z]{1,3}[.-]?[0-9]{1,4}([.-][0-9]{1,4}){0,3}[A-Z]?$'
       AND strpos(upper(q),pin->>'sheet')>0
       AND NOT EXISTS (SELECT FROM unnest(ARRAY['page','x','y','w','h']) k
         WHERE jsonb_typeof(pin->k) IS DISTINCT FROM 'number' OR pin->>k !~ '^[0-9]{1,4}$') THEN
      IF (pin->>'page')::int BETWEEN 1 AND 16 AND (pin->>'w')::int BETWEEN 1 AND 800
         AND (pin->>'h')::int BETWEEN 1 AND 800
         AND (pin->>'x')::int+(pin->>'w')::int<=1000 AND (pin->>'y')::int+(pin->>'h')::int<=1000 THEN
        pins := pins || jsonb_build_array(jsonb_build_object(
          'page',pin->'page','sheet',pin->'sheet','role',pin->'role','phrase',pin->'phrase',
          'x',pin->'x','y',pin->'y','w',pin->'w','h',pin->'h'));
      END IF;
    END IF;
  END LOOP;
  IF pins='[]' THEN RETURN '{}'; END IF;
  RETURN jsonb_build_object('focus',pins);
END $$;
REVOKE ALL ON FUNCTION robot_review_private.question_focus(jsonb) FROM PUBLIC,anon,authenticated;

DO $migration$
DECLARE
  worker text := pg_get_functiondef('public.astra_round(uuid,jsonb)'::regprocedure);
  bid text := pg_get_functiondef('public.astra_bid(uuid,text,uuid,text)'::regprocedure);
  save_anchor text := $a$body := jsonb_build_object('kind','question','question',body->>'question')$a$;
  open_anchor text := $a$AND trim(q->>'question')=trim(question_text)
      ) THEN RETURN 'true'::jsonb;$a$;
  answer_anchor text := $a$AND h#>>'{question,question}'=question_text)
      THEN RETURN 'true'::jsonb;$a$;
BEGIN
  IF position('robot_review_private.question_focus(body)' IN worker)>0 AND position('args->>''focus''' IN bid)>0 THEN RETURN; END IF;
  IF position(save_anchor IN worker)=0 OR position(open_anchor IN bid)=0 OR position(answer_anchor IN bid)=0
    OR position('p_action=''question_plan''' IN bid)=0 OR position('r.digest IS DISTINCT FROM' IN bid)=0
    THEN RAISE EXCEPTION 'Check the Astra question and plan verification paths'; END IF;
  EXECUTE replace(worker,save_anchor,save_anchor||' || robot_review_private.question_focus(body)');
  bid := replace(bid,open_anchor,$a$AND trim(q->>'question')=trim(question_text)
      ) THEN
        IF args->>'focus'='1' THEN RETURN jsonb_build_object('focus',coalesce(r.result->'focus','[]'::jsonb)); END IF;
        RETURN 'true'::jsonb;$a$);
  EXECUTE replace(bid,answer_anchor,$a$AND h#>>'{question,question}'=question_text)
      THEN
        IF args->>'focus'='1' THEN
          RETURN (SELECT jsonb_build_object('focus',CASE WHEN count(*)=1 THEN
            jsonb_agg(coalesce(h#>'{question,focus}','[]'::jsonb))->0 ELSE '[]'::jsonb END)
            FROM jsonb_array_elements(r.history) h WHERE h->>'by'=me::text AND h#>>'{question,question}'=question_text);
        END IF;
        RETURN 'true'::jsonb;$a$);
END
$migration$;
