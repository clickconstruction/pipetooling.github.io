SET lock_timeout = '3s';

-- Independent of the bid so that classification never counts as bid activity.
CREATE TABLE IF NOT EXISTS public.bid_plumbing_labels (
  bid_id uuid PRIMARY KEY REFERENCES public.bids(id) ON DELETE CASCADE,
  category text CHECK (category IN ('Oil change','Veterinary','Healthcare','Fitness & personal care',
    'School & college','Residential','Commercial shell','Food & beverage','Retail & fuel',
    'Auto & equipment','Office & banking','Industrial & storage','Parks & community','Hospitality & leisure')),
  work text CHECK (work IN ('New','Remodel','Mixed / other')),
  seed jsonb CHECK (jsonb_typeof(seed) = 'array' AND jsonb_array_length(seed) = 2 AND octet_length(seed::text) <= 12000),
  revision uuid NOT NULL DEFAULT gen_random_uuid(),
  saved_at timestamptz NOT NULL DEFAULT now(),
  saved_by uuid NOT NULL DEFAULT auth.uid(),
  reviewed boolean NOT NULL DEFAULT true
);
ALTER TABLE public.bid_plumbing_labels ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bid_plumbing_labels FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT (bid_id, category, work, seed), UPDATE (category, work) ON public.bid_plumbing_labels TO authenticated;

-- The bid must also pass its own read policies. All actions stay in the human plumbing division.
DROP POLICY IF EXISTS label_scope ON public.bid_plumbing_labels;
CREATE POLICY label_scope ON public.bid_plumbing_labels AS RESTRICTIVE FOR ALL TO authenticated
USING ((SELECT public.user_can_research_permits()) AND EXISTS (
  SELECT FROM public.bids b JOIN public.service_types t ON t.id = b.service_type_id
  WHERE b.id = bid_id AND lower(t.name) = 'plumbing' AND b.twin_source_bid_id IS NULL
    AND b.adopted_into_bid_id IS NULL AND btrim(coalesce(b.project_name,'')) !~* '^zz'
));
DROP POLICY IF EXISTS label_read ON public.bid_plumbing_labels;
CREATE POLICY label_read ON public.bid_plumbing_labels FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS label_write ON public.bid_plumbing_labels;
CREATE POLICY label_write ON public.bid_plumbing_labels FOR INSERT TO authenticated WITH CHECK (
  (SELECT public.is_dev()) OR (seed IS NULL AND EXISTS (
    SELECT FROM public.bids b WHERE b.id = bid_id AND
      (b.estimator_id IS NULL OR auth.uid() IN (b.estimator_id,b.account_manager_id))
  ))
);
DROP POLICY IF EXISTS label_correct ON public.bid_plumbing_labels;
CREATE POLICY label_correct ON public.bid_plumbing_labels FOR UPDATE TO authenticated USING (
  (SELECT public.is_dev()) OR EXISTS (
    SELECT FROM public.bids b WHERE b.id = bid_id AND
      (b.estimator_id IS NULL OR auth.uid() IN (b.estimator_id,b.account_manager_id))
  )
);

CREATE OR REPLACE FUNCTION public.stamp_bid_plumbing_labels() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  NEW.revision := gen_random_uuid();
  NEW.saved_by := auth.uid();
  NEW.saved_at := now();
  NEW.reviewed := TG_OP = 'UPDATE' OR NEW.seed IS NULL;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.stamp_bid_plumbing_labels() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER stamp_bid_plumbing_labels BEFORE INSERT OR UPDATE ON public.bid_plumbing_labels
FOR EACH ROW EXECUTE FUNCTION public.stamp_bid_plumbing_labels();

-- Private import, never an update. The caller supplies only reduced field clues,
-- no plan text, filenames, amounts, project names, addresses or customer data.
CREATE OR REPLACE FUNCTION public.seed_bid_plumbing_labels(p_rows jsonb, p_apply boolean DEFAULT false)
RETURNS TABLE (eligible integer, types integer, scopes integer, added integer)
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_dev() IS NOT TRUE OR public.user_can_research_permits() IS NOT TRUE THEN
    RAISE EXCEPTION 'Developer access required' USING ERRCODE = '42501';
  END IF;
  IF jsonb_array_length(p_rows) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Invalid import size'; END IF;
  RETURN QUERY
    WITH incoming AS (
      SELECT b.id, x.fields,
        CASE WHEN x.fields->0->>'state' IN ('clear','reviewed') THEN x.fields->0->>'v' END AS category,
        CASE WHEN x.fields->1->>'state' = 'reviewed' THEN x.fields->1->>'v' END AS work
      FROM jsonb_to_recordset(p_rows) AS x(id uuid, stamp timestamptz, fields jsonb)
      JOIN public.bids b ON b.id = x.id AND b.updated_at IS NOT DISTINCT FROM x.stamp
      JOIN public.service_types t ON t.id = b.service_type_id
      WHERE lower(t.name) = 'plumbing' AND b.adopted_into_bid_id IS NULL AND b.twin_source_bid_id IS NULL
        AND btrim(coalesce(b.project_name,'')) !~* '^zz'
        AND NOT EXISTS (SELECT FROM public.bid_plumbing_labels l WHERE l.bid_id = b.id)
    ), saved AS (
      INSERT INTO public.bid_plumbing_labels (bid_id,category,work,seed)
      SELECT i.id,i.category,i.work,i.fields FROM incoming i WHERE p_apply
      ON CONFLICT (bid_id) DO NOTHING RETURNING bid_id
    )
    SELECT count(*)::int, count(i.category)::int, count(i.work)::int, (SELECT count(*)::int FROM saved)
    FROM incoming i;
END $$;
REVOKE ALL ON FUNCTION public.seed_bid_plumbing_labels(jsonb,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seed_bid_plumbing_labels(jsonb,boolean) TO authenticated;

SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
