SET lock_timeout = '3s';

-- No customer, job, paper or historical mailing is rewritten on installation.
-- The property clock is shared. Link/override clocks and attestations belong to one job.
ALTER TABLE public.customer_addresses ADD COLUMN IF NOT EXISTS owner_review_changed_at timestamptz;
ALTER TABLE public.customer_addresses ADD COLUMN IF NOT EXISTS owner_review_current boolean;

-- Mark existing desk papers without updating any rows. Legacy pending papers
-- have no bound recipient snapshot, even when updated_at was never maintained.
ALTER TABLE public.job_lien_desk_items ADD COLUMN IF NOT EXISTS owner_review_legacy boolean NOT NULL DEFAULT true;
ALTER TABLE public.job_lien_desk_items ALTER COLUMN owner_review_legacy SET DEFAULT false;

CREATE TABLE IF NOT EXISTS public.lien_owner_reviews (
  job_id uuid PRIMARY KEY REFERENCES public.jobs_ledger(id) ON DELETE CASCADE,
  changed_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  property_id uuid,
  property_change timestamptz
);
ALTER TABLE public.lien_owner_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.lien_owner_reviews FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.lien_owner_reviews TO authenticated, service_role;
DROP POLICY IF EXISTS lien_owner_office ON public.lien_owner_reviews;
CREATE POLICY lien_owner_office ON public.lien_owner_reviews FOR SELECT TO authenticated
  USING ((SELECT public.is_master_or_dev()) OR (SELECT public.is_assistant()));

-- Keep punctuation and unit numbers. Ignore case and whitespace only.
CREATE OR REPLACE FUNCTION public.lien_owner_norm(VARIADIC parts text[]) RETURNS text[]
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = pg_catalog AS $$
  SELECT ARRAY(SELECT lower(btrim(regexp_replace(coalesce(t,''), '[[:space:]]+', ' ', 'g'))) FROM unnest(parts) t)
$$;

CREATE OR REPLACE FUNCTION public.lien_property_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF TG_OP = 'INSERT' OR
     lien_owner_norm(NEW.owner_mode, NEW.owner_name, NEW.owner_company, NEW.owner_mailing_address,
       NEW.address, NEW.county, NEW.legal_description, NEW.parcel_id, NEW.parcel_source, NEW.customer_id::text)
     IS DISTINCT FROM
     lien_owner_norm(OLD.owner_mode, OLD.owner_name, OLD.owner_company, OLD.owner_mailing_address,
       OLD.address, OLD.county, OLD.legal_description, OLD.parcel_id, OLD.parcel_source, OLD.customer_id::text)
  THEN
    NEW.owner_confirmed_at := NULL;
    NEW.owner_confirmed_by := NULL;
    NEW.owner_review_current := false;
    NEW.owner_review_changed_at := clock_timestamp();
  ELSE
    -- Freeze legacy evidence on the first later write. A phone/note edit tomorrow
    -- must not make a clean legacy row suspect, or launder a suspect one.
    NEW.owner_review_current := coalesce(OLD.owner_review_current,
      OLD.owner_confirmed_by IS NOT NULL AND OLD.updated_at <= OLD.owner_confirmed_at, false);
    NEW.owner_review_changed_at := OLD.owner_review_changed_at;
    IF OLD.owner_review_current IS NULL AND NOT NEW.owner_review_current THEN
      NEW.owner_review_changed_at := coalesce(OLD.updated_at, clock_timestamp());
    END IF;
    IF current_setting('app.lien_review_property', true) = NEW.id::text AND auth.uid() IS NOT NULL THEN
      NEW.owner_review_current := true;
      NEW.owner_confirmed_at := clock_timestamp();
      NEW.owner_confirmed_by := auth.uid();
    ELSIF OLD.owner_confirmed_at IS NOT NULL AND NEW.owner_confirmed_at IS NULL THEN
      NEW.owner_review_current := false;
      NEW.owner_review_changed_at := clock_timestamp();
      NEW.owner_confirmed_by := NULL;
    ELSE
      -- API payloads (including stale forms and upserts) cannot issue attestations.
      NEW.owner_confirmed_at := OLD.owner_confirmed_at;
      NEW.owner_confirmed_by := OLD.owner_confirmed_by;
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS lien_property_guard ON public.customer_addresses;
CREATE TRIGGER lien_property_guard BEFORE INSERT OR UPDATE ON public.customer_addresses
  FOR EACH ROW EXECUTE FUNCTION public.lien_property_guard();

