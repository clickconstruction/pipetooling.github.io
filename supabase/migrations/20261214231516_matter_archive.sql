SET lock_timeout = '3s';

-- #515. No public documents, storage objects, job tags, firm links or realtime.
-- The only app entry point is the authenticated RPC at the end. Private tables
-- deliberately have no permissive RLS policies, including for direct reads.
CREATE SCHEMA IF NOT EXISTS matter_archive_private;
REVOKE ALL ON SCHEMA matter_archive_private FROM PUBLIC, anon, authenticated, service_role;

-- A seat, a company line, or a submitted URL is not a source ACL. An administrator
-- must independently authorize a specific external line or Drive account for this
-- user, with expiry. Delete the row to withdraw that authorization immediately.
-- This never grants provider access. Fetchers must still check provider ACLs.
CREATE TABLE IF NOT EXISTS matter_archive_private.external_access (
  user_id uuid NOT NULL,
  source text NOT NULL CHECK (source = 'drive' OR source ~ '^gmail:[^@[:space:]]+@[^@[:space:]]+$' OR source ~ '^quo:[A-Za-z0-9_-]{1,128}$'),
  expires_at timestamptz NOT NULL CHECK (isfinite(expires_at)),
  authorized_by uuid NOT NULL,
  PRIMARY KEY (user_id, source)
);
CREATE TABLE IF NOT EXISTS matter_archive_private.grants (
  matter_id uuid NOT NULL,
  user_id uuid NOT NULL,
  source text NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (matter_id, user_id, source)
);

-- No cascading deletes. A captured version remains independent of live messages,
-- mailbox tags, scope edits and provider availability. Only append via this RPC.
CREATE TABLE IF NOT EXISTS matter_archive_private.items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  matter_id uuid NOT NULL,
  job_id uuid NOT NULL,
  source text NOT NULL,
  sent_at timestamptz NOT NULL,
  digest text NOT NULL,
  summary jsonb NOT NULL,
  record_data jsonb NOT NULL,
  captured_by uuid NOT NULL,
  captured_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (matter_id, digest)
);
CREATE INDEX IF NOT EXISTS archive_chronology ON matter_archive_private.items
  (matter_id, sent_at DESC, id);
CREATE TABLE IF NOT EXISTS matter_archive_private.exhibits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES matter_archive_private.items(id) ON DELETE RESTRICT,
  part_id text NOT NULL DEFAULT '',
  title text NOT NULL,
  explanation text NOT NULL,
  dated_on date NOT NULL,
  event_id uuid,
  promoted_by uuid NOT NULL,
  promoted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (item_id, part_id)
);
CREATE TABLE IF NOT EXISTS matter_archive_private.imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  matter_id uuid NOT NULL,
  user_id uuid NOT NULL,
  sources text[] NOT NULL,
  job_ids uuid[] NOT NULL,
  coverage jsonb NOT NULL,
  imported_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS archive_import_history ON matter_archive_private.imports
  (matter_id, user_id, imported_at DESC);
-- A plan receipt binds an unpredictable one-use hash to this actor, input and
-- snapshot. Keep the receipt, never log raw queries, message bodies or file bytes.
CREATE TABLE IF NOT EXISTS matter_archive_private.audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at_time timestamptz NOT NULL DEFAULT clock_timestamp(),
  matter_id uuid,
  actor uuid NOT NULL,
  action text NOT NULL,
  plan_hash text,
  request_digest text,
  details jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS archive_audit_history ON matter_archive_private.audit (matter_id, id DESC);
CREATE UNIQUE INDEX IF NOT EXISTS archive_receipts ON matter_archive_private.audit
  (action, plan_hash) WHERE plan_hash IS NOT NULL;

ALTER TABLE matter_archive_private.external_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE matter_archive_private.grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE matter_archive_private.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE matter_archive_private.exhibits ENABLE ROW LEVEL SECURITY;
ALTER TABLE matter_archive_private.imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE matter_archive_private.audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA matter_archive_private FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA matter_archive_private FROM PUBLIC, anon, authenticated, service_role;

