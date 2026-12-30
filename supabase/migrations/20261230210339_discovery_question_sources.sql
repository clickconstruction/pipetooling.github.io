SET lock_timeout = '3s';

-- Store only internal references. Never expose this column via to_jsonb(question).
ALTER TABLE matter_archive_private.discovery_questions
  ADD COLUMN IF NOT EXISTS source_refs jsonb NOT NULL DEFAULT '[]';

-- Resolve the current label on every read. Match the archive's owner, job, source
-- and independent grant checks. A withheld label carries no ID or file name.
CREATE OR REPLACE FUNCTION matter_archive_private.question_source(m uuid, ref jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE
  k text:=ref->>'kind';
  sid uuid:=(ref->>'id')::uuid;
  part text:=ref->>'part_id';
  result jsonb;
BEGIN
  IF k='document' AND part IS NULL AND public.legal_office_can_read() IS TRUE THEN
    SELECT jsonb_build_object('kind',k,'id',d.id,'title',d.title,'date',d.dated_on)
      INTO result FROM public.legal_matter_documents d
      WHERE d.id=sid AND d.matter_id=m AND d.voided_at IS NULL
        AND NOT (d.counsel_only AND public.request_is_dev_seat() AND public.counsel_only_held_from_seat());
  ELSIF k='archive' AND public.matter_archive_allowed(m) IS TRUE THEN
    SELECT jsonb_strip_nulls(jsonb_build_object('kind',k,'id',i.id,'title',coalesce(nullif(i.summary->>'subject',''),i.summary->>'channel'),
      'sender',i.summary->>'sender','date',i.sent_at,'digest',i.digest,'part_id',part,'filename',f.file->>'name'))
    INTO result FROM matter_archive_private.items i
    LEFT JOIN LATERAL (SELECT value AS file FROM jsonb_array_elements(i.summary->'files')
      WHERE value->>'part_id'=part AND value->>'available'='true' LIMIT 1) f ON true
    WHERE i.id=sid AND i.matter_id=m AND (part IS NULL OR f.file IS NOT NULL)
      AND EXISTS (SELECT FROM public.matter_archive_scope s WHERE s.matter_id=m AND s.job_id=i.job_id)
      AND EXISTS (SELECT FROM matter_archive_private.grants g WHERE g.matter_id=m AND g.user_id=auth.uid()
        AND g.source=i.source AND matter_archive_private.permitted(g.source));
  END IF;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION matter_archive_private.question_source(uuid,jsonb) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION matter_archive_private.question_refs(m uuid, refs jsonb, prior jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE
  ref jsonb;
  item jsonb;
  result jsonb:='[]';
BEGIN
  IF jsonb_typeof(refs) IS DISTINCT FROM 'array' OR jsonb_array_length(refs) NOT BETWEEN 1 AND 12
    THEN RAISE EXCEPTION 'Choose one to twelve sources.'; END IF;
  IF EXISTS (SELECT FROM jsonb_array_elements(refs) r WHERE r->>'kind'='archive') THEN
    PERFORM FROM public.matter_archive_members WHERE user_id=auth.uid() AND matter_id=m AND role='owner' AND revoked_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
  END IF;
  FOR ref IN SELECT value FROM jsonb_array_elements(refs) LOOP
    IF jsonb_typeof(ref) IS DISTINCT FROM 'object' OR ref-ARRAY['kind','id','part_id'] <> '{}'
      OR jsonb_typeof(ref->'id') IS DISTINCT FROM 'string'
      OR (ref ? 'part_id' AND (jsonb_typeof(ref->'part_id') <> 'string' OR length(ref->>'part_id') NOT BETWEEN 1 AND 200))
      THEN RAISE EXCEPTION 'Invalid source reference.'; END IF;
    item:=matter_archive_private.question_source(m,ref);
    IF item IS NULL THEN RAISE EXCEPTION 'A source is unavailable. Refresh and review your selection.'; END IF;
    ref:=jsonb_strip_nulls(jsonb_build_object('kind',item->>'kind','id',item->>'id','part_id',item->>'part_id'));
    IF EXISTS (SELECT FROM jsonb_array_elements(prior || result) r WHERE r=ref)
      THEN RAISE EXCEPTION 'Source already cited. Refresh questions.'; END IF;
    result:=result || jsonb_build_array(ref);
  END LOOP;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION matter_archive_private.question_refs(uuid,jsonb,jsonb) FROM PUBLIC,anon,authenticated;

-- An office question and its selected sources are one atomic write. Existing
-- questions keep their original author, response, owner and previous references.
CREATE OR REPLACE FUNCTION public.legal_discovery_cite(p_matter_id uuid, p_sources jsonb,
  p_id uuid DEFAULT NULL, p_revision integer DEFAULT NULL, p_text text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE q matter_archive_private.discovery_questions%ROWTYPE; refs jsonb;
BEGIN
  IF matter_archive_private.discovery_reader(true) IS NOT TRUE THEN RAISE insufficient_privilege; END IF;
  PERFORM FROM public.legal_matters WHERE id=p_matter_id AND kind='account' AND closed_at IS NULL
    AND stage<>'written_down' FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Select an active account matter.'; END IF;
  IF p_id IS NULL AND p_revision IS NULL AND length(btrim(p_text)) BETWEEN 1 AND 500 THEN
    refs:=matter_archive_private.question_refs(p_matter_id,p_sources,'[]');
    INSERT INTO matter_archive_private.discovery_questions(matter_id,body,origin,created_by,source_refs)
      VALUES(p_matter_id,btrim(p_text),'office',auth.uid(),refs) RETURNING * INTO q;
  ELSIF p_id IS NOT NULL AND p_text IS NULL THEN
    SELECT * INTO q FROM matter_archive_private.discovery_questions
     WHERE id=p_id AND matter_id=p_matter_id AND revision=p_revision AND responded_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'This question changed. Refresh before trying again.'; END IF;
    refs:=matter_archive_private.question_refs(p_matter_id,p_sources,q.source_refs);
    UPDATE matter_archive_private.discovery_questions SET source_refs=source_refs || refs,revision=revision+1
      WHERE id=p_id RETURNING * INTO q;
  ELSE RAISE EXCEPTION 'Choose an open question or ask a new one.'; END IF;
  RETURN jsonb_build_object('id',q.id,'revision',q.revision);
EXCEPTION WHEN unique_violation THEN RETURN jsonb_build_object('error','That question is already open.');
END $$;
REVOKE ALL ON FUNCTION public.legal_discovery_cite(uuid,jsonb,uuid,integer,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.legal_discovery_cite(uuid,jsonb,uuid,integer,text) TO authenticated;


CREATE OR REPLACE FUNCTION public.legal_discovery_questions(p_matter_id uuid DEFAULT NULL, p_answered boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF matter_archive_private.discovery_reader(false) IS NOT TRUE THEN RAISE insufficient_privilege; END IF;
  RETURN jsonb_build_object('items', COALESCE((
    SELECT jsonb_agg((to_jsonb(q)-'source_refs') || jsonb_build_object('payer_name',m.payer_name,
      'sources',coalesce((SELECT jsonb_agg(coalesce(matter_archive_private.question_source(m.id,r.ref),
            '{"kind":"restricted"}'::jsonb) ORDER BY r.n)
        FROM jsonb_array_elements(q.source_refs) WITH ORDINALITY r(ref,n)),'[]'::jsonb),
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
  q matter_archive_private.discovery_questions%ROWTYPE;
  refs jsonb;
  labels jsonb;
  existing boolean:=false;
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
    IF jsonb_typeof(item) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Check question'; END IF;
    IF item ? 'question_id' THEN
      existing:=true;
      IF item - ARRAY['question_id','revision','sources'] <> '{}' OR jsonb_typeof(item->'revision') IS DISTINCT FROM 'number'
          OR NOT (item ? 'sources') THEN RAISE EXCEPTION 'Provide an open question, revision and sources.'; END IF;
      SELECT * INTO q FROM matter_archive_private.discovery_questions
        WHERE id=(item->>'question_id')::uuid AND matter_id=m.id AND responded_at IS NULL
          AND revision=(item->>'revision')::int FOR UPDATE;
      IF NOT FOUND OR q.id=ANY(ids) THEN RAISE EXCEPTION 'Check question and revision. Refresh before retrying.'; END IF;
      refs:=matter_archive_private.question_refs(m.id,item->'sources',q.source_refs);
      SELECT jsonb_agg(matter_archive_private.question_source(m.id,v) ORDER BY n) INTO labels
        FROM jsonb_array_elements(refs) WITH ORDINALITY r(v,n);
      items:=items || jsonb_build_array(jsonb_build_object('question_id',q.id,'revision',q.revision,
        'body',q.body,'origin',q.origin,'sources',labels));
      ids:=array_append(ids,q.id);
      IF p_dry_run IS FALSE THEN
        UPDATE matter_archive_private.discovery_questions SET source_refs=source_refs || refs,
          revision=revision+1 WHERE id=q.id;
      END IF;
      CONTINUE;
    END IF;
    question := btrim(item->>'body');
    note := btrim(coalesce(item->>'notes',''));
    IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR item - ARRAY['body','notes','sources'] <> '{}'
      OR jsonb_typeof(item->'body') IS DISTINCT FROM 'string' OR (item ? 'notes' AND jsonb_typeof(item->'notes') <> 'string')
      OR length(question) NOT BETWEEN 1 AND 500 OR length(note)>2000
      THEN RAISE EXCEPTION 'Check question and notes'; END IF;
    IF lower(question)=ANY(keys) OR EXISTS (SELECT FROM matter_archive_private.discovery_questions other
      WHERE other.matter_id=m.id AND lower(btrim(other.body))=lower(question) AND other.responded_at IS NULL)
      THEN RAISE EXCEPTION 'Duplicate open question. Review existing questions before retrying.'; END IF;
    keys := array_append(keys,lower(question));
    refs:=CASE WHEN item ? 'sources' THEN matter_archive_private.question_refs(m.id,item->'sources','[]') ELSE '[]' END;
    SELECT jsonb_agg(matter_archive_private.question_source(m.id,v) ORDER BY n) INTO labels
      FROM jsonb_array_elements(refs) WITH ORDINALITY r(v,n);
    items := items || jsonb_build_array(jsonb_build_object('body',question,'notes',note,'origin','ai','sources',coalesce(labels,'[]')));
    IF p_dry_run IS FALSE THEN
      INSERT INTO matter_archive_private.discovery_questions(matter_id,body,notes,origin,created_by,source_refs)
        VALUES(m.id,question,note,'ai',auth.uid(),refs) RETURNING id INTO new_id;
      ids := array_append(ids,new_id);
    END IF;
  END LOOP;
  RETURN jsonb_build_object('dry_run',p_dry_run IS NOT FALSE,'matter',jsonb_build_object('id',m.id,'payer_name',m.payer_name,'stage',m.stage),
    'origin',CASE WHEN existing THEN 'preserved' ELSE 'ai' END,'audience','legal_office','firm_reads_it',false,
    'assigned',CASE WHEN existing THEN NULL ELSE false END,'deadline',false,
    'questions',items,'ids',ids);
END;
$$;
REVOKE ALL ON FUNCTION public.dev_legal_question_write(jsonb,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.dev_legal_question_write(jsonb,boolean) TO authenticated;
