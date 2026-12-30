SET lock_timeout = '3s';

-- An office question is neither a portal question nor a dated plan. Never add it to
-- the packet, mailbox archive, firm request queue, deadline counts or reminders.
CREATE TABLE IF NOT EXISTS matter_archive_private.discovery_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  matter_id uuid NOT NULL REFERENCES public.legal_matters(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 500),
  notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 2000),
  origin text NOT NULL CHECK (origin IN ('ai','office')),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  owner_id uuid,
  response text CHECK (length(btrim(response)) BETWEEN 1 AND 4000),
  responded_by uuid,
  responded_at timestamptz,
  revision integer NOT NULL DEFAULT 1
);
ALTER TABLE matter_archive_private.discovery_questions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON matter_archive_private.discovery_questions FROM PUBLIC, anon, authenticated;
CREATE UNIQUE INDEX IF NOT EXISTS legal_discovery_open_once
  ON matter_archive_private.discovery_questions(matter_id,lower(btrim(body))) WHERE responded_at IS NULL;
CREATE INDEX IF NOT EXISTS legal_discovery_case ON matter_archive_private.discovery_questions(matter_id,created_at);

-- Use the same office roster as planned steps. No person matters or portal callers.
CREATE OR REPLACE FUNCTION matter_archive_private.discovery_reader(writing boolean)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT public.legal_office_can_read() AND EXISTS (
   SELECT FROM public.users u WHERE u.id=auth.uid() AND public.legal_action_eligible(u,false)
   AND (NOT writing OR u.read_only IS FALSE));
