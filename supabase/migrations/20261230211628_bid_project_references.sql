SET lock_timeout = '3s';

-- Independent of the bid so that entering a source never counts as bid activity.
CREATE TABLE IF NOT EXISTS public.bid_project_references (
  bid_id uuid PRIMARY KEY REFERENCES public.bids(id) ON DELETE CASCADE,
  declared numeric(15,2) NOT NULL CHECK (declared > 0 AND declared < 10000000000000),
  source text NOT NULL CHECK (source IN ('Issued','Application','State estimate','Owner estimate')),
  reference text NOT NULL CHECK (char_length(btrim(reference)) BETWEEN 1 AND 96 AND char_length(reference) <= 96),
  verified boolean NOT NULL DEFAULT false,
  revision uuid NOT NULL DEFAULT gen_random_uuid(),
  saved_at timestamptz NOT NULL DEFAULT now(),
  saved_by uuid NOT NULL DEFAULT auth.uid()
);
ALTER TABLE public.bid_project_references ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bid_project_references FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT (bid_id, declared, source, reference, verified), UPDATE (declared, source, reference, verified) ON public.bid_project_references TO authenticated;

-- The bid must also pass its own read policies. All actions stay in the human plumbing division.
DROP POLICY IF EXISTS project_ref_scope ON public.bid_project_references;
CREATE POLICY project_ref_scope ON public.bid_project_references AS RESTRICTIVE FOR ALL TO authenticated
USING ((SELECT public.user_can_research_permits()) AND EXISTS (
  SELECT FROM public.bids b JOIN public.service_types t ON t.id = b.service_type_id
  WHERE b.id = bid_id AND lower(t.name) = 'plumbing' AND b.twin_source_bid_id IS NULL
    AND b.adopted_into_bid_id IS NULL AND btrim(coalesce(b.project_name,'')) !~* '^zz'
));
DROP POLICY IF EXISTS project_ref_read ON public.bid_project_references;
CREATE POLICY project_ref_read ON public.bid_project_references FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS project_ref_write ON public.bid_project_references;
CREATE POLICY project_ref_write ON public.bid_project_references FOR INSERT TO authenticated WITH CHECK (
  (SELECT public.is_dev()) OR (EXISTS (
    SELECT FROM public.bids b WHERE b.id = bid_id AND
      (b.estimator_id IS NULL OR auth.uid() IN (b.estimator_id,b.account_manager_id))
  ))
);
DROP POLICY IF EXISTS project_ref_correct ON public.bid_project_references;
CREATE POLICY project_ref_correct ON public.bid_project_references FOR UPDATE TO authenticated USING (
  (SELECT public.is_dev()) OR EXISTS (
    SELECT FROM public.bids b WHERE b.id = bid_id AND
      (b.estimator_id IS NULL OR auth.uid() IN (b.estimator_id,b.account_manager_id))
  )
);

CREATE OR REPLACE FUNCTION public.stamp_bid_project_references() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  NEW.revision := gen_random_uuid();
  NEW.saved_by := auth.uid();
  NEW.saved_at := now();
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.stamp_bid_project_references() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER stamp_bid_project_references BEFORE INSERT OR UPDATE ON public.bid_project_references
FOR EACH ROW EXECUTE FUNCTION public.stamp_bid_project_references();

-- No DELETE grant. A correction can be marked unverified without losing its source.
SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
