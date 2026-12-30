SET lock_timeout = '3s';

-- Only sources picked by the respondent belong to the answer. No backfill
-- from the question, even on previously answered rows.
ALTER TABLE matter_archive_private.discovery_questions
  ADD COLUMN IF NOT EXISTS answer_refs jsonb NOT NULL DEFAULT '[]'
    CHECK (answer_refs='[]'::jsonb OR responded_at IS NOT NULL);

-- Both roles use the same case, scope, permission and attachment checks.
-- Never expose raw IDs of unavailable sources to an office reader.
CREATE OR REPLACE FUNCTION matter_archive_private.discovery_source_labels(m uuid, refs jsonb)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT coalesce(jsonb_agg(coalesce(matter_archive_private.question_source(m,r.ref),
    '{"kind":"restricted"}'::jsonb) ORDER BY r.n),'[]'::jsonb)
    FROM jsonb_array_elements(refs) WITH ORDINALITY r(ref,n)
$$;
REVOKE ALL ON FUNCTION matter_archive_private.discovery_source_labels(uuid,jsonb) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.legal_discovery_questions(p_matter_id uuid DEFAULT NULL, p_answered boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF matter_archive_private.discovery_reader(false) IS NOT TRUE THEN RAISE insufficient_privilege; END IF;
  RETURN jsonb_build_object('items', COALESCE((
    SELECT jsonb_agg((to_jsonb(q)-'source_refs'-'answer_refs') || jsonb_build_object('payer_name',m.payer_name,
      'sources',matter_archive_private.discovery_source_labels(m.id,q.source_refs),
      'answer_sources',matter_archive_private.discovery_source_labels(m.id,q.answer_refs),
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

-- The existing answer action checks the writer, active matter, revision and
-- unanswered status, and locks the row. Any source failure rolls it all back.
CREATE OR REPLACE FUNCTION public.legal_discovery_answer(p_matter_id uuid, p_id uuid, p_revision integer,
  p_text text, p_sources jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE saved jsonb; refs jsonb;
BEGIN
  saved := public.legal_discovery_update(p_matter_id,'answer',p_id,p_revision,p_text);
  IF saved ? 'error' THEN RETURN saved; END IF;
  -- Reuse across roles is deliberate. Only duplicates within this answer fail.
  refs := matter_archive_private.question_refs(p_matter_id,p_sources,'[]'::jsonb);
  UPDATE matter_archive_private.discovery_questions SET answer_refs=refs
    WHERE id=p_id AND matter_id=p_matter_id AND revision=p_revision+1 AND responded_by=auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'This question changed. Refresh before trying again.'; END IF;
  RETURN saved;
END $$;
REVOKE ALL ON FUNCTION public.legal_discovery_answer(uuid,uuid,integer,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.legal_discovery_answer(uuid,uuid,integer,text,jsonb) TO authenticated;
