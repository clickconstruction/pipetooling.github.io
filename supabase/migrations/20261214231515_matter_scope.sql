SET lock_timeout = '3s';

-- #515. An ordinary review save replaces legal_matter_jobs. Never use that
-- list for archive authority, write a packet entry, or tag a conversation.
-- A revoked grant is a tombstone. An administrator revokes with
-- UPDATE public.matter_archive_members SET revoked_at = now()
-- WHERE matter_id = <matter uuid> AND user_id = <owner uuid>;
-- Keep the row, including after revocation. Intake cannot grant a second owner.
CREATE TABLE IF NOT EXISTS public.matter_archive_members (
  matter_id uuid NOT NULL REFERENCES public.legal_matters(id),
  user_id uuid NOT NULL REFERENCES public.users(id),
  role text NOT NULL DEFAULT 'owner' CHECK (role = 'owner'),
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  PRIMARY KEY (matter_id, user_id),
  UNIQUE (matter_id)
);
CREATE INDEX IF NOT EXISTS matter_archive_members_user_idx ON public.matter_archive_members(user_id);

-- Preserve the explicitly chosen UUID even if a job is retired in a combine.
-- A combine may neither inherit an archive nor be blocked by a private FK.
CREATE TABLE IF NOT EXISTS public.matter_archive_scope (
  matter_id uuid NOT NULL,
  job_id uuid NOT NULL,
  is_base boolean NOT NULL,
  added_at timestamptz NOT NULL DEFAULT now(),
  added_by uuid NOT NULL,
  PRIMARY KEY (matter_id, job_id),
  FOREIGN KEY (matter_id, added_by) REFERENCES public.matter_archive_members(matter_id, user_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS matter_archive_one_base ON public.matter_archive_scope(matter_id) WHERE is_base;
ALTER TABLE public.matter_archive_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matter_archive_scope ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.matter_archive_members, public.matter_archive_scope FROM PUBLIC, anon, authenticated, service_role;
-- Explicit deny for every direct operation, even if a table grant is restored.
DROP POLICY IF EXISTS archive_rpc_only ON public.matter_archive_members;
CREATE POLICY archive_rpc_only ON public.matter_archive_members AS RESTRICTIVE FOR ALL USING (false) WITH CHECK (false);
DROP POLICY IF EXISTS archive_rpc_only ON public.matter_archive_scope;
CREATE POLICY archive_rpc_only ON public.matter_archive_scope AS RESTRICTIVE FOR ALL USING (false) WITH CHECK (false);

CREATE SCHEMA IF NOT EXISTS matter_scope_private;
REVOKE ALL ON SCHEMA matter_scope_private FROM PUBLIC, anon, authenticated, service_role;
CREATE TABLE IF NOT EXISTS matter_scope_private.signing_key (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  secret bytea NOT NULL DEFAULT extensions.gen_random_bytes(32)
);
INSERT INTO matter_scope_private.signing_key DEFAULT VALUES ON CONFLICT DO NOTHING;

-- An append-only record of confirmed changes. The last row also holds the
-- reviewer amounts. Neither amount is a posting or a legal claim line.
CREATE TABLE IF NOT EXISTS matter_scope_private.changes (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  matter_id uuid NOT NULL,
  actor uuid NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now(),
  action text NOT NULL,
  added_job_ids uuid[] NOT NULL,
  ledger_balance numeric NOT NULL,
  net_requested numeric CHECK (net_requested >= 0),
  disputed numeric CHECK (disputed >= 0),
  plan_hash text NOT NULL,
  FOREIGN KEY (matter_id, actor) REFERENCES public.matter_archive_members(matter_id, user_id)
);
CREATE INDEX IF NOT EXISTS changes_matter_seq ON matter_scope_private.changes(matter_id, seq DESC);
ALTER TABLE matter_scope_private.signing_key ENABLE ROW LEVEL SECURITY;
ALTER TABLE matter_scope_private.changes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON matter_scope_private.signing_key, matter_scope_private.changes FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION matter_scope_private.active_dev()
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT public.legal_office_can_read() IS TRUE AND EXISTS (
    SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.role = 'dev'
      AND u.archived_at IS NULL AND NOT u.read_only AND NOT u.is_digital_twin
      AND NOT u.is_sample AND NOT u.is_walk_tester
  )
$$;

-- legalPacket.ts payerForJob: the GC wins, even when a job names an owner.
CREATE OR REPLACE FUNCTION matter_scope_private.payer(j public.jobs_ledger)
RETURNS text LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce('c:' || coalesce(j.gc_customer_id, j.customer_id)::text,
    'n:' || lower(coalesce(nullif(regexp_replace(j.customer_name, '^[[:space:]]+|[[:space:]]+$', '', 'g'), ''), 'Unnamed customer')))
$$;

-- This is only the matter gate. The archive RPC must also check each source.
CREATE OR REPLACE FUNCTION public.matter_archive_allowed(p_matter_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT matter_scope_private.active_dev() AND EXISTS (
    SELECT 1 FROM public.matter_archive_members a
    JOIN public.legal_matters m ON m.id = a.matter_id
    WHERE a.matter_id = p_matter_id AND a.user_id = auth.uid()
      AND a.role = 'owner' AND a.revoked_at IS NULL
      AND m.kind = 'account' AND m.stage = 'in_house' AND m.closed_at IS NULL
      AND m.released_at IS NULL AND m.ready_marked_at IS NULL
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

-- legalJobMoneyOf / attributeJobPayments in _shared, for numeric cents.
-- The positive unlinked pool pays unbilled work first. The running need
-- before a sent bill determines how much of the pool that bill can use.
CREATE OR REPLACE FUNCTION matter_scope_private.balance(j public.jobs_ledger)
RETURNS numeric LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH payments AS (
    SELECT p.invoice_id, sum(p.amount) AS linked,
      sum(greatest(p.amount, 0)) AS positive, sum(greatest(-p.amount, 0)) AS refunds
    FROM public.jobs_ledger_payments p WHERE p.job_id = j.id GROUP BY p.invoice_id
  ), sent AS (
    SELECT i.*, greatest(i.amount - coalesce(p.linked, 0), 0) AS need,
      greatest(coalesce(p.linked, 0) - i.amount, 0) AS excess,
      CASE WHEN i.agreed_write_down_at IS NOT NULL
        THEN greatest(i.agreed_write_down_previous_amount - i.amount, 0) ELSE 0 END AS reduction
    FROM public.jobs_ledger_invoices i LEFT JOIN payments p ON p.invoice_id = i.id
    WHERE i.job_id = j.id AND i.status IN ('billed','paid')
  ), pool AS (
    SELECT coalesce(sum(reduction), 0) AS written_down,
      greatest(0, coalesce((SELECT positive FROM payments WHERE invoice_id IS NULL), 0)
        - greatest(0, j.revenue - sum(reduction + amount))) AS available,
      coalesce((SELECT refunds FROM payments WHERE invoice_id IS NULL), 0) AS refunds
    FROM sent
  ), rest AS (
    SELECT s.status, s.excess, s.need,
      greatest(0, s.need - greatest(0, p.available - coalesce(sum(s.need) OVER
        (ORDER BY s.sequence_order, s.billed_at, s.id ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0))) AS remaining
    FROM sent s CROSS JOIN pool p
  )
  SELECT CASE WHEN EXISTS (SELECT FROM rest WHERE status = 'billed')
    THEN (SELECT sum(remaining) FROM rest WHERE status = 'billed')
      - greatest(0, available - (SELECT sum(need) FROM rest)) - (SELECT sum(excess) FROM rest) + refunds
    ELSE greatest(0, coalesce(j.revenue, 0) - written_down - coalesce(j.payments_made, 0)
      - coalesce((SELECT sum(remaining) FROM rest), 0)) END
  FROM pool
$$;

-- Explicit identifiers only. A bid with several jobs does not override the
-- job a change order actually names (siteChangeOrders.ts).
CREATE OR REPLACE FUNCTION matter_scope_private.describe_job(j public.jobs_ledger, base public.jobs_ledger)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'job_id', j.id, 'job_name', j.job_name, 'job_address', j.job_address,
    'click_number', j.click_number, 'hcp_number', j.hcp_number, 'aliases', j.prior_numbers,
    'gc_customer_id', j.gc_customer_id, 'customer_id', j.customer_id, 'customer_name', j.customer_name,
    'bid_id', j.bid_id, 'bid_number', b.bid_number, 'bid_name', b.project_name, 'bid_address', b.address,
    'ledger_balance', matter_scope_private.balance(j),
    'reasons', array_remove(ARRAY[
      CASE WHEN j.id = base.id THEN 'selected_base' ELSE 'explicitly_selected_related' END,
      CASE WHEN j.id <> base.id AND j.bid_id = base.bid_id THEN 'same_bid' END,
      CASE WHEN j.id <> base.id AND j.project_id = base.project_id THEN 'same_project' END,
      CASE WHEN j.id <> base.id AND btrim(j.job_address) <> ''
        AND lower(btrim(j.job_address)) = lower(btrim(base.job_address)) THEN 'same_address' END,
      CASE WHEN j.gc_customer_id IS NOT NULL THEN 'gc_payer'
           WHEN j.customer_id IS NOT NULL THEN 'customer_payer' ELSE 'name_only_payer' END
    ], NULL),
    'contracts', coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id', c.id, 'kind', c.kind, 'title', c.paper_title, 'revision', c.revision,
      'status', c.status, 'reason', 'job_id') ORDER BY c.id)
      FROM public.job_contracts c WHERE c.job_id = j.id), '[]'::jsonb),
    'change_orders', coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id', e.id, 'estimate_number', e.estimate_number, 'title', e.title, 'status', e.status,
      'bid_id', e.bid_id, 'reason', CASE WHEN e.contract_job_id IS NOT NULL THEN 'contract_job_id'
        WHEN e.job_ledger_id IS NOT NULL THEN 'job_ledger_id' ELSE 'bid_id' END) ORDER BY e.id)
      FROM public.estimates e WHERE e.doc_kind = 'change_order'
        AND (coalesce(e.contract_job_id, e.job_ledger_id) = j.id
          OR (e.contract_job_id IS NULL AND e.job_ledger_id IS NULL AND e.bid_id = j.bid_id))), '[]'::jsonb)
  ) FROM (SELECT 1) seed LEFT JOIN public.bids b ON b.id = j.bid_id
