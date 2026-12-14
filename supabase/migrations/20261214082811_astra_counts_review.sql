SET lock_timeout = '3s';

-- Private to this run, never sent to astra_round or the fleet. Preserve the original result.
ALTER TABLE public.astra_runs
  ADD COLUMN IF NOT EXISTS count_start jsonb,
  ADD COLUMN IF NOT EXISTS count_log jsonb NOT NULL DEFAULT '[]';

CREATE OR REPLACE FUNCTION public.astra_count_start()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  SELECT coalesce(jsonb_object_agg(c.id, jsonb_build_object(
    'name',lower(trim(c.fixture)), 'stamp',md5(to_jsonb(c)::text || c.xmin::text))), '{}')
  INTO NEW.count_start
  FROM public.bids_count_rows c JOIN public.bids b ON b.id=c.bid_id
  WHERE c.bid_id=NEW.bid_id AND c.bid_version_id IS NOT DISTINCT FROM b.selected_bid_version_id;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.astra_count_start() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS astra_count_start ON public.astra_runs;
CREATE TRIGGER astra_count_start BEFORE INSERT ON public.astra_runs
  FOR EACH ROW EXECUTE FUNCTION public.astra_count_start();

-- Undo of a new row must never cascade to a price, part or other person's work.
-- Called with the parent count row locked FOR UPDATE. Check every referencing FK,
-- including future ones. The table and column names come only from the catalog.
CREATE OR REPLACE FUNCTION public.astra_count_attached(p_row uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE fk record; linked boolean;
BEGIN
  FOR fk IN SELECT n.nspname, t.relname, a.attname, cardinality(c.conkey) AS width
    FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid
    JOIN pg_namespace n ON n.oid=t.relnamespace
    JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum=c.conkey[1]
    WHERE c.contype='f' AND c.confrelid='public.bids_count_rows'::regclass
  LOOP
    IF fk.width<>1 OR fk.nspname<>'public' THEN RETURN true; END IF;
    EXECUTE format('SELECT EXISTS (SELECT FROM %I.%I WHERE %I=$1)',fk.nspname,fk.relname,fk.attname)
      INTO linked USING p_row;
    IF linked THEN RETURN true; END IF;
  END LOOP;
  RETURN false;
END;
$$;
REVOKE ALL ON FUNCTION public.astra_count_attached(uuid) FROM PUBLIC,anon,authenticated;

-- One row per explicit decision. Never accept a rate, quantity, fixture name or target id from a client.
CREATE OR REPLACE FUNCTION public.astra_counts(
  p_bid uuid, p_event uuid, p_version uuid, p_action text DEFAULT 'read',
  p_line integer DEFAULT NULL, p_stamp text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  me uuid:=auth.uid(); b public.bids; r public.astra_runs; status jsonb;
  c public.bids_count_rows; item jsonb; i integer; k text; page_no text; n integer;
  matches integer; target uuid; fingerprint text; prior jsonb; checked text; block text;
  stamp text; response jsonb:='[]'; before_count numeric; changed boolean;
  writing boolean:=p_action IS DISTINCT FROM 'read';
BEGIN
  IF me IS NULL OR p_event IS NULL THEN RETURN NULL; END IF;
  IF writing THEN
    PERFORM 1 FROM public.bids WHERE id=p_bid AND estimator_id=me AND twin_source_bid_id IS NULL FOR UPDATE;
    IF NOT FOUND THEN RETURN NULL; END IF;
  END IF;
  -- Reuse the assigned human, role, open run, plans, opt-out, unsent and seat gates.
  status:=public.astra_bid(p_bid,'status');
  IF status IS NULL OR status->>'state' IS DISTINCT FROM 'review'
     OR status->>'event' IS DISTINCT FROM p_event::text OR status->>'enabled' IS DISTINCT FROM 'true'
    THEN RETURN NULL; END IF;
  SELECT * INTO b FROM public.bids WHERE id=p_bid AND estimator_id=me;
  SELECT * INTO STRICT r FROM public.astra_runs
    WHERE bid_id=p_bid AND owner_id=me AND event_id=p_event AND state='review';
  IF b.selected_bid_version_id IS DISTINCT FROM p_version
     OR (p_version IS NULL AND EXISTS (SELECT FROM public.bid_versions WHERE bid_id=p_bid)) THEN
    RETURN '{"outcome":"version"}';
  END IF;
  IF p_version IS NOT NULL THEN
    PERFORM 1 FROM public.bid_versions WHERE id=p_version AND bid_id=p_bid AND locked_at IS NULL
      AND outcome IS NULL AND NOT is_alternate AND (owner_user_id IS NULL OR owner_user_id=me) FOR SHARE;
    IF NOT FOUND THEN RETURN '{"outcome":"version"}'; END IF;
  END IF;
  IF writing AND (p_line IS NULL OR p_line<0 OR p_stamp IS NULL OR p_action IS NULL
      OR p_action NOT IN ('apply','keep','undo','recheck')) THEN RETURN NULL; END IF;

  -- A draft already in review at deployment has no request snapshot. Permit a
  -- first explicit decision on a still empty sheet only. No backfill on read.
  IF r.count_start IS NULL AND NOT EXISTS (SELECT FROM public.bids_count_rows x
    WHERE x.bid_id=p_bid AND x.bid_version_id IS NOT DISTINCT FROM p_version) THEN
    r.count_start:='{}';
  END IF;

  FOR item,i IN SELECT value,(ordinality-1)::int FROM jsonb_array_elements(r.result->'lines')
      WITH ORDINALITY WHERE NOT writing OR ordinality-1=p_line
  LOOP
    k:=lower(trim(item->>'name')); n:=(item->>'count')::integer; page_no:=item->>'page';
    block:=NULL; checked:=NULL; fingerprint:=NULL; c:=NULL;
    SELECT value INTO prior FROM jsonb_array_elements(r.count_log) WITH ORDINALITY
      WHERE (value->>'line')::int=i ORDER BY ordinality DESC LIMIT 1;
    IF writing THEN
      PERFORM 1 FROM public.bids_count_rows x WHERE x.bid_id=p_bid
        AND x.bid_version_id IS NOT DISTINCT FROM p_version AND lower(trim(x.fixture))=k
        ORDER BY x.id FOR UPDATE;
    END IF;
    SELECT count(*),min(x.id::text)::uuid INTO matches,target FROM public.bids_count_rows x
      WHERE x.bid_id=p_bid AND x.bid_version_id IS NOT DISTINCT FROM p_version AND lower(trim(x.fixture))=k;
    IF matches=1 THEN
      SELECT * INTO c FROM public.bids_count_rows WHERE id=target;
      SELECT md5(to_jsonb(x)::text || x.xmin::text) INTO fingerprint FROM public.bids_count_rows x WHERE x.id=target;
    END IF;
    IF r.count_start IS NULL THEN block:='legacy';
    ELSIF matches>1 OR (SELECT count(*) FROM jsonb_array_elements(r.result->'lines') l WHERE lower(trim(l->>'name'))=k)<>1
      THEN block:='multiple';
    ELSIF EXISTS (SELECT FROM jsonb_each(r.count_start) WHERE value->>'name'=k AND key::uuid IS DISTINCT FROM c.id) THEN block:='replaced';
    ELSIF c.id IS NOT NULL AND (c.unit IS DISTINCT FROM 'ea' OR c.split_material_cents IS NOT NULL OR coalesce(c.kind,'fixture')<>'fixture'
      OR nullif(trim(c.group_tag),'') IS NOT NULL OR c.percent_rule IS NOT NULL
      OR c.source_shares IS NOT NULL OR nullif(trim(c.plan_tag),'') IS NOT NULL
      OR lower(trim(coalesce(c.page,''))) NOT IN (page_no,'pdf '||page_no)
        AND NOT (lower(trim(coalesce(c.page,'')))='p'||page_no AND
          lower(item->>'source') ~ ('(^|[^a-z0-9])p'||page_no||'([^a-z0-9]|$)')))
      THEN block:='scope';
    END IF;
    changed:=c.id IS NOT NULL AND fingerprint IS DISTINCT FROM (r.count_start->c.id::text->>'stamp');
    IF block IS NULL AND prior->>'after' IS NOT DISTINCT FROM fingerprint AND prior->>'action' IN ('apply','keep') THEN
      checked:=prior->>'action';
    END IF;
    stamp:=md5(jsonb_build_array(r.event_id,i,fingerprint,block,prior->>'receipt')::text);
    IF NOT writing THEN
      response:=response||jsonb_build_array(jsonb_build_object('stamp',stamp,'row',c.id,'have',c.count,
        'changed',changed AND checked IS NULL,'decision',checked,'block',block));
      CONTINUE;
    END IF;
    IF stamp<>p_stamp OR block IS NOT NULL THEN RETURN '{"outcome":"changed"}'; END IF;
    before_count:=c.count;
    IF p_action='apply' AND checked IS NULL AND c.count IS DISTINCT FROM n THEN
      IF c.id IS NULL THEN
        INSERT INTO public.bids_count_rows(bid_id,bid_version_id,fixture,count,page,unit,sequence_order)
        VALUES (p_bid,p_version,trim(item->>'name'),n,'PDF '||page_no,'ea',
          (SELECT coalesce(max(sequence_order),0)+1 FROM public.bids_count_rows WHERE bid_id=p_bid))
        RETURNING * INTO STRICT c;
      ELSE
        UPDATE public.bids_count_rows SET count=n WHERE id=c.id RETURNING * INTO STRICT c;
      END IF;
    ELSIF p_action='undo' AND checked='apply' AND c.id IS NOT NULL THEN
      IF prior->>'before' IS NULL THEN
        IF public.astra_count_attached(c.id) THEN RETURN '{"outcome":"attached"}'; END IF;
        DELETE FROM public.bids_count_rows WHERE id=c.id RETURNING * INTO STRICT c;
      ELSE
        UPDATE public.bids_count_rows SET count=(prior->>'before')::numeric WHERE id=c.id RETURNING * INTO STRICT c;
      END IF;
    ELSIF (p_action='keep' AND checked IS NULL) OR (p_action='recheck' AND checked='keep') THEN
      NULL;
    ELSE
      RETURN '{"outcome":"changed"}';
    END IF;
    SELECT md5(to_jsonb(x)::text || x.xmin::text) INTO fingerprint FROM public.bids_count_rows x WHERE x.id=c.id;
    UPDATE public.astra_runs SET count_start=r.count_start, count_log=count_log||jsonb_build_array(jsonb_build_object(
      'receipt',gen_random_uuid(),'line',i,'action',p_action,'at',clock_timestamp(),'by',me,
      'version',p_version,'row',c.id,'before',before_count,'quantity',CASE WHEN fingerprint IS NOT NULL THEN c.count END,'after',fingerprint,'event',p_event))
      WHERE id=r.id;
    RETURN '{"outcome":"saved"}';
  END LOOP;
  IF writing THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('outcome','ready','lines',response);
END;
$$;
REVOKE ALL ON FUNCTION public.astra_counts(uuid,uuid,uuid,text,integer,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.astra_counts(uuid,uuid,uuid,text,integer,text) TO authenticated;