$$;
REVOKE ALL ON FUNCTION matter_archive_private.discovery_reader(boolean) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.legal_discovery_questions(p_matter_id uuid DEFAULT NULL, p_answered boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF matter_archive_private.discovery_reader(false) IS NOT TRUE THEN RAISE insufficient_privilege; END IF;
  RETURN jsonb_build_object('items', COALESCE((
    SELECT jsonb_agg(to_jsonb(q) || jsonb_build_object('payer_name',m.payer_name,
      'owner_name',o.name,'author_name',a.name,'responder_name',r.name,
      'active',m.closed_at IS NULL AND m.stage<>'written_down')
      ORDER BY COALESCE(q.responded_at,q.created_at) DESC,q.id)
    FROM matter_archive_private.discovery_questions q
    JOIN public.legal_matters m ON m.id=q.matter_id AND m.kind='account'
    LEFT JOIN public.users o ON o.id=q.owner_id AND public.legal_action_eligible(o,false)
    LEFT JOIN public.users a ON a.id=q.created_by
    LEFT JOIN public.users r ON r.id=q.responded_by
    WHERE (q.responded_at IS NOT NULL)=p_answered AND
      (m.id=p_matter_id OR (p_matter_id IS NULL AND m.closed_at IS NULL AND m.stage<>'written_down'))
  ), '[]'::jsonb));
END;
$$;
REVOKE ALL ON FUNCTION public.legal_discovery_questions(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.legal_discovery_questions(uuid,boolean) TO authenticated;

-- The input cannot choose the badge. Only the dev plan/apply path adds AI questions.
CREATE OR REPLACE FUNCTION public.dev_legal_question_write(p jsonb, p_dry_run boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  m public.legal_matters%ROWTYPE;
  item jsonb;
  items jsonb := '[]';
  keys text[] := '{}';
  question text;
  note text;
  ids uuid[] := '{}';
  new_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_dev() OR matter_archive_private.discovery_reader(true) IS NOT TRUE
    THEN RAISE insufficient_privilege; END IF;
  IF jsonb_typeof(p) IS DISTINCT FROM 'object' OR p - ARRAY['matter_id','questions'] <> '{}'
     OR jsonb_typeof(p->'questions') IS DISTINCT FROM 'array' OR jsonb_array_length(p->'questions') NOT BETWEEN 1 AND 10
    THEN RAISE EXCEPTION 'Provide a matter and one to ten questions'; END IF;
  SELECT * INTO m FROM public.legal_matters WHERE id=(p->>'matter_id')::uuid AND kind='account'
    AND closed_at IS NULL AND stage<>'written_down' FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Select an active account matter'; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(p->'questions') LOOP
    question := btrim(item->>'body');
    note := btrim(coalesce(item->>'notes',''));
    IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR item - ARRAY['body','notes'] <> '{}'
      OR jsonb_typeof(item->'body') IS DISTINCT FROM 'string' OR (item ? 'notes' AND jsonb_typeof(item->'notes') <> 'string')
      OR length(question) NOT BETWEEN 1 AND 500 OR length(note)>2000
      THEN RAISE EXCEPTION 'Check question and notes'; END IF;
    IF lower(question)=ANY(keys) OR EXISTS (SELECT FROM matter_archive_private.discovery_questions q
      WHERE q.matter_id=m.id AND lower(btrim(q.body))=lower(question) AND q.responded_at IS NULL)
      THEN RAISE EXCEPTION 'Duplicate open question. Review existing questions before retrying.'; END IF;
    keys := array_append(keys,lower(question));
    items := items || jsonb_build_array(jsonb_build_object('body',question,'notes',note));
    IF p_dry_run IS FALSE THEN
      INSERT INTO matter_archive_private.discovery_questions(matter_id,body,notes,origin,created_by)
        VALUES(m.id,question,note,'ai',auth.uid()) RETURNING id INTO new_id;
      ids := array_append(ids,new_id);
    END IF;
  END LOOP;
  RETURN jsonb_build_object('dry_run',p_dry_run IS NOT FALSE,'matter',jsonb_build_object('id',m.id,'payer_name',m.payer_name,'stage',m.stage),
    'origin','ai','audience','legal_office','firm_reads_it',false,'assigned',false,'deadline',false,
    'questions',items,'ids',ids);
END;
$$;
REVOKE ALL ON FUNCTION public.dev_legal_question_write(jsonb,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.dev_legal_question_write(jsonb,boolean) TO authenticated;

-- Office writers may ask, assign or record a response. Preserve original attribution,
-- and reject concurrent edits, closed matters and overwriting an existing response.
CREATE OR REPLACE FUNCTION public.legal_discovery_update(p_matter_id uuid, p_action text, p_id uuid DEFAULT NULL,
  p_revision integer DEFAULT NULL, p_text text DEFAULT NULL, p_owner uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE saved uuid;
BEGIN
  IF matter_archive_private.discovery_reader(true) IS NOT TRUE THEN RAISE insufficient_privilege; END IF;
  PERFORM FROM public.legal_matters WHERE id=p_matter_id AND kind='account' AND closed_at IS NULL
    AND stage<>'written_down' FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Select an active account matter'; END IF;
  IF p_action='ask' AND p_id IS NULL AND length(btrim(p_text)) BETWEEN 1 AND 500 THEN
    INSERT INTO matter_archive_private.discovery_questions(matter_id,body,origin,created_by)
      VALUES(p_matter_id,btrim(p_text),'office',auth.uid()) RETURNING id INTO saved;
  ELSIF p_action='assign' THEN
    IF p_owner IS NOT NULL AND NOT EXISTS (SELECT FROM public.users u WHERE u.id=p_owner AND public.legal_action_eligible(u,false))
      THEN RAISE EXCEPTION 'Choose an active office owner'; END IF;
    UPDATE matter_archive_private.discovery_questions SET owner_id=p_owner,revision=revision+1
      WHERE id=p_id AND matter_id=p_matter_id AND revision=p_revision AND responded_at IS NULL RETURNING id INTO saved;
  ELSIF p_action='answer' AND length(btrim(p_text)) BETWEEN 1 AND 4000 THEN
    UPDATE matter_archive_private.discovery_questions SET response=btrim(p_text),responded_by=auth.uid(),responded_at=now(),revision=revision+1
      WHERE id=p_id AND matter_id=p_matter_id AND revision=p_revision AND responded_at IS NULL RETURNING id INTO saved;
  ELSE RAISE EXCEPTION 'Check the question or answer'; END IF;
  IF saved IS NULL THEN RAISE EXCEPTION 'This question changed. Refresh before trying again.'; END IF;
  RETURN jsonb_build_object('id',saved);
EXCEPTION WHEN unique_violation THEN RETURN jsonb_build_object('error','That question is already open.');
END;
$$;
REVOKE ALL ON FUNCTION public.legal_discovery_update(uuid,text,uuid,integer,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.legal_discovery_update(uuid,text,uuid,integer,text,uuid) TO authenticated;

SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
