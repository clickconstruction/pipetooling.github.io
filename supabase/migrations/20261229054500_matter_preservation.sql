SET lock_timeout = '3s';

-- Preservation follows explicit owner, jobs and source grants. Portal release
-- neither grants nor revokes access to this separate, restricted archive.
-- Keep closed, written-down, non-account and unknown states out. Firm end
-- states remain open until office close. Pullback can leave a firm on file.
CREATE OR REPLACE FUNCTION matter_scope_private.open_account(p_kind text, p_stage text, p_closed_at timestamptz)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT (p_kind = 'account' AND p_closed_at IS NULL AND p_stage IN (
    'review', 'in_house', 'pulled', 'referred', 'demand', 'suit', 'judgment',
    'post_judgment', 'payment_plan', 'settled', 'uncollectible', 'dismissed'
  )) IS TRUE
$$;
REVOKE ALL ON FUNCTION matter_scope_private.open_account(text,text,timestamptz) FROM PUBLIC, anon, authenticated, service_role;

-- This is only the matter gate. The archive RPC must also check each source.
CREATE OR REPLACE FUNCTION public.matter_archive_allowed(p_matter_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT matter_scope_private.active_dev() AND EXISTS (
    SELECT 1 FROM public.matter_archive_members a
    JOIN public.legal_matters m ON m.id = a.matter_id
    WHERE a.matter_id = p_matter_id AND a.user_id = auth.uid()
      AND a.role = 'owner' AND a.revoked_at IS NULL
      AND matter_scope_private.open_account(m.kind, m.stage, m.closed_at)
      AND (m.customer_id IS NULL AND m.payer_key LIKE 'n:%' OR m.payer_key = 'c:' || m.customer_id::text)
      AND EXISTS (SELECT 1 FROM public.matter_archive_scope s WHERE s.matter_id = m.id AND s.is_base)
      AND NOT EXISTS (
        SELECT 1 FROM public.matter_archive_scope s
        LEFT JOIN public.jobs_ledger j ON j.id = s.job_id
        WHERE s.matter_id = m.id AND (j.id IS NULL OR matter_scope_private.payer(j) <> m.payer_key
          OR public.can_read_job_activity(j.id, true) IS NOT TRUE)
      )
  )
$$;
REVOKE ALL ON FUNCTION public.matter_archive_allowed(uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.matter_archive_allowed(uuid) TO authenticated;

-- Keep the validated intake protocol, including explicit reuse and row
-- locking. Bind the unchanged stage and the new audience to a fresh plan.
CREATE OR REPLACE FUNCTION public.matter_scope(p_action text, p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  applying boolean := p_action IN ('apply_matter_intake','apply_matter_jobs');
  intake boolean := p_action IN ('plan_matter_intake','apply_matter_intake');
  resolving boolean := p_action = 'resolve_project_scope';
  base public.jobs_ledger%ROWTYPE;
  m public.legal_matters%ROWTYPE;
  prior matter_scope_private.changes%ROWTYPE;
  payer_key_ text;
  payer_id uuid;
  payer_name_ text;
  expected_id uuid;
  requested uuid[];
  existing uuid[] := '{}';
  selected uuid[];
  added uuid[];
  jobs jsonb;
  preview jsonb;
  signature text;
  balance_ numeric;
  net numeric;
  dispute numeric;
  k text;
  n numeric;
  has_owner boolean := false;
  effect text;
BEGIN
  IF applying THEN PERFORM 1 FROM public.users WHERE id = actor FOR SHARE; END IF;
  IF matter_scope_private.active_dev() IS NOT TRUE THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;
  IF p_action IS NULL OR NOT (resolving OR intake OR p_action IN ('plan_matter_jobs','apply_matter_jobs'))
     OR jsonb_typeof(p_input) IS DISTINCT FROM 'object'
     OR (p_input - ARRAY['job_id','related_job_ids','matter_id','plan_hash','net_requested','disputed']) <> '{}'
     OR p_input->>'job_id' IS NULL
     OR jsonb_typeof(coalesce(p_input->'related_job_ids', '[]')) <> 'array'
     OR (NOT intake AND p_input ?| ARRAY['net_requested','disputed']) THEN
    RAISE EXCEPTION 'Invalid matter action or input';
  END IF;
  expected_id := (p_input->>'matter_id')::uuid;
  SELECT array_prepend((p_input->>'job_id')::uuid, coalesce(array_agg(x::uuid), '{}'))
    INTO requested FROM jsonb_array_elements_text(p_input->'related_job_ids') x;
  IF array_position(requested, NULL) IS NOT NULL THEN RAISE EXCEPTION 'Invalid job selection'; END IF;
  FOREACH k IN ARRAY ARRAY['net_requested','disputed'] LOOP
    IF p_input ? k THEN
      IF jsonb_typeof(p_input->k) <> 'number' THEN RAISE EXCEPTION 'Use numeric amounts'; END IF;
      n := (p_input->>k)::numeric;
      IF n < 0 OR n <> round(n, 2) THEN RAISE EXCEPTION 'Use nonnegative amounts to the cent'; END IF;
    END IF;
  END LOOP;

  SELECT * INTO base FROM public.jobs_ledger WHERE id = requested[1];
  IF NOT FOUND OR public.can_read_job_activity(base.id, true) IS NOT TRUE THEN
    RAISE EXCEPTION 'Job unavailable';
  END IF;
  payer_key_ := matter_scope_private.payer(base);
  payer_id := coalesce(base.gc_customer_id, base.customer_id);
  payer_name_ := CASE WHEN base.gc_customer_id IS NOT NULL THEN
    coalesce((SELECT nullif(btrim(name), '') FROM public.customers WHERE id = base.gc_customer_id), 'GC')
    ELSE coalesce(nullif(regexp_replace(base.customer_name, '^[[:space:]]+|[[:space:]]+$', '', 'g'), ''), 'Unnamed customer') END;

  -- Serialize on an existing account. For a new one the unique payer_key
  -- constraint wins the race. Never turn a create plan into an upsert.
  IF applying THEN
    SELECT * INTO m FROM public.legal_matters WHERE payer_key = payer_key_ FOR UPDATE;
  ELSE
    SELECT * INTO m FROM public.legal_matters WHERE payer_key = payer_key_;
  END IF;
  IF expected_id IS NOT NULL AND expected_id IS DISTINCT FROM m.id THEN
    RAISE EXCEPTION 'Matter does not match this payer';
  END IF;
  IF NOT resolving THEN
    IF payer_id IS NULL AND coalesce(base.customer_name,'') !~ '[^[:space:]]' THEN
      RAISE EXCEPTION 'Identify the payer before intake';
    END IF;
    IF m.id IS NOT NULL AND expected_id IS NULL THEN
      RETURN jsonb_build_object('error','Confirm reuse by supplying matter_id and planning again','matter_id',m.id);
    END IF;
    IF m.id IS NOT NULL AND (NOT matter_scope_private.open_account(m.kind, m.stage, m.closed_at)
        OR m.customer_id IS DISTINCT FROM payer_id) THEN
      RAISE EXCEPTION 'Matter unavailable for private preservation';
    END IF;
    IF applying THEN
      PERFORM 1 FROM public.matter_archive_members WHERE matter_id = m.id FOR UPDATE;
    END IF;
    has_owner := EXISTS (SELECT FROM public.matter_archive_members WHERE matter_id = m.id);
    IF has_owner THEN
      IF public.matter_archive_allowed(m.id) IS NOT TRUE THEN
        RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
      END IF;
      IF NOT EXISTS (SELECT FROM public.matter_archive_scope s
          WHERE s.matter_id = m.id AND s.is_base AND s.job_id = base.id) THEN
        RAISE EXCEPTION 'Use the original base job and select related jobs explicitly';
      END IF;
      SELECT array_agg(job_id ORDER BY is_base DESC, job_id) INTO existing FROM public.matter_archive_scope WHERE matter_id = m.id;
      SELECT * INTO prior FROM matter_scope_private.changes WHERE matter_id = m.id ORDER BY seq DESC LIMIT 1;
    ELSIF NOT intake THEN
      RAISE EXCEPTION 'Owner intake required' USING ERRCODE = '42501';
    END IF;
  END IF;

  SELECT array_agg(id ORDER BY id <> base.id, id), coalesce(array_agg(id ORDER BY id) FILTER (WHERE NOT id = ANY(existing)), '{}')
    INTO selected, added FROM (SELECT DISTINCT unnest(existing || requested) AS id) ids;
  IF applying THEN
    PERFORM 1 FROM public.jobs_ledger WHERE id = ANY(selected) ORDER BY id FOR SHARE;
    SELECT * INTO base FROM public.jobs_ledger WHERE id = requested[1];
    IF NOT FOUND OR matter_scope_private.payer(base) <> payer_key_ THEN RAISE EXCEPTION 'Replan changed jobs'; END IF;
  END IF;
  SELECT jsonb_agg(matter_scope_private.describe_job(j, base) ORDER BY j.id <> base.id, j.id)
    INTO jobs FROM public.jobs_ledger j
    WHERE j.id = ANY(selected) AND matter_scope_private.payer(j) = payer_key_
      AND public.can_read_job_activity(j.id, true);
  IF coalesce(jsonb_array_length(jobs), 0) <> cardinality(selected) THEN
    RAISE EXCEPTION 'All selected jobs must be readable and share the payer';
  END IF;
  SELECT sum((x->>'ledger_balance')::numeric) INTO balance_ FROM jsonb_array_elements(jobs) x;
  preview := jsonb_build_object('matter_id',m.id,'stage',m.stage,'payer_key',payer_key_,
    'payer_name',payer_name_,'job_id',base.id,'job_ids',selected,'jobs',jobs,'ledger_balance',balance_);
  IF resolving THEN
    -- These are candidates, never scope. No membership, net, or archive data.
    RETURN preview || jsonb_build_object('excluded_jobs',coalesce((
      SELECT jsonb_agg(jsonb_build_object('job_id',j.id,'job_name',j.job_name,'click_number',j.click_number,
        'job_address',j.job_address,'bid_id',j.bid_id,'reason','same_payer_unselected') ORDER BY j.id)
      FROM public.jobs_ledger j WHERE NOT j.id = ANY(selected)
        AND (j.gc_customer_id = payer_id OR (j.gc_customer_id IS NULL AND j.customer_id = payer_id)
          OR (payer_id IS NULL AND j.gc_customer_id IS NULL AND j.customer_id IS NULL
            AND matter_scope_private.payer(j) = payer_key_))
        AND public.can_read_job_activity(j.id,true)
    ), '[]'::jsonb));
  END IF;
  net := coalesce((p_input->>'net_requested')::numeric, prior.net_requested);
  dispute := coalesce((p_input->>'disputed')::numeric, prior.disputed);
  effect := CASE WHEN m.id IS NULL THEN 'create_review' ELSE 'reuse_unchanged' END;
  preview := preview || jsonb_build_object(
    'applied',false,
    'action',CASE WHEN intake THEN 'matter_intake' ELSE 'matter_jobs' END,
    'matter_effect',effect,'owner_grant',NOT has_owner,'owner_id',actor,
    'previous_job_ids',existing,'added_job_ids',added,
    'duplicate_count',cardinality(requested)-cardinality(added),
    'previous_net_requested',prior.net_requested,'previous_disputed',prior.disputed,
    'net_requested',net,'disputed',dispute,'sources_added','[]'::jsonb,
    'result_stage',coalesce(m.stage,'review'),'private_archive_only',true,
    'released_to_firm',false,'notifications',false,'job_visible',false,
    'audience','Private archive owner only, subject to source permissions. Office staff can see the account and stage.',
    'handling',CASE WHEN m.id IS NULL THEN 'Create an Under review account.' ELSE 'Keep current handling and firm access unchanged.' END,
    'omissions','No unselected jobs, source permissions or communications added.',
    'side_effects','No Collections, job activity, billing, packet changes, notifications or disclosure.');
  SELECT encode(extensions.hmac(convert_to(jsonb_build_array('scope-v2',actor,prior.seq,
    m.updated_at,p_input - 'plan_hash',preview)::text,'UTF8'),secret,'sha256'),'hex')
    INTO signature FROM matter_scope_private.signing_key WHERE singleton;
  IF signature IS NULL THEN RAISE EXCEPTION 'Planning unavailable'; END IF;
  IF NOT applying THEN RETURN preview || jsonb_build_object('plan_hash',signature); END IF;
  IF signature IS DISTINCT FROM p_input->>'plan_hash' THEN RAISE EXCEPTION 'Invalid or stale plan. Plan again'; END IF;

  -- Creating a private archive must never update the handling, packet,
  -- assigned firm, or release history of an existing account.
  IF m.id IS NULL THEN
    INSERT INTO public.legal_matters(payer_key, customer_id, payer_name, created_by, stage)
      VALUES (payer_key_, payer_id, payer_name_, actor, 'review')
      ON CONFLICT (payer_key) DO NOTHING RETURNING id, stage INTO m.id, m.stage;
    IF NOT FOUND THEN RAISE EXCEPTION 'Account changed. Plan again'; END IF;
  END IF;
  IF NOT has_owner THEN
    INSERT INTO public.matter_archive_members(matter_id,user_id) VALUES (m.id,actor);
  END IF;
  IF cardinality(added) > 0 THEN
    INSERT INTO public.matter_archive_scope(matter_id,job_id,is_base,added_by)
      SELECT m.id,id,id = base.id,actor FROM unnest(added) id;
  END IF;
  IF cardinality(added) > 0 OR net IS DISTINCT FROM prior.net_requested OR dispute IS DISTINCT FROM prior.disputed THEN
    INSERT INTO matter_scope_private.changes(matter_id,actor,action,added_job_ids,ledger_balance,net_requested,disputed,plan_hash)
      VALUES (m.id,actor,p_action,added,balance_,net,dispute,signature);
  END IF;
  IF NOT public.matter_archive_allowed(m.id) OR selected IS DISTINCT FROM
      (SELECT array_agg(job_id ORDER BY is_base DESC, job_id) FROM public.matter_archive_scope WHERE matter_id = m.id) THEN
    RAISE EXCEPTION 'Could not verify matter scope';
  END IF;
  RETURN preview || jsonb_build_object('ok',true,'applied',true,'matter_id',m.id,'stage',m.stage,'plan_hash',signature);
EXCEPTION WHEN invalid_text_representation THEN
  RAISE EXCEPTION 'Invalid identifier';
END;
$$;
REVOKE ALL ON FUNCTION public.matter_scope(text,jsonb) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.matter_scope(text,jsonb) TO authenticated;