-- Only called after checking active dev identity and explicit matter ownership.
-- Messages means existing app records. Local means the caller's supplied files.
CREATE OR REPLACE FUNCTION matter_archive_private.permitted(p_source text)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT CASE
    WHEN p_source IN ('local','messages') THEN true
    WHEN p_source LIKE 'gmail:%' THEN EXISTS (
      SELECT FROM public.users u JOIN auth.users a ON a.id = u.id
      WHERE u.id = auth.uid() AND u.my_mail_on AND a.email_confirmed_at IS NOT NULL
        AND a.email ~ '^[^@[:space:]]+@[^@[:space:]]+$'
        AND lower(btrim(u.email)) = lower(a.email)
        AND p_source = 'gmail:' || lower(a.email))
      OR EXISTS (SELECT FROM matter_archive_private.external_access x
        WHERE x.user_id = auth.uid() AND x.source = p_source AND x.expires_at > statement_timestamp()
          AND x.authorized_by <> x.user_id)
    ELSE EXISTS (SELECT FROM matter_archive_private.external_access x
      WHERE x.user_id = auth.uid() AND x.source = p_source AND x.expires_at > statement_timestamp())
  END
$$;

-- Validate and canonicalize the allowlisted record. Assertions in metadata are
-- reviewer notes only. Compute hashes over decoded bytes, never trust a digest.
CREATE OR REPLACE FUNCTION matter_archive_private.normalize(p_item jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path = '' SET timezone = 'UTC' AS $$
DECLARE
  f jsonb;
  files jsonb := '[]';
  result jsonb;
  h text;
BEGIN
  IF jsonb_typeof(p_item) IS DISTINCT FROM 'object'
    OR NOT (p_item ?& ARRAY['job_id','source','source_id','thread_id','channel','direction',
                            'sent_at','sender','recipients','subject','body','files','fidelity'])
    OR EXISTS (SELECT FROM unnest(ARRAY['job_id','source','source_id','thread_id','channel',
                'direction','sent_at','sender','subject','body','fidelity']) k
               WHERE jsonb_typeof(p_item->k) IS DISTINCT FROM 'string')
    OR btrim(p_item->>'source_id') = '' OR btrim(p_item->>'thread_id') = ''
    OR p_item->>'channel' NOT IN ('email','sms','mms','file')
    OR p_item->>'direction' NOT IN ('inbound','outbound','unknown')
    OR p_item->>'fidelity' NOT IN ('original','reconstructed','truncated')
    OR p_item->>'sent_at' !~* '^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:?\d\d)$'
    OR jsonb_typeof(p_item->'recipients') <> 'array'
    OR jsonb_typeof(p_item->'files') <> 'array'
    OR coalesce(jsonb_typeof(p_item->'metadata'),'object') <> 'object'
    OR coalesce(jsonb_typeof(p_item->'original_base64'),'string') <> 'string'
    OR coalesce(jsonb_typeof(p_item->'rfc_message_id'),'null') NOT IN ('string','null')
    OR coalesce(jsonb_typeof(p_item->'in_reply_to'),'null') NOT IN ('string','null')
    OR EXISTS (SELECT FROM jsonb_array_elements(p_item->'recipients') r WHERE jsonb_typeof(r) <> 'string')
  THEN RAISE EXCEPTION 'Invalid archive record'; END IF;

  SELECT jsonb_object_agg(k,v) INTO result FROM jsonb_each(p_item) a(k,v)
    WHERE k IN ('source','source_id','thread_id','channel','direction','sender','recipients',
                'subject','body','rfc_message_id','in_reply_to','metadata');
  result := result || jsonb_build_object('job_id',(p_item->>'job_id')::uuid,
    'sent_at',(p_item->>'sent_at')::timestamptz, 'fidelity',p_item->>'fidelity',
    'provenance','reviewer_supplied','provider_verified',false);
  IF nullif(p_item->>'original_base64','') IS NOT NULL THEN
    IF p_item->>'original_base64' !~ '[^[:space:]]' THEN RAISE EXCEPTION 'Missing original'; END IF;
    h := encode(sha256(decode(p_item->>'original_base64','base64')),'hex');
    result := result || jsonb_build_object('original_base64',p_item->>'original_base64','original_sha256',h);
  ELSIF p_item->>'fidelity' = 'original' AND p_item->>'channel' <> 'file' THEN
    RAISE EXCEPTION 'Missing original';
  END IF;

  FOR f IN SELECT value FROM jsonb_array_elements(p_item->'files') LOOP
    IF jsonb_typeof(f->'part_id') IS DISTINCT FROM 'string' OR btrim(f->>'part_id') = ''
      OR length(f->>'part_id') > 256
      OR jsonb_typeof(f->'name') IS DISTINCT FROM 'string'
      OR jsonb_typeof(f->'mime_type') IS DISTINCT FROM 'string'
      OR coalesce(jsonb_typeof(f->'text'),'string') <> 'string'
      OR coalesce(jsonb_typeof(f->'content_base64'),'string') <> 'string'
      OR (f->>'sha256' IS NOT NULL AND f->>'sha256' !~ '^[0-9a-fA-F]{64}$')
      OR coalesce(jsonb_typeof(f->'pages'),'array') <> 'array'
      OR EXISTS (SELECT FROM jsonb_array_elements(f->'pages') pg WHERE jsonb_typeof(pg) <> 'string')
      OR EXISTS (SELECT FROM jsonb_array_elements(files) other WHERE other->>'part_id' = f->>'part_id')
    THEN RAISE EXCEPTION 'Invalid attachment'; END IF;
    h := NULL;
    IF nullif(f->>'content_base64','') IS NOT NULL THEN
      IF f->>'content_base64' !~ '[^[:space:]]' THEN RAISE EXCEPTION 'Empty attachment'; END IF;
      h := encode(sha256(decode(f->>'content_base64','base64')),'hex');
      IF lower(f->>'sha256') <> h THEN RAISE EXCEPTION 'Attachment checksum mismatch'; END IF;
    END IF;
    files := files || jsonb_strip_nulls(jsonb_build_object('part_id',f->>'part_id',
      'name',f->>'name','mime_type',f->>'mime_type','sha256',h,'available',h IS NOT NULL,
      'reported_sha256',CASE WHEN h IS NULL THEN f->>'sha256' END,
      'text',f->>'text','pages',f->'pages','page_count',coalesce(jsonb_array_length(f->'pages'),0),
      'content_base64',CASE WHEN h IS NOT NULL THEN f->>'content_base64' END));
  END LOOP;
  IF p_item->>'fidelity' = 'original' AND NOT (result ? 'original_base64')
     AND NOT files @> '[{"available":true}]'::jsonb THEN RAISE EXCEPTION 'Missing original'; END IF;
  RETURN result || jsonb_build_object('files',files);
END $$;

-- Precompute a bounded preview without raw bytes, private metadata, full attachment
-- text or pages. A detail request must identify exactly one authorized version.
CREATE OR REPLACE FUNCTION matter_archive_private.preview(p_record jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT (p_record - ARRAY['metadata','original_base64','files','body','rfc_message_id','in_reply_to'])
    || jsonb_build_object('body',left(p_record->>'body',512),
       'body_preview',length(p_record->>'body') > 512,
       'files',coalesce((SELECT jsonb_agg(f - ARRAY['content_base64','text','pages'])
          FROM jsonb_array_elements(p_record->'files') f),'[]'::jsonb))
$$;

CREATE OR REPLACE FUNCTION matter_archive_private.search(
  p_matter uuid, p_input jsonb, p_sources text[], p_jobs uuid[])
RETURNS jsonb LANGUAGE plpgsql SET search_path = '' SET timezone = 'UTC' AS $$
DECLARE
  v_id uuid := (p_input->>'id')::uuid;
  v_view text := coalesce(p_input->>'view','all');
  v_query text := lower(nullif(btrim(p_input->>'q'),''));
  v_limit int := least(250,greatest(1,coalesce((p_input->>'limit')::int,50)));
  v_offset int := greatest(0,coalesce((p_input->>'offset')::int,0));
  v_to text := p_input->>'to';
  v_items jsonb;
  v_total bigint;
  v_coverage jsonb;
BEGIN
  IF v_view NOT IN ('all','evidence','communications') THEN RAISE EXCEPTION 'Invalid view'; END IF;
  WITH matches AS MATERIALIZED (
    SELECT i.id, i.sent_at, e.links
    FROM matter_archive_private.items i
    LEFT JOIN LATERAL (
      SELECT jsonb_agg(jsonb_build_object('id',x.id,'part_id',nullif(x.part_id,''),
         'title',x.title,'explanation',x.explanation,'event_id',x.event_id,'dated_on',x.dated_on)
         ORDER BY x.promoted_at,x.id) AS links,
         bool_or(strpos(lower(x.title || ' ' || x.explanation),v_query)>0) AS matched
      FROM matter_archive_private.exhibits x WHERE x.item_id = i.id
    ) e ON true
    WHERE i.matter_id = p_matter AND i.source = ANY(p_sources) AND i.job_id = ANY(p_jobs)
      AND (v_id IS NULL OR i.id = v_id)
      AND (p_input->>'job_id' IS NULL OR i.job_id = (p_input->>'job_id')::uuid)
      AND (p_input->>'channel' IS NULL OR i.summary->>'channel' = p_input->>'channel')
      AND (p_input->>'direction' IS NULL OR i.summary->>'direction' = p_input->>'direction')
      AND (p_input->>'sender' IS NULL OR strpos(lower(i.summary->>'sender'),lower(p_input->>'sender')) > 0)
      AND (p_input->>'from' IS NULL OR i.sent_at >= (p_input->>'from')::timestamptz)
      AND (v_to IS NULL OR CASE WHEN length(v_to)=10 THEN i.sent_at < v_to::date + 1
                               ELSE i.sent_at <= v_to::timestamptz END)
      AND (p_input->>'has_attachment' IS NULL OR
         (jsonb_array_length(i.summary->'files')>0) = (p_input->>'has_attachment')::boolean)
      AND (v_view <> 'evidence' OR e.links IS NOT NULL)
      AND (p_input->>'in_evidence' IS NULL OR (e.links IS NOT NULL) = (p_input->>'in_evidence')::boolean)
      AND (v_query IS NULL OR (v_view <> 'communications' AND e.matched)
        OR strpos(lower(concat_ws(' ',i.summary->>'subject',i.summary->>'sender',
             i.summary->>'recipients',i.record_data->>'body',i.record_data->>'rfc_message_id',
             i.summary->>'source_id',i.summary->>'thread_id')),v_query)>0
        OR EXISTS (SELECT FROM jsonb_array_elements(i.record_data->'files') f
          WHERE strpos(lower(concat_ws(' ',f->>'name',f->>'text')),v_query)>0
             OR EXISTS (SELECT FROM jsonb_array_elements_text(f->'pages') pg
                        WHERE strpos(lower(pg),v_query)>0)))
  ), page AS (
    SELECT * FROM matches ORDER BY sent_at DESC,id LIMIT v_limit OFFSET v_offset
  )
  SELECT (SELECT count(*) FROM matches), coalesce(jsonb_agg(
    (CASE WHEN v_id IS NULL THEN i.summary ELSE i.record_data END)
    || jsonb_build_object('id',i.id,'digest',i.digest,'evidence',coalesce(p.links,'[]'),
      'page_hits',coalesce((SELECT jsonb_agg(jsonb_build_object('part_id',f->>'part_id','page',pg.n))
        FROM jsonb_array_elements(i.record_data->'files') f
        CROSS JOIN LATERAL jsonb_array_elements_text(f->'pages') WITH ORDINALITY pg(t,n)
        WHERE v_query IS NOT NULL AND strpos(lower(pg.t),v_query)>0),'[]'))
    ORDER BY p.sent_at DESC,p.id),'[]')
  INTO v_total,v_items FROM page p JOIN matter_archive_private.items i ON i.id = p.id;

  -- Coverage is opaque reviewer input. Never split it across audiences or leak
  -- stale mailbox counts when even one grant in the original snapshot is lost.
  SELECT r.coverage INTO v_coverage FROM matter_archive_private.imports r
    WHERE r.matter_id = p_matter AND r.user_id = auth.uid()
      AND r.sources <@ p_sources AND r.job_ids <@ p_jobs
    ORDER BY r.imported_at DESC LIMIT 1;
  RETURN jsonb_build_object('items',v_items,'total',v_total,'coverage',coalesce(v_coverage,'{}'),
    'coverage_provenance','reviewer_supplied','limit',v_limit,'offset',v_offset);
END $$;

CREATE OR REPLACE FUNCTION matter_archive_private.read_page(
  p_matter uuid, p_input jsonb, p_sources text[], p_jobs uuid[])
RETURNS jsonb LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_page int := (p_input->>'page')::int;
  v_result jsonb;
BEGIN
  IF v_page IS NULL OR v_page < 1 THEN RAISE EXCEPTION 'Invalid page'; END IF;
  SELECT jsonb_build_object('id',i.id,'source',i.source,'source_id',i.summary->>'source_id',
    'job_id',i.job_id,'digest',i.digest,'part_id',f->>'part_id','name',f->>'name',
    'sha256',f->>'sha256','original_sha256',i.summary->>'original_sha256',
    'page',v_page,'page_count',f->'page_count','text',f->'pages'->>(v_page-1),
    'provenance','reviewer_supplied','provider_verified',false,
    'gap',CASE WHEN nullif(btrim(f->'pages'->>(v_page-1)),'') IS NULL THEN 'No extracted text for this page.' END)
  INTO v_result FROM matter_archive_private.items i
  CROSS JOIN LATERAL jsonb_array_elements(i.record_data->'files') f
  WHERE i.matter_id = p_matter AND i.source = ANY(p_sources) AND i.job_id = ANY(p_jobs)
    AND i.id = (p_input->>'id')::uuid AND f->>'part_id' = p_input->>'part_id'
    AND v_page <= jsonb_array_length(f->'pages');
  RETURN coalesce(v_result,jsonb_build_object('error','Page unavailable.'));
END $$;

-- A batch is atomic. An unavailable source, invalid part or mismatched event
-- rejects the whole batch. Retry smaller reviewed batches with a fresh plan.
CREATE OR REPLACE FUNCTION matter_archive_private.write_batch(
  p_kind text, p_apply boolean, p_matter uuid, p_input jsonb, p_sources text[], p_jobs uuid[])
RETURNS jsonb LANGUAGE plpgsql SET search_path = '' SET timezone = 'UTC' AS $$
DECLARE
  v_requested text[];
  v_rows jsonb;
  r jsonb;
  v_item jsonb;
  v_digest text;
  v_id uuid;
  v_part text;
  v_event uuid;
  v_exhibit uuid;
  v_date date;
  v_keys text[] := '{}';
  v_duplicate boolean;
  v_duplicates int := 0;
  v_missing int := 0;
  v_truncated int := 0;
  v_ids uuid[] := '{}';
  v_evidence_ids uuid[] := '{}';
  v_count int;
  v_stored int;
  v_receipt uuid;
BEGIN
  IF p_kind = 'matter_sources' THEN
    IF jsonb_typeof(p_input->'sources') IS DISTINCT FROM 'array'
       OR jsonb_array_length(p_input->'sources') > 128
       OR EXISTS (SELECT FROM jsonb_array_elements(p_input->'sources') s
           WHERE jsonb_typeof(s) <> 'string' OR matter_archive_private.permitted(s #>> '{}') IS NOT TRUE)
    THEN RAISE EXCEPTION 'Invalid source'; END IF;
    v_requested := ARRAY(SELECT DISTINCT s FROM jsonb_array_elements_text(p_input->'sources') s ORDER BY s);
    IF p_apply THEN
      DELETE FROM matter_archive_private.grants g WHERE g.matter_id = p_matter
        AND g.user_id = auth.uid() AND NOT g.source = ANY(v_requested);
      INSERT INTO matter_archive_private.grants(matter_id,user_id,source)
      SELECT p_matter,auth.uid(),s FROM unnest(v_requested) s ON CONFLICT DO NOTHING;
    END IF;
    RETURN jsonb_build_object('sources',v_requested,'previous_sources',p_sources,
      'added',ARRAY(SELECT unnest(v_requested) EXCEPT SELECT unnest(p_sources)),
      'removed',ARRAY(SELECT unnest(p_sources) EXCEPT SELECT unnest(v_requested)),
      'duplicates',jsonb_array_length(p_input->'sources')-cardinality(v_requested));
  END IF;

  v_rows := CASE WHEN p_kind='matter_import' THEN p_input->'items' ELSE p_input->'selections' END;
  IF jsonb_typeof(v_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(v_rows) NOT BETWEEN 1 AND 250
     OR coalesce(jsonb_typeof(p_input->'coverage'),'object') <> 'object'
  THEN RAISE EXCEPTION 'Invalid batch'; END IF;

  FOR r IN SELECT value FROM jsonb_array_elements(v_rows) LOOP
    IF p_kind='matter_import' THEN
      IF (r->>'source' = ANY(p_sources)) IS NOT TRUE OR
         ((r->>'job_id')::uuid = ANY(p_jobs)) IS NOT TRUE
      THEN RAISE EXCEPTION 'Unavailable record'; END IF;
      v_item := matter_archive_private.normalize(r);
      v_digest := encode(sha256(convert_to(v_item::text,'UTF8')),'hex');
      SELECT i.id INTO v_id FROM matter_archive_private.items i
        WHERE i.matter_id = p_matter AND i.digest = v_digest;
      v_duplicate := v_id IS NOT NULL OR v_digest = ANY(v_keys);
      IF p_apply AND NOT v_duplicate THEN
        INSERT INTO matter_archive_private.items(matter_id,job_id,source,sent_at,digest,summary,record_data,captured_by)
        VALUES(p_matter,(v_item->>'job_id')::uuid,v_item->>'source',(v_item->>'sent_at')::timestamptz,
               v_digest,matter_archive_private.preview(v_item),v_item,auth.uid()) RETURNING id INTO v_id;
      END IF;
      v_missing := v_missing + (SELECT count(*) FROM jsonb_array_elements(v_item->'files') f
        WHERE f->>'available' = 'false');
      IF v_item->>'fidelity' = 'truncated' THEN v_truncated := v_truncated + 1; END IF;
    ELSE
      v_id := (r->>'id')::uuid;
      v_part := coalesce(r->>'part_id','');
      v_event := (r->>'event_id')::uuid;
      v_date := coalesce((r->>'dated_on')::date,public.app_today());
      IF jsonb_typeof(r->'title') IS DISTINCT FROM 'string' OR btrim(r->>'title') = ''
         OR jsonb_typeof(r->'explanation') IS DISTINCT FROM 'string' OR btrim(r->>'explanation') = ''
         OR (r->>'dated_on' IS NOT NULL AND r->>'dated_on' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
         OR length(r->>'title')>500 OR length(r->>'explanation')>8000 OR NOT isfinite(v_date)
         OR (r->>'part_id' IS NOT NULL AND (jsonb_typeof(r->'part_id') <> 'string' OR btrim(v_part) = ''))
      THEN RAISE EXCEPTION 'Invalid selection'; END IF;
      PERFORM FROM matter_archive_private.items i WHERE i.id = v_id AND i.matter_id = p_matter
        AND i.job_id = ANY(p_jobs) AND i.source = ANY(p_sources)
        AND (v_part = '' OR EXISTS (SELECT FROM jsonb_array_elements(i.record_data->'files') f
          WHERE f->>'part_id' = v_part AND (f->>'available' = 'true'
            OR nullif(f->>'text','') IS NOT NULL OR jsonb_array_length(f->'pages') > 0)));
      IF NOT FOUND THEN RAISE EXCEPTION 'Selection unavailable'; END IF;
      IF v_event IS NOT NULL THEN
        PERFORM FROM public.legal_matter_entries e WHERE e.id = v_event
          AND e.matter_id = p_matter AND e.kind = 'event' AND e.voided_at IS NULL FOR SHARE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Event unavailable'; END IF;
      END IF;
      v_digest := v_id::text || ':' || v_part;
      SELECT e.id INTO v_exhibit FROM matter_archive_private.exhibits e
        WHERE e.item_id = v_id AND e.part_id = v_part;
      v_duplicate := v_exhibit IS NOT NULL OR v_digest = ANY(v_keys);
      IF p_apply AND NOT v_duplicate THEN
        INSERT INTO matter_archive_private.exhibits(item_id,part_id,title,explanation,dated_on,event_id,promoted_by)
          VALUES(v_id,v_part,r->>'title',r->>'explanation',v_date,v_event,auth.uid())
          RETURNING id INTO v_exhibit;
      END IF;
      IF v_exhibit IS NOT NULL THEN v_evidence_ids := array_append(v_evidence_ids,v_exhibit); END IF;
    END IF;
    IF v_duplicate THEN v_duplicates := v_duplicates+1; END IF;
    v_keys := array_append(v_keys,v_digest);
    IF v_id IS NOT NULL THEN v_ids := array_append(v_ids,v_id); END IF;
  END LOOP;

  v_count := jsonb_array_length(v_rows)-v_duplicates;
  IF p_apply AND p_kind='matter_import' THEN
    INSERT INTO matter_archive_private.imports(matter_id,user_id,sources,job_ids,coverage)
      VALUES(p_matter,auth.uid(),p_sources,p_jobs,coalesce(p_input->'coverage','{}')) RETURNING id INTO v_receipt;
    SELECT count(*) INTO v_stored FROM matter_archive_private.items i
      WHERE i.matter_id = p_matter AND i.id = ANY(v_ids) AND i.digest = ANY(v_keys);
    IF v_stored <> (SELECT count(DISTINCT k) FROM unnest(v_keys) k) THEN RAISE EXCEPTION 'Verification failed'; END IF;
  END IF;
  RETURN jsonb_build_object('requested',jsonb_array_length(v_rows),'new',v_count,
    'duplicates',v_duplicates,'skipped',v_duplicates,'failed',0,
    'imported',CASE WHEN p_apply AND p_kind='matter_import' THEN v_count ELSE 0 END,
    'promoted',CASE WHEN p_apply AND p_kind='evidence_import' THEN v_count ELSE 0 END,
    'missing_files',v_missing,'truncated',v_truncated,'item_ids',v_ids,'evidence_ids',v_evidence_ids,
    'selected_sources',CASE WHEN p_kind='matter_import' THEN
       ARRAY(SELECT DISTINCT x->>'source' FROM jsonb_array_elements(v_rows) x)
       ELSE ARRAY(SELECT DISTINCT i.source FROM matter_archive_private.items i WHERE i.id = ANY(v_ids)) END,
    'import_id',v_receipt,'provenance','reviewer_supplied','provider_verified',false);
END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA matter_archive_private FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.matter_archive(p_action text, p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET timezone = 'UTC' AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_matter uuid;
  v_jobs uuid[];
  v_sources text[];
  v_access jsonb;
  v_result jsonb;
  v_action text := 'unsupported';
  v_kind text;
  v_apply boolean;
  v_hash text;
  v_request text;
  v_revision bigint;
  v_audit jsonb := '{}';
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Sign in required.' USING ERRCODE = '42501'; END IF;
  BEGIN
    v_matter := (p_input->>'matter_id')::uuid;
    IF p_action IS NULL
      OR p_action NOT IN ('archive_sources','get_matter_communications','read_evidence_page',
        'plan_matter_sources','apply_matter_sources','plan_matter_import','apply_matter_import',
        'plan_evidence_import','apply_evidence_import')
    THEN RAISE EXCEPTION 'Unavailable'; END IF;

    v_action := p_action;
    IF public.matter_archive_allowed(v_matter) IS NOT TRUE THEN RAISE EXCEPTION 'Unavailable'; END IF;
    -- Serialize plan/apply and source replacement per owner. Lock in the same
    -- order as matter_scope so a concurrent release or revocation cannot race.
    PERFORM FROM public.legal_matters WHERE id = v_matter FOR SHARE;
    PERFORM FROM public.matter_archive_members m WHERE m.matter_id = v_matter
      AND m.user_id = v_actor AND m.role='owner' AND m.revoked_at IS NULL FOR UPDATE;
    IF NOT FOUND OR public.matter_archive_allowed(v_matter) IS NOT TRUE THEN
      RAISE EXCEPTION 'Unavailable';
    END IF;
    v_jobs := ARRAY(SELECT s.job_id FROM public.matter_archive_scope s
      WHERE s.matter_id = v_matter ORDER BY s.is_base DESC,s.job_id);
    v_sources := ARRAY(SELECT g.source FROM matter_archive_private.grants g
      WHERE g.matter_id = v_matter AND g.user_id = v_actor AND matter_archive_private.permitted(g.source)
      ORDER BY g.source);
    v_access := jsonb_build_object('matter_id',v_matter,'job_ids',v_jobs,'sources',v_sources);
    v_audit := jsonb_build_object('sources',v_sources,'job_ids',v_jobs);

    IF p_action = 'archive_sources' THEN
      v_result := v_access;
    ELSIF p_action='get_matter_communications' THEN
      v_result := v_access || matter_archive_private.search(v_matter,p_input,v_sources,v_jobs);
      v_audit := v_audit || jsonb_build_object('items',ARRAY(
        SELECT x->>'id' FROM jsonb_array_elements(v_result->'items') x),
        'detail',p_input->>'id' IS NOT NULL,'total',v_result->'total');
    ELSIF p_action='read_evidence_page' THEN
      v_result := matter_archive_private.read_page(v_matter,p_input,v_sources,v_jobs);
      v_audit := v_audit || jsonb_build_object('id',v_result->'id','part_id',v_result->'part_id','page',v_result->'page');
    ELSE
      v_apply := starts_with(p_action,'apply_');
      v_kind := substr(p_action,CASE WHEN v_apply THEN 7 ELSE 6 END);
      SELECT coalesce(max(a.id),0) INTO v_revision FROM matter_archive_private.audit a
        WHERE a.matter_id=v_matter AND starts_with(a.action,'apply_') AND a.plan_hash IS NOT NULL;
      v_request := encode(sha256(convert_to(jsonb_build_array(v_actor,v_kind,v_access,v_revision,
                   public.app_today(),p_input-'plan_hash')::text,'UTF8')),'hex');
      IF v_apply THEN
        v_hash := p_input->>'plan_hash';
        IF NOT EXISTS (SELECT FROM matter_archive_private.audit a
          WHERE a.actor=v_actor AND a.matter_id=v_matter AND a.action='plan_'||v_kind
            AND a.request_digest=v_request AND a.plan_hash=v_hash
            AND a.at_time > clock_timestamp()-interval '30 minutes')
        THEN RAISE EXCEPTION 'Plan unavailable'; END IF;
      ELSE
        v_hash := encode(sha256(convert_to(v_request || gen_random_uuid()::text,'UTF8')),'hex');
      END IF;
      v_result := v_access || matter_archive_private.write_batch(v_kind,v_apply,v_matter,p_input,v_sources,v_jobs)
        || jsonb_build_object('applied',v_apply,'plan_hash',v_hash,'audience','matter_owner_only',
          'released_to_firm',false,'job_visible',false,'notifications',false,'source_writes',false,
          'expires_in_minutes',30);
      v_audit := v_result-'plan_hash';
    END IF;
  EXCEPTION WHEN data_exception OR raise_exception OR integrity_constraint_violation THEN
    -- Roll back the entire batch and retain an audit entry without error text
    -- from casts, checks, or lookups that could disclose private data.
    v_hash := NULL;
    v_request := NULL;
    v_audit := '{}';
    v_result := jsonb_build_object('error','Archive unavailable. Check access, scope, input and plan freshness.');
  END;
  INSERT INTO matter_archive_private.audit(matter_id,actor,action,plan_hash,request_digest,details)
    VALUES(v_matter,v_actor,v_action,v_hash,v_request,v_audit || jsonb_build_object('denied',v_result ? 'error'));
  RETURN v_result;
END $$;
REVOKE ALL ON FUNCTION public.matter_archive(text,jsonb) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.matter_archive(text,jsonb) TO authenticated;

-- Focused migration checks. No application rows, auth claims or live sources.
-- Fail closed if a default grant would expose raw archives or exhibits.
DO $archive_checks$
DECLARE
  who text;
  f jsonb := '{"part_id":"p1","name":"sample.txt","mime_type":"text/plain",
               "content_base64":"YWJj","pages":["test page"]}';
  sample jsonb := '{"source":"local","job_id":"00000000-0000-4000-8000-000000000001",
    "source_id":"synthetic","thread_id":"synthetic","channel":"file","direction":"unknown",
    "sent_at":"2026-01-01T12:00:00Z","sender":"","recipients":[],"subject":"Sample",
    "body":"","fidelity":"original","provider_verified":true}';
  normalized jsonb;
BEGIN
  FOREACH who IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
    IF has_schema_privilege(who,'matter_archive_private','USAGE')
       OR EXISTS (SELECT FROM pg_catalog.pg_class c
         WHERE c.relnamespace = 'matter_archive_private'::regnamespace AND c.relkind='r'
           AND (NOT c.relrowsecurity OR has_table_privilege(who,c.oid,
             'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')))
       OR has_function_privilege(who,'public.matter_archive(text,jsonb)','EXECUTE') <> (who='authenticated')
    THEN RAISE EXCEPTION 'Unexpected archive privileges for %',who; END IF;
  END LOOP;
  sample := sample || jsonb_build_object('files',jsonb_build_array(f));
  normalized := matter_archive_private.normalize(sample);
  IF normalized->>'provider_verified' IS DISTINCT FROM 'false'
    OR normalized#>>'{files,0,sha256}' IS DISTINCT FROM encode(sha256('abc'::bytea),'hex')
    OR (matter_archive_private.preview(normalized)#>'{files,0}') ?| ARRAY['content_base64','pages']
  THEN RAISE EXCEPTION 'Archive provenance, checksum or preview failed'; END IF;
  BEGIN
    PERFORM matter_archive_private.normalize(jsonb_set(sample,'{files,0,sha256}',to_jsonb(repeat('0',64))));
    RAISE EXCEPTION 'Accepted wrong checksum' USING ERRCODE='check_violation';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Attachment checksum mismatch' THEN RAISE; END IF;
  END;
END $archive_checks$;

SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