-- The old AND new job lose the override's review if the override moves. Deletion
-- must not revive a previous review. No update of jobs_ledger on an override edit.
CREATE OR REPLACE FUNCTION public.lien_owner_link_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE ids uuid[];
BEGIN
  IF TG_TABLE_NAME = 'jobs_ledger' THEN
    IF TG_OP = 'INSERT' AND NEW.customer_address_id IS NULL THEN RETURN NEW; END IF;
    IF TG_OP = 'UPDATE' AND NEW.customer_address_id IS NOT DISTINCT FROM OLD.customer_address_id
      AND lien_owner_norm(NEW.job_address) = lien_owner_norm(OLD.job_address) THEN RETURN NEW; END IF;
    ids := ARRAY[NEW.id];
  ELSIF TG_TABLE_NAME = 'job_lien_desk_items' THEN
    -- A per-notice mailing override is a separate destination. The recipient
    -- editor can save evidence, but it cannot approve a different owner.
    IF NEW.kind NOT IN ('notice_53_056','retainage_53_057') OR NEW.voided_at IS NOT NULL
      OR NEW.status IN ('sent','missed') THEN RETURN NULL; END IF;
    IF NEW.fields #> '{noticeRecipients,owner}' IS NULL AND OLD.fields #> '{noticeRecipients,owner}' IS NULL THEN RETURN NULL; END IF;
    IF TG_OP='UPDATE' AND NEW.job_id=OLD.job_id AND OLD.voided_at IS NULL AND OLD.status NOT IN ('sent','missed')
      AND lien_owner_norm(NEW.fields #>> '{noticeRecipients,owner,name}',NEW.fields #>> '{noticeRecipients,owner,address}')
        = lien_owner_norm(OLD.fields #>> '{noticeRecipients,owner,name}',OLD.fields #>> '{noticeRecipients,owner,address}')
    THEN RETURN NULL; END IF;
    ids := ARRAY[NEW.job_id];
  ELSE
    IF TG_OP = 'UPDATE' AND NEW.job_id = OLD.job_id AND
      lien_owner_norm(NEW.owner_mode, NEW.owner_name, NEW.company_name, NEW.mailing_address) =
      lien_owner_norm(OLD.owner_mode, OLD.owner_name, OLD.company_name, OLD.mailing_address) THEN RETURN NEW; END IF;
    IF TG_OP = 'INSERT' AND lien_owner_norm(NEW.owner_name, NEW.company_name, NEW.mailing_address) = ARRAY['','',''] THEN RETURN NEW; END IF;
    IF TG_OP = 'DELETE' AND lien_owner_norm(OLD.owner_name, OLD.company_name, OLD.mailing_address) = ARRAY['','',''] THEN RETURN OLD; END IF;
    ids := ARRAY[OLD.job_id, NEW.job_id];
  END IF;
  INSERT INTO public.lien_owner_reviews(job_id, changed_at)
    SELECT id, clock_timestamp() FROM public.jobs_ledger WHERE id = ANY(ids)
    ON CONFLICT (job_id) DO UPDATE SET changed_at = excluded.changed_at, reviewed_at = NULL, reviewed_by = NULL;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.lien_owner_link_guard() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS lien_owner_link_guard ON public.jobs_ledger;
CREATE TRIGGER lien_owner_link_guard AFTER INSERT OR UPDATE OF customer_address_id, job_address ON public.jobs_ledger
  FOR EACH ROW EXECUTE FUNCTION public.lien_owner_link_guard();
DROP TRIGGER IF EXISTS lien_owner_override_guard ON public.job_property_owners;
CREATE TRIGGER lien_owner_override_guard AFTER INSERT OR UPDATE OR DELETE ON public.job_property_owners
  FOR EACH ROW EXECUTE FUNCTION public.lien_owner_link_guard();

DROP TRIGGER IF EXISTS lien_owner_notice_guard ON public.job_lien_desk_items;
CREATE TRIGGER lien_owner_notice_guard AFTER INSERT OR UPDATE ON public.job_lien_desk_items
  FOR EACH ROW EXECUTE FUNCTION public.lien_owner_link_guard();

-- RLS applies to each read. A job review binds both clocks. A prior, attributable
-- property confirmation can cover an unchanged exact site only, never an override.
CREATE OR REPLACE FUNCTION public.lien_owner_review(p_job_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public, pg_temp AS $$
WITH facts AS (
  SELECT j.id, j.job_address, a.id aid, a.address, a.county, a.parcel_id, a.parcel_source, a.legal_description,
    a.owner_confirmed_at, a.owner_review_changed_at,
    coalesce(a.owner_review_current, a.owner_confirmed_by IS NOT NULL AND a.updated_at <= a.owner_confirmed_at, false) trusted,
    CASE WHEN a.owner_review_current IS NULL AND NOT coalesce(a.owner_confirmed_by IS NOT NULL AND a.updated_at <= a.owner_confirmed_at, false)
      THEN a.updated_at END suspect,
    r.job_id rid, r.reviewed_at, r.changed_at, r.property_id, r.property_change,
    ov.active,
    CASE WHEN ov.active THEN o.owner_mode ELSE a.owner_mode END mode,
    CASE WHEN ov.active THEN o.owner_name ELSE a.owner_name END name,
    CASE WHEN ov.active THEN o.company_name ELSE a.owner_company END company,
    CASE WHEN ov.active THEN o.mailing_address ELSE a.owner_mailing_address END mailing
  FROM public.jobs_ledger j
  LEFT JOIN public.customer_addresses a ON a.id = j.customer_address_id
  LEFT JOIN public.job_property_owners o ON o.job_id = j.id
  LEFT JOIN public.lien_owner_reviews r ON r.job_id = j.id
  CROSS JOIN LATERAL (SELECT lien_owner_norm(o.owner_name,o.company_name,o.mailing_address) <> ARRAY['','',''] active) ov
  WHERE j.id = p_job_id AND (public.is_master_or_dev() OR public.is_assistant() OR auth.role() = 'service_role')
), verdict AS (
  -- A fresh job review establishes the earliest safe preparation time for
  -- paper with no reliable historical edit clock. A repeat on ready data is a no-op.
  SELECT *, greatest(changed_at, owner_review_changed_at, suspect, reviewed_at) changed,
    NOT ('' = ANY(lien_owner_norm(address, job_address, parcel_id, mailing))) AND lien_owner_norm(name,company) <> ARRAY['',''] complete,
    CASE WHEN property_id = aid AND property_change IS NOT DISTINCT FROM coalesce(owner_review_changed_at,suspect)
           AND (active OR trusted) THEN reviewed_at
         WHEN rid IS NULL AND NOT active AND trusted AND owner_review_changed_at IS NULL
           AND NOT EXISTS (SELECT 1 FROM public.job_lien_desk_items i WHERE i.job_id=facts.id
             AND i.owner_review_legacy AND i.voided_at IS NULL AND i.status NOT IN ('sent','missed')
             AND i.kind IN ('notice_53_056','retainage_53_057'))
           AND lien_owner_norm(address) = lien_owner_norm(job_address) THEN owner_confirmed_at END confirmed
  FROM facts
)
SELECT jsonb_build_object(
  'ready', complete AND confirmed IS NOT NULL, 'complete', complete, 'confirmed_at', confirmed, 'changed_at', changed,
  'snapshot', jsonb_build_object('property',aid,'site',address,'job',job_address,'county',county,'parcel',parcel_id,
    'source',parcel_source,'legal',legal_description,'override',active,'mode',mode,'name',name,'company',company,'mailing',mailing,
    'notice_owners', (SELECT coalesce(jsonb_object_agg(i.id, jsonb_build_object('kind', i.kind,
      'name',i.fields #>> '{noticeRecipients,owner,name}', 'address',i.fields #>> '{noticeRecipients,owner,address}')), '{}'::jsonb)
      FROM public.job_lien_desk_items i WHERE i.job_id=verdict.id AND i.voided_at IS NULL AND i.status NOT IN ('sent','missed')
      AND i.kind IN ('notice_53_056','retainage_53_057') AND i.fields #> '{noticeRecipients,owner}' IS NOT NULL),
    'link_revision',changed_at,'property_revision',coalesce(owner_review_changed_at,suspect)),
  'stale_paper', EXISTS (SELECT 1 FROM public.job_lien_desk_items i WHERE i.job_id = verdict.id
    AND i.kind IN ('notice_53_056','retainage_53_057') AND i.voided_at IS NULL AND i.status NOT IN ('sent','missed')
    AND (i.signed_at < changed OR i.printed_at < changed))
) FROM verdict
$$;
REVOKE ALL ON FUNCTION public.lien_owner_review(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lien_owner_review(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.lien_owner_reviews_for_jobs(p_jobs uuid[]) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
  SELECT jsonb_object_agg(id, public.lien_owner_review(id)) FROM unnest(p_jobs) id
$$;
REVOKE ALL ON FUNCTION public.lien_owner_reviews_for_jobs(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lien_owner_reviews_for_jobs(uuid[]) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.confirm_lien_owner(p_job_id uuid, p_snapshot jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE a uuid; v jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT coalesce(public.is_master_or_dev() OR public.is_assistant(), false)
    OR public.is_read_only() OR public.is_digital_twin() OR public.caller_is_archived() THEN
    RAISE EXCEPTION 'Only an active office user can review a property';
  END IF;
  SELECT customer_address_id INTO a FROM public.jobs_ledger WHERE id=p_job_id FOR UPDATE;
  PERFORM 1 FROM public.customer_addresses WHERE id=a FOR UPDATE;
  PERFORM 1 FROM public.job_property_owners WHERE job_id=p_job_id FOR UPDATE;
  PERFORM 1 FROM public.job_lien_desk_items WHERE job_id=p_job_id AND voided_at IS NULL
    AND status NOT IN ('sent','missed') ORDER BY id FOR UPDATE;
  v := public.lien_owner_review(p_job_id);
  IF a IS NULL OR v IS NULL OR v->'snapshot' IS DISTINCT FROM p_snapshot THEN
    RAISE EXCEPTION 'The property or owner changed. Refresh and review again.';
  END IF;
  IF NOT (v->>'complete')::boolean THEN RAISE EXCEPTION 'Check the job address, parcel, owner and mailing address first.'; END IF;
  IF (v->>'ready')::boolean THEN RETURN; END IF;
  -- Another job can already have reviewed this property. Preserve the real
  -- confirmation date and reviewer in that case. The job still gets its own review.
  IF NOT (p_snapshot->>'override')::boolean AND NOT EXISTS (
    SELECT 1 FROM public.customer_addresses WHERE id=a
      AND coalesce(owner_review_current, owner_confirmed_by IS NOT NULL AND updated_at <= owner_confirmed_at, false)
  ) THEN
    PERFORM set_config('app.lien_review_property', a::text, true);
    UPDATE public.customer_addresses SET owner_confirmed_at=clock_timestamp() WHERE id=a;
    PERFORM set_config('app.lien_review_property', '', true);
  END IF;
  INSERT INTO public.lien_owner_reviews(job_id,property_id,property_change,reviewed_at,reviewed_by)
    SELECT p_job_id,a,coalesce(owner_review_changed_at,(p_snapshot->>'property_revision')::timestamptz),
      clock_timestamp(),auth.uid() FROM public.customer_addresses WHERE id=a
  ON CONFLICT (job_id) DO UPDATE SET property_id=a, property_change=excluded.property_change,
    reviewed_at=excluded.reviewed_at, reviewed_by=excluded.reviewed_by;
END $$;
REVOKE ALL ON FUNCTION public.confirm_lien_owner(uuid,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_lien_owner(uuid,jsonb) TO authenticated;

-- Gate delivery separately from the data review: reconfirming the new owner does
-- not fix old paper. An explicit by-hand record or application of existing evidence
-- records history only. Never rejudge a sent item or amendments to a filing.
CREATE OR REPLACE FUNCTION public.lien_notice_dispatch_ready(p_job_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
  SELECT coalesce((v->>'ready')::boolean AND NOT (v->>'stale_paper')::boolean, false)
  FROM (SELECT public.lien_owner_review(p_job_id) v) s
$$;
REVOKE ALL ON FUNCTION public.lien_notice_dispatch_ready(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lien_notice_dispatch_ready(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.guard_lien_notice_delivery() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.kind NOT IN ('notice_53_056','retainage_53_057') OR NEW.voided_at IS NOT NULL THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME='job_lien_filings' THEN
    IF NEW.applied_from IS NOT NULL THEN RETURN NEW; END IF;
    IF NEW.by_hand THEN
      IF coalesce(jsonb_array_length(NEW.sends),0)=0 OR EXISTS (
        SELECT 1 FROM jsonb_array_elements(NEW.sends) s
        WHERE nullif(s->>'sent_on','') IS NULL OR (s->>'sent_on')::date > public.app_today()
      ) THEN RAISE EXCEPTION 'Record the actual mailing day.'; END IF;
      RETURN NEW;
    END IF;
  ELSE
    IF TG_OP='UPDATE' THEN NEW.owner_review_legacy := OLD.owner_review_legacy; END IF;
    IF NEW.status = 'sent' AND EXISTS (SELECT 1 FROM public.job_lien_filings f
      WHERE f.id=NEW.sent_filing_id AND f.job_id=NEW.job_id AND f.kind=NEW.kind AND f.voided_at IS NULL) THEN
      RETURN NEW;
    END IF;
    -- Restoring a voided filing's old approval is history. The existing
    -- approval guard checks the tie. A fresh signature, print or send still checks review.
    IF TG_OP='UPDATE' AND OLD.status='sent' AND (NEW.status='sent' OR
      (NEW.status='approved' AND NEW.job_id=OLD.job_id AND NEW.printed_at IS NOT DISTINCT FROM OLD.printed_at
       AND NEW.signed_at IS NOT DISTINCT FROM OLD.signed_at AND NEW.sent_at IS NULL)) THEN RETURN NEW; END IF;
    IF NOT (
      (NEW.status IN ('approved','sent','awaiting_approval') AND NEW.status IS DISTINCT FROM OLD.status)
      OR (NEW.status='approved' AND NEW.job_id IS DISTINCT FROM OLD.job_id)
      OR (NEW.signed_at IS NOT NULL AND NEW.signed_at IS DISTINCT FROM OLD.signed_at)
      OR (NEW.printed_at IS NOT NULL AND NEW.printed_at IS DISTINCT FROM OLD.printed_at)
      OR (NEW.sent_at IS NOT NULL AND NEW.sent_at IS DISTINCT FROM OLD.sent_at)
    ) THEN RETURN NEW; END IF;
  END IF;
  IF NOT public.lien_notice_dispatch_ready(NEW.job_id) THEN
    RAISE EXCEPTION 'Review the owner, parcel and addresses on the Lien desk. Take back any outdated paper and sign again.';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_lien_notice_delivery ON public.job_lien_desk_items;
CREATE TRIGGER guard_lien_notice_delivery BEFORE INSERT OR UPDATE ON public.job_lien_desk_items
  FOR EACH ROW EXECUTE FUNCTION public.guard_lien_notice_delivery();
DROP TRIGGER IF EXISTS guard_lien_notice_delivery ON public.job_lien_filings;
CREATE TRIGGER guard_lien_notice_delivery BEFORE INSERT ON public.job_lien_filings
  FOR EACH ROW EXECUTE FUNCTION public.guard_lien_notice_delivery();

-- A prepared envelope may contain several jobs. Check all sources immediately
-- before the provider call, including a piece prepared before an owner edit.
CREATE OR REPLACE FUNCTION public.lien_mail_ready(p_job_id uuid, p_sources uuid[], p_prepared_at timestamptz)
RETURNS boolean LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
  WITH sources AS (
    SELECT unnest(p_sources) id
  ), jobs AS (
    SELECT coalesce(i.job_id, f.job_id) job_id FROM sources s
      LEFT JOIN public.job_lien_desk_items i ON i.id=s.id AND i.voided_at IS NULL
      LEFT JOIN public.job_lien_filings f ON f.id=s.id AND f.voided_at IS NULL
    UNION SELECT p_job_id WHERE p_job_id IS NOT NULL
  )
  SELECT coalesce(cardinality(p_sources)>0 AND bool_and(job_id IS NOT NULL AND
    (v->>'ready')::boolean IS TRUE AND (v->>'stale_paper')::boolean IS FALSE AND
    (p_prepared_at IS NULL OR v->>'changed_at' IS NULL OR p_prepared_at >= (v->>'changed_at')::timestamptz)), false)
  FROM jobs CROSS JOIN LATERAL (SELECT public.lien_owner_review(job_id) v) s
$$;
REVOKE ALL ON FUNCTION public.lien_mail_ready(uuid,uuid[],timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lien_mail_ready(uuid,uuid[],timestamptz) TO authenticated, service_role;

-- Amend only the owner predicate in the five current readers. Preserve their
-- grants, billing, clocks and role filters. Refuse drift instead of silently
-- leaving a reader on the old rule. Fix-ups still distinguishes presence from review.
DO $$
DECLARE
  fn regprocedure;
  body text;
  old_rule text := $rule$(
             COALESCE(btrim(jpo.mailing_address), '') <> ''
             OR (
               COALESCE(btrim(ca.owner_mailing_address), '') <> ''
               AND (COALESCE(btrim(ca.owner_name), '') <> '' OR COALESCE(btrim(ca.owner_company), '') <> '')
             )
           ) AS has_owner$rule$;
  new_rule text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['public.list_lien_notice_months(integer)'::regprocedure,
    'public.list_gc_unpaid_months(uuid)'::regprocedure,'public.lien_affidavit_days()'::regprocedure,
    'public.list_lien_retainage_windows(integer)'::regprocedure,'public.list_jobs_owner_to_confirm()'::regprocedure]
  LOOP
    IF fn = 'public.list_jobs_owner_to_confirm()'::regprocedure THEN
      old_rule := '(ca.owner_confirmed_at IS NOT NULL) AS owner_confirmed';
      new_rule := $rule$coalesce((public.lien_owner_review(j.id)->>'ready')::boolean, false) AS owner_confirmed$rule$;
    ELSIF fn = 'public.lien_affidavit_days()'::regprocedure THEN
      new_rule := $rule$coalesce((public.lien_owner_review(j.id)->>'ready')::boolean, false) AS has_owner$rule$;
    ELSE
      new_rule := 'public.lien_notice_dispatch_ready(j.id) AS has_owner';
    END IF;
    body := pg_get_functiondef(fn);
    IF position(new_rule IN body)>0 THEN CONTINUE; END IF;
    IF position(old_rule IN body)=0 THEN RAISE EXCEPTION 'Unexpected owner predicate on %',fn; END IF;
    EXECUTE replace(body, old_rule, new_rule);
  END LOOP;
END $$;

-- A revision clock is not a property fact. Otherwise two equivalent addresses
-- created at different instants can never fold together in a customer merge.
DO $$
DECLARE
  fn regprocedure := to_regprocedure('public.merge_customers_exceptions(uuid,uuid)');
  body text := pg_get_functiondef(fn);
  old_rule text := $rule$to_jsonb(v) - ARRAY['id', 'customer_id', 'address', 'is_primary', 'sequence_order', 'created_at', 'updated_at']$rule$;
  new_rule text := old_rule || $rule$ - 'owner_review_changed_at' - 'owner_review_current'$rule$;
BEGIN
  IF fn IS NULL OR position(new_rule IN body)>0 THEN RETURN; END IF;
  IF position(old_rule IN body)=0 THEN RAISE EXCEPTION 'Unexpected property comparison in %',fn; END IF;
  EXECUTE replace(body, old_rule, new_rule);
END $$;

SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
