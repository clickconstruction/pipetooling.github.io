SET lock_timeout = '3s';

-- Only pass short advisory text. Never accept model-supplied totals, rates or navigation.
CREATE OR REPLACE FUNCTION robot_review_private.plan_check(incoming jsonb, saved jsonb, new_sources boolean)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  fresh jsonb := '{}';
  prior jsonb := coalesce(saved,'{}'::jsonb);
  field text;
BEGIN
  FOREACH field IN ARRAY ARRAY['comparison','discrepancy','missing','cost'] LOOP
    IF jsonb_typeof(incoming->field)='string' AND length(trim(incoming->>field)) BETWEEN 1 AND 240 THEN
      fresh := fresh || jsonb_build_object(field,trim(incoming->>field));
    END IF;
  END LOOP;
  -- A newly found sheet and fresh comparison supersede the previous gap.
  -- Empty pricing fields alone never clear an earlier concern.
  IF new_sources AND fresh ? 'comparison' THEN prior := prior - 'missing'; END IF;
  IF prior='{}' AND fresh='{}' THEN RETURN '{}'; END IF;
  RETURN jsonb_build_object('planCheck',prior || fresh);
END;
$$;
REVOKE ALL ON FUNCTION robot_review_private.plan_check(jsonb,jsonb,boolean) FROM PUBLIC,anon,authenticated;

DO $migration$
DECLARE
  worker text := pg_get_functiondef('public.astra_round(uuid,jsonb)'::regprocedure);
  count_anchor text := $a$rows := rows || jsonb_build_array(jsonb_build_object('name',line->>'name','count',line_count,$a$;
  price_anchor text := $a$original:=original||jsonb_build_object('links',robot_review_private.count_links($a$;
BEGIN
  IF position('robot_review_private.plan_check(' IN worker)>0 THEN RETURN; END IF;
  IF position(count_anchor IN worker)=0 OR position(price_anchor IN worker)=0
    OR position('r.digest IS DISTINCT FROM' IN worker)=0
    OR position('matched:=array_append(matched,idx)' IN worker)=0
    THEN RAISE EXCEPTION 'Verify the Astra sources and pricing contract'; END IF;
  worker := replace(worker,count_anchor,$a$rows := rows || jsonb_build_array(
        robot_review_private.plan_check(line->'planCheck',NULL,false) ||
        jsonb_build_object('name',line->>'name','count',line_count,$a$);
  worker := replace(worker,price_anchor,$a$original:=original||robot_review_private.plan_check(
          line->'planCheck',original->'planCheck',
          robot_review_private.count_links(line->'links',body->'pages',original->'links')
            <> coalesce(original->'links','[]'::jsonb));
        $a$||price_anchor);
  EXECUTE worker;
END;
$migration$;
