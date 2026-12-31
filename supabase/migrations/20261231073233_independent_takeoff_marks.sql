SET lock_timeout = '3s';

-- Add optional drawing evidence only at the existing sealed estimate boundary.
-- No extra grant, new claim, bid write or access to another estimator's work.
DO $marks$
DECLARE
  worker text := pg_get_functiondef('public.astra_round(uuid,jsonb)'::regprocedure);
  item_anchor text := $s$'page',i,'source',line->>'source','method',line->>'method','match',line->>'match',$s$;
  sheet_anchor text := $s$'items',amounts,'sheets',body->'sheets',$s$;
  size_anchor text := 'length(body::text)>65536';
BEGIN
  IF position('independent_sheet_marks' IN worker) > 0 THEN RETURN; END IF;
  IF position(item_anchor IN worker)=0 OR position(sheet_anchor IN worker)=0
     OR position(size_anchor IN worker)=0 THEN
    RAISE EXCEPTION 'Check the current Astra takeoff contract before adding drawing marks';
  END IF;
  worker := replace(worker,size_anchor,$s$length(body::text)>(CASE
    WHEN takeoff AND body->>'kind'='estimate' AND jsonb_typeof(body->'items')='array'
    THEN 119000 ELSE 65536 END) /* independent_sheet_marks */$s$);
  worker := replace(worker,item_anchor,item_anchor || $s$
        'plot',CASE WHEN length(line->>'plot')<=8192 AND line->>'plot' ~ '^[0-9 ,:;.]+$'
                    AND line->>'method' IN ('counted','measured') THEN line->>'plot' END,$s$);
  worker := replace(worker,sheet_anchor,sheet_anchor || $s$
      'scales',CASE WHEN length(body->>'scales')<=2048 AND body->>'scales' ~ '^[0-9 ,:;.]+$'
                    THEN body->>'scales' END,$s$);
  EXECUTE worker;
END
$marks$;
