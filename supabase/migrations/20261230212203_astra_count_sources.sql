SET lock_timeout = '3s';

-- Never use a printed sheet number, arbitrary URL or worker-supplied PDF digest
-- as a navigation target. Retain only secondary citations on the count itself.
CREATE OR REPLACE FUNCTION robot_review_private.count_links(incoming jsonb, total jsonb, saved jsonb)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  item jsonb;
  links jsonb := coalesce(saved,'[]'::jsonb);
  kind text;
  clean jsonb;
BEGIN
  IF incoming IS NULL THEN RETURN links; END IF;
  IF jsonb_typeof(incoming)<>'array' THEN RETURN NULL; END IF;
  IF jsonb_array_length(incoming)>6 OR jsonb_typeof(total) IS DISTINCT FROM 'number'
     OR total::text !~ '^([1-9]|1[0-6])$' THEN RETURN NULL; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(incoming) LOOP
    kind:=item->>'role';
    IF NOT coalesce(kind IN ('description','installation')
       AND jsonb_typeof(item->'page')='number' AND (item->>'page') ~ '^([1-9]|1[0-6])$'
       AND jsonb_typeof(item->'source')='string' AND length(trim(item->>'source')) BETWEEN 1 AND 120,false)
       THEN RETURN NULL; END IF;
    IF (item->>'page')::int > total::int THEN RETURN NULL; END IF;
    -- Pricing may fill in a missing role on an older count, never replace it.
    IF EXISTS (SELECT FROM jsonb_array_elements(saved) x WHERE x->>'role'=kind) THEN CONTINUE; END IF;
    clean:=jsonb_build_object('role',kind,'page',item->'page','source',trim(item->>'source'));
    IF links @> jsonb_build_array(clean) THEN CONTINUE; END IF;
    IF (SELECT count(*) FROM jsonb_array_elements(links) x WHERE x->>'role'=kind)>=3 THEN RETURN NULL; END IF;
    links:=links||jsonb_build_array(clean);
  END LOOP;
  RETURN links;
END;
$$;
REVOKE ALL ON FUNCTION robot_review_private.count_links(jsonb,jsonb,jsonb) FROM PUBLIC,anon,authenticated;

-- Keep the current lease, pricing, answer, revision, and private payload gates.
DO $migration$
DECLARE
  worker text:=pg_get_functiondef('public.astra_round(uuid,jsonb)'::regprocedure);
  start_count text:=$a$line_count := (line->>'count')::int;$a$;
  store_count text:=$a$'page',(line->>'page')::int,'source',line->>'source','rate',rate$a$;
  price_count text:=$a$rows:=jsonb_set(rows,ARRAY[(idx-1)::text],original||jsonb_build_object('book',price_version$a$;
BEGIN
  IF position('robot_review_private.count_links' IN worker)>0 THEN RETURN; END IF;
  IF position(start_count IN worker)=0 OR position(store_count IN worker)=0 OR position(price_count IN worker)=0
    OR position('r.digest IS DISTINCT FROM' IN worker)=0 THEN RAISE EXCEPTION 'Check the Astra count contract'; END IF;
  worker:=replace(worker,start_count,$a$
      IF line ? 'links' THEN
        IF robot_review_private.count_links(line->'links',body->'pages',NULL) IS NULL
          THEN RETURN '{"state":"invalid"}'; END IF;
        IF (line->>'page')::numeric > (body->>'pages')::numeric THEN RETURN '{"state":"invalid"}'; END IF;
      END IF;
      $a$||start_count);
  worker:=replace(worker,store_count,$a$'links',robot_review_private.count_links(line->'links',body->'pages',NULL),
        $a$||store_count);
  worker:=replace(worker,price_count,$a$
        IF robot_review_private.count_links(line->'links',body->'pages',original->'links') IS NULL
          OR EXISTS (SELECT FROM jsonb_array_elements(original->'links') x WHERE (x->>'page')::int>sheet_count)
          THEN RETURN '{"state":"invalid"}'; END IF;
        original:=original||jsonb_build_object('links',robot_review_private.count_links(
          line->'links',body->'pages',original->'links'));
        $a$||price_count);
  EXECUTE worker;
END;
$migration$;