$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA matter_scope_private FROM PUBLIC, anon, authenticated, service_role;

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
    IF m.id IS NOT NULL AND (m.kind <> 'account' OR m.stage NOT IN ('review','in_house')
        OR m.closed_at IS NOT NULL OR m.released_at IS NOT NULL OR m.ready_marked_at IS NOT NULL
        OR m.customer_id IS DISTINCT FROM payer_id
        OR (m.stage = 'review' AND (m.pulled_at IS NOT NULL OR m.firm_id IS NOT NULL))) THEN
      RAISE EXCEPTION 'Matter unavailable for internal intake';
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
  effect := CASE WHEN m.id IS NULL THEN 'create_in_house'
    WHEN m.stage = 'review' THEN 'move_review_to_in_house' ELSE 'reuse_in_house' END;
  preview := preview || jsonb_build_object(
    'applied',false,
    'action',CASE WHEN intake THEN 'matter_intake' ELSE 'matter_jobs' END,
    'matter_effect',effect,'owner_grant',NOT has_owner,'owner_id',actor,
    'previous_job_ids',existing,'added_job_ids',added,
    'duplicate_count',cardinality(requested)-cardinality(added),
    'previous_net_requested',prior.net_requested,'previous_disputed',prior.disputed,
    'net_requested',net,'disputed',dispute,'sources_added','[]'::jsonb,
    'audience','Archive owner only. The account and its in-house stage are visible to Legal Desk office staff.',
    'omissions','No unselected jobs, source permissions or communications added.',
    'side_effects','No Collections, job activity, billing, packet, notifications or firm release.');
  SELECT encode(extensions.hmac(convert_to(jsonb_build_array('scope-v1',actor,prior.seq,
    m.updated_at,p_input - 'plan_hash',preview)::text,'UTF8'),secret,'sha256'),'hex')
    INTO signature FROM matter_scope_private.signing_key WHERE singleton;
  IF signature IS NULL THEN RAISE EXCEPTION 'Planning unavailable'; END IF;
  IF NOT applying THEN RETURN preview || jsonb_build_object('plan_hash',signature); END IF;
  IF signature IS DISTINCT FROM p_input->>'plan_hash' THEN RAISE EXCEPTION 'Invalid or stale plan. Plan again'; END IF;

  -- Only the in-house fields from legal_set_in_house. No ON CONFLICT
  -- refresh, no legal_matter_jobs replacement, no change to an existing
  -- in-house record. The stage trigger queues only referral or pull-back.
  IF m.id IS NULL THEN
    INSERT INTO public.legal_matters(payer_key, customer_id, payer_name, created_by, stage, in_house_by, in_house_at)
      VALUES (payer_key_, payer_id, payer_name_, actor, 'in_house', actor, now())
      ON CONFLICT (payer_key) DO NOTHING RETURNING id INTO m.id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Account changed. Plan again'; END IF;
  ELSIF m.stage = 'review' THEN
    UPDATE public.legal_matters SET stage = 'in_house', in_house_by = actor, in_house_at = now(), updated_at = now()
      WHERE id = m.id;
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
  RETURN preview || jsonb_build_object('ok',true,'applied',true,'matter_id',m.id,'stage','in_house','plan_hash',signature);
EXCEPTION WHEN invalid_text_representation THEN
  RAISE EXCEPTION 'Invalid identifier';
END;
$$;
REVOKE ALL ON FUNCTION public.matter_scope(text,jsonb) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.matter_scope(text,jsonb) TO authenticated;

-- Detect unintended default grants before any archive can be populated.
DO $scope_checks$
DECLARE who text;
BEGIN
  FOREACH who IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
    IF has_schema_privilege(who,'matter_scope_private','USAGE')
       OR has_function_privilege(who,'public.matter_scope(text,jsonb)','EXECUTE') <> (who='authenticated')
       OR has_function_privilege(who,'public.matter_archive_allowed(uuid)','EXECUTE') <> (who='authenticated')
       OR EXISTS (
         SELECT FROM pg_catalog.pg_class c
         WHERE c.relkind = 'r' AND (c.relnamespace = 'matter_scope_private'::regnamespace
           OR c.oid IN ('public.matter_archive_members'::regclass,'public.matter_archive_scope'::regclass))
           AND (NOT c.relrowsecurity OR has_table_privilege(who,c.oid,
             'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))
       ) THEN RAISE EXCEPTION 'Unexpected matter scope privileges for %',who;
    END IF;
  END LOOP;
END $scope_checks$;

SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
