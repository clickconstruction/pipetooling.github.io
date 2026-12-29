SET lock_timeout = '3s';

-- Null retains automatic Collections grouping. Only the reviewed financial
-- selection is office-readable. Archive choices and history stay private.
ALTER TABLE public.legal_matters ADD COLUMN IF NOT EXISTS claim_job_ids uuid[];

CREATE TABLE IF NOT EXISTS matter_scope_private.claim_changes (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  matter_id uuid NOT NULL,
  actor uuid NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now(),
  prior_ids uuid[] NOT NULL,
  claim_ids uuid[] NOT NULL,
  evidence_ids uuid[] NOT NULL,
  retained_ids uuid[] NOT NULL,
  review_hash text NOT NULL
);
CREATE INDEX IF NOT EXISTS claim_changes_matter_idx ON matter_scope_private.claim_changes(matter_id,seq DESC);
ALTER TABLE matter_scope_private.claim_changes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON matter_scope_private.claim_changes FROM PUBLIC, anon, authenticated, service_role;

-- An old client, an open browser tab or a later packet write must never
-- silently put an excluded job back, or drop a reviewed job. An AFTER
-- insert check lets unchanged INSERT ... ON CONFLICT DO NOTHING pass.
CREATE OR REPLACE FUNCTION matter_scope_private.check_claim_link()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF TG_OP <> 'INSERT' AND EXISTS (
    SELECT FROM public.legal_matters m WHERE m.id = OLD.matter_id AND OLD.job_id = ANY(m.claim_job_ids)
  ) THEN RAISE EXCEPTION 'Claim selection changed. Reload Manage jobs.'; END IF;
  IF TG_OP <> 'DELETE' AND EXISTS (
    SELECT FROM public.legal_matters m WHERE m.id = NEW.matter_id AND NOT NEW.job_id = ANY(m.claim_job_ids)
  ) THEN RAISE EXCEPTION 'Claim selection changed. Reload Manage jobs.'; END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION matter_scope_private.check_claim_link() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS legal_check_claim_link ON public.legal_matter_jobs;
CREATE TRIGGER legal_check_claim_link AFTER INSERT OR UPDATE OF job_id,matter_id OR DELETE ON public.legal_matter_jobs
FOR EACH ROW EXECUTE FUNCTION matter_scope_private.check_claim_link();

-- Reject a stale release if the payer has changed after the review.
CREATE OR REPLACE FUNCTION matter_scope_private.check_claim_payer()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF NEW.claim_job_ids IS NOT NULL AND (
    NEW.payer_key IS DISTINCT FROM OLD.payer_key OR NEW.customer_id IS DISTINCT FROM OLD.customer_id
    OR (NEW.stage='referred' AND NEW.stage IS DISTINCT FROM OLD.stage AND
      (SELECT count(*) FROM public.jobs_ledger j WHERE j.id=ANY(NEW.claim_job_ids)
        AND j.uncollectible_at IS NULL AND matter_scope_private.payer(j)=NEW.payer_key AND public.can_read_job_activity(j.id,true))
        <> cardinality(NEW.claim_job_ids))
  ) THEN RAISE EXCEPTION 'Check the payer and jobs before release.'; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION matter_scope_private.check_claim_payer() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS legal_check_claim_payer ON public.legal_matters;
CREATE TRIGGER legal_check_claim_payer BEFORE UPDATE OF stage,payer_key,customer_id ON public.legal_matters
FOR EACH ROW EXECUTE FUNCTION matter_scope_private.check_claim_payer();

