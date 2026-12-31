SET lock_timeout = '3s';

-- Only pass short advisory text. Never accept model-supplied totals, rates or navigation.
CREATE OR REPLACE FUNCTION robot_review_private.plan_check(incoming jsonb, saved jsonb, new_sources boolean)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  fresh jsonb := '{}';
  prior jsonb := coalesce(saved,'{}'::jsonb);
  tags jsonb := coalesce(saved->'priority','{}'::jsonb);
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
  -- A replacement finding cannot inherit a different finding's priority.
  FOREACH field IN ARRAY ARRAY['discrepancy','missing','cost'] LOOP
    IF fresh ? field AND (incoming->'priority'->>field) IN ('resolve','cost','talk') THEN
      tags := tags || jsonb_build_object(field,incoming->'priority'->>field);
    ELSIF NOT (prior ? field) OR (fresh ? field AND fresh->field IS DISTINCT FROM prior->field) THEN
      tags := tags - field;
    END IF;
  END LOOP;
  prior := prior - 'priority';
  IF tags <> '{}' THEN fresh := fresh || jsonb_build_object('priority',tags); END IF;
  IF prior='{}' AND fresh='{}' THEN RETURN '{}'; END IF;
  RETURN jsonb_build_object('planCheck',prior || fresh);
END;
$$;
REVOKE ALL ON FUNCTION robot_review_private.plan_check(jsonb,jsonb,boolean) FROM PUBLIC,anon,authenticated;
