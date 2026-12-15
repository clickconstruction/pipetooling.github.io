SET lock_timeout = '3s';

-- #277. Keep the current evidence, Drive and counsel checks and the pinned document path.
-- Change only the lookup by named document id. A preview remains a plain read.
DO $migration$
DECLARE
  body text := pg_get_functiondef('public.dev_person_doc_write(jsonb,boolean)'::regprocedure);
  anchor text := 'SELECT * INTO v_doc FROM public.person_documents WHERE id = v_doc_id AND person_id = v_person_id;';
  replacement text := $lookup$IF public.caller_is_archived() OR public.is_digital_twin() THEN
        RAISE EXCEPTION 'dev_person_doc_write: this account cannot change documents' USING ERRCODE = '42501';
      END IF;
      IF p_dry_run THEN
        SELECT * INTO v_doc FROM public.person_documents WHERE id = v_doc_id AND person_id = v_person_id;
      ELSE
        SELECT * INTO v_doc FROM public.person_documents WHERE id = v_doc_id AND person_id = v_person_id FOR UPDATE;
      END IF;
      IF FOUND THEN
        IF v_archive IS NOT NULL AND (v_has_text OR v_counsel IS NOT NULL OR v_evidence_set) THEN
          RAISE EXCEPTION 'dev_person_doc_write: archive or restore separately from edits';
        END IF;
        IF v_doc.archived_at IS NOT NULL AND v_archive IS DISTINCT FROM false THEN
          RAISE EXCEPTION 'dev_person_doc_write: restore this document before editing it';
        END IF;
        v_expect := NULLIF(btrim(p->>'expect_updated_at'), '')::timestamptz;
        IF v_expect IS NOT NULL AND v_expect IS DISTINCT FROM v_doc.updated_at THEN
          RAISE EXCEPTION 'dev_person_doc_write: the document changed. Open it again to read the latest version.';
        END IF;
        v_now := greatest(clock_timestamp(), v_doc.updated_at + interval '1 microsecond');
      END IF;$lookup$;
BEGIN
  IF strpos(body, replacement) > 0 THEN RETURN; END IF;
  IF cardinality(string_to_array(body, anchor)) <> 2 THEN
    RAISE EXCEPTION 'Unexpected dev_person_doc_write definition. Review the named document lookup.';
  END IF;
  EXECUTE replace(body, anchor, replacement);
END
$migration$;

-- The updatable person_documents view and the shared table both reach this trigger.
-- Only the archive stamp and edit attribution may move together. Matter rows are outside it.
CREATE OR REPLACE FUNCTION public.guard_person_document_archive()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  stamps constant text[] := ARRAY['archived_at', 'updated_by', 'updated_at', 'author_label'];
BEGIN
  IF OLD.archived_at IS NOT NULL AND NEW.archived_at IS NOT NULL THEN
    RAISE EXCEPTION 'Restore this document before editing it.';
  END IF;
  IF (to_jsonb(NEW) - stamps) IS DISTINCT FROM (to_jsonb(OLD) - stamps) THEN
    RAISE EXCEPTION 'Archive or restore separately from edits.';
  END IF;
  IF NEW.updated_at <= OLD.updated_at THEN
    NEW.updated_at := greatest(clock_timestamp(), OLD.updated_at + interval '1 microsecond');
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.guard_person_document_archive() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE TRIGGER guard_person_document_archive
  BEFORE UPDATE ON public.documents FOR EACH ROW
  WHEN (OLD.person_id IS NOT NULL AND (OLD.archived_at IS NOT NULL OR NEW.archived_at IS NOT NULL))
  EXECUTE FUNCTION public.guard_person_document_archive();