-- list -> plan -> apply. Scope is explicit and never inferred from a name,
-- address, balance, bid or shared site. Use the existing owner-only archive
-- transaction for additive preservation. No new source grants or mail import.
CREATE OR REPLACE FUNCTION public.legal_claim_jobs(p_action text,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  actor uuid := auth.uid();
  applying boolean := p_action='apply';
  base public.jobs_ledger%ROWTYPE;
  payer uuid;
  pkey text;
  m public.legal_matters%ROWTYPE;
  last_change matter_scope_private.claim_changes%ROWTYPE;
  archive_ids uuid[] := '{}';
  current_ids uuid[];
  choices jsonb;
  state_ jsonb;
  request_ jsonb;
  proposed uuid[];
  evidence uuid[];
  wanted uuid[];
  planned jsonb;
  result_ jsonb;
  fingerprint text;
  stamp text;
  secret_ bytea;
BEGIN
  IF applying THEN PERFORM 1 FROM public.users WHERE id=actor FOR SHARE; END IF;
  IF matter_scope_private.active_dev() IS NOT TRUE THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
  END IF;
  IF p_action IS NULL OR p_action NOT IN ('list','plan','apply') OR jsonb_typeof(p_input) IS DISTINCT FROM 'object'
    OR p_input - ARRAY['job_id','claim_ids','evidence_ids','revision','plan_hash'] <> '{}' THEN
    RAISE EXCEPTION 'Invalid job review';
  END IF;
  SELECT * INTO base FROM public.jobs_ledger WHERE id=(p_input->>'job_id')::uuid;
  IF NOT FOUND OR public.can_read_job_activity(base.id,true) IS NOT TRUE THEN RAISE EXCEPTION 'Job unavailable'; END IF;
  payer := coalesce(base.gc_customer_id,base.customer_id);
  IF payer IS NULL THEN RAISE EXCEPTION 'Link the job to its payer record first.'; END IF;
  pkey := matter_scope_private.payer(base);
  IF applying THEN
    SELECT * INTO m FROM public.legal_matters WHERE payer_key=pkey FOR UPDATE;
    PERFORM 1 FROM public.matter_archive_members WHERE matter_id=m.id FOR UPDATE;
  ELSE
    SELECT * INTO m FROM public.legal_matters WHERE payer_key=pkey;
  END IF;
  IF m.id IS NOT NULL AND (m.kind<>'account' OR m.customer_id IS DISTINCT FROM payer OR
    m.closed_at IS NOT NULL OR m.stage NOT IN ('review','in_house','pulled')) THEN
    RAISE EXCEPTION 'Only open office cases with a matching payer can change jobs.';
  END IF;
  IF EXISTS (SELECT FROM public.matter_archive_members WHERE matter_id=m.id) THEN
    IF public.matter_archive_allowed(m.id) IS NOT TRUE THEN
      RAISE EXCEPTION 'The private archive owner must manage these jobs.' USING ERRCODE='42501';
    END IF;
    SELECT array_agg(job_id ORDER BY is_base DESC,job_id) INTO archive_ids
      FROM public.matter_archive_scope WHERE matter_id=m.id;
  END IF;
  SELECT * INTO last_change FROM matter_scope_private.claim_changes WHERE matter_id=m.id ORDER BY seq DESC LIMIT 1;
  SELECT coalesce(m.claim_job_ids,array_agg(j.id ORDER BY j.id),'{}') INTO current_ids
    FROM public.jobs_ledger j WHERE (j.gc_customer_id=payer OR (j.gc_customer_id IS NULL AND j.customer_id=payer))
      AND j.status='billed' AND j.collections_at IS NOT NULL AND j.uncollectible_at IS NULL;
  IF applying THEN
    PERFORM 1 FROM public.jobs_ledger j WHERE j.id=base.id OR
      (j.gc_customer_id=payer OR (j.gc_customer_id IS NULL AND j.customer_id=payer)) ORDER BY j.id FOR SHARE;
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id',j.id,'number',coalesce(nullif(j.click_number,''),j.hcp_number),'name',j.job_name,
    'address',j.job_address,'status',j.status,'balance',matter_scope_private.balance(j),
    'collections',j.status='billed' AND j.collections_at IS NOT NULL AND j.uncollectible_at IS NULL,
    'given_up',j.uncollectible_at IS NOT NULL, 'preserved',j.id=ANY(archive_ids),
    'role',CASE WHEN j.id=ANY(current_ids) THEN 'claim'
      WHEN j.id=ANY(archive_ids) AND NOT j.id=ANY(coalesce(last_change.retained_ids,'{}')) THEN 'evidence'
      ELSE 'exclude' END
    ) ORDER BY j.id=base.id DESC,j.id=ANY(current_ids) DESC,j.id),'[]')
    INTO choices FROM public.jobs_ledger j
    WHERE (j.gc_customer_id=payer OR (j.gc_customer_id IS NULL AND j.customer_id=payer))
      AND public.can_read_job_activity(j.id,true);
  IF NOT choices @> jsonb_build_array(jsonb_build_object('id',base.id)) OR EXISTS (
    SELECT FROM unnest(current_ids) i WHERE NOT choices @> jsonb_build_array(jsonb_build_object('id',i))
  ) THEN RAISE EXCEPTION 'A job or payer changed. Reload before reviewing.'; END IF;
  state_ := jsonb_build_object('payer_key',pkey,'payer_name',coalesce((SELECT name FROM public.customers WHERE id=payer),base.customer_name),
    'stage',coalesce(m.stage,'review'),'matter_id',m.id,'manual',m.claim_job_ids IS NOT NULL,
    'jobs',choices,'start_archive',cardinality(archive_ids)=0);
  SELECT secret INTO secret_ FROM matter_scope_private.signing_key WHERE singleton;
  IF secret_ IS NULL THEN RAISE EXCEPTION 'Review unavailable'; END IF;
  fingerprint := encode(extensions.hmac(convert_to(jsonb_build_array('claim-list',actor,base.id,state_,
      last_change.seq,m.updated_at)::text,'UTF8'),secret_,'sha256'),'hex');
  IF p_action='list' THEN RETURN state_||jsonb_build_object('revision',fingerprint); END IF;
  IF fingerprint IS DISTINCT FROM p_input->>'revision' THEN RAISE EXCEPTION 'Jobs changed. Reload and review again.'; END IF;
  SELECT array_agg(id::uuid ORDER BY id::uuid) INTO proposed FROM jsonb_array_elements_text(p_input->'claim_ids') id;
  SELECT coalesce(array_agg(id::uuid ORDER BY id::uuid),'{}') INTO evidence FROM jsonb_array_elements_text(p_input->'evidence_ids') id;
  wanted := proposed||evidence;
  IF coalesce(cardinality(proposed),0)=0 OR cardinality(wanted)<>(SELECT count(DISTINCT x) FROM unnest(wanted) x)
    OR EXISTS (SELECT FROM unnest(wanted) i WHERE NOT choices @> jsonb_build_array(jsonb_build_object('id',i))) THEN
    RAISE EXCEPTION 'Choose at least one claim job and distinct, readable jobs for the same payer.';
  END IF;
  IF EXISTS (SELECT FROM public.jobs_ledger j WHERE j.id=ANY(proposed) AND j.uncollectible_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Restore jobs marked Given up on before including them in a claim.';
  END IF;
  request_ := jsonb_strip_nulls(jsonb_build_object('job_id',coalesce(archive_ids[1],proposed[1]),
    'related_job_ids',to_jsonb(array_remove(wanted,coalesce(archive_ids[1],proposed[1]))),'matter_id',m.id));
  planned := public.matter_scope('plan_matter_intake',request_);
  IF planned->>'plan_hash' IS NULL OR planned->>'payer_key' IS DISTINCT FROM pkey
    OR (planned->>'matter_id')::uuid IS DISTINCT FROM m.id THEN RAISE EXCEPTION 'Archive changed. Reload and review again.'; END IF;
  result_ := jsonb_build_object('claim_ids',proposed,'evidence_ids',evidence,'added_ids',planned->'added_job_ids',
    'balance',(SELECT sum((item->>'balance')::numeric) FROM jsonb_array_elements(choices) item WHERE (item->>'id')::uuid=ANY(proposed)));
  stamp := encode(extensions.hmac(convert_to(jsonb_build_array('claim-apply',fingerprint,result_,planned->>'plan_hash')::text,
    'UTF8'),secret_,'sha256'),'hex');
  IF NOT applying THEN RETURN result_||jsonb_build_object('plan_hash',stamp); END IF;
  IF stamp IS DISTINCT FROM p_input->>'plan_hash' THEN RAISE EXCEPTION 'Review expired. Review changes again.'; END IF;
  planned := public.matter_scope('apply_matter_intake',request_||jsonb_build_object('plan_hash',planned->>'plan_hash'));
  IF (planned->>'applied') IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Could not confirm preservation'; END IF;
  UPDATE public.legal_matters SET claim_job_ids=proposed,updated_at=clock_timestamp()
    WHERE id=(planned->>'matter_id')::uuid AND payer_key=pkey AND stage IN ('review','in_house','pulled') AND closed_at IS NULL
    RETURNING * INTO STRICT m;
  DELETE FROM public.legal_matter_jobs WHERE matter_id=m.id AND NOT job_id=ANY(proposed);
  INSERT INTO public.legal_matter_jobs(matter_id,job_id) SELECT m.id,x FROM unnest(proposed) x ON CONFLICT DO NOTHING;
  INSERT INTO matter_scope_private.claim_changes(matter_id,actor,prior_ids,claim_ids,evidence_ids,retained_ids,review_hash)
    VALUES (m.id,actor,current_ids,proposed,evidence,ARRAY(SELECT x FROM unnest(archive_ids) x WHERE NOT x=ANY(wanted)),stamp);
  RETURN result_||jsonb_build_object('applied',true,'matter_id',m.id,'payer_key',pkey);
END $$;
REVOKE ALL ON FUNCTION public.legal_claim_jobs(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.legal_claim_jobs(text,jsonb) TO authenticated;
SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
