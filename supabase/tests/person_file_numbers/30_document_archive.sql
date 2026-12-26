-- #277. Disposable person-file bed only. No real users, evidence or Drive calls.
\set ON_ERROR_STOP 1
BEGIN;
CREATE SCHEMA archive_test;
CREATE FUNCTION archive_test.refused(stmt text, reason text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
  EXCEPTION WHEN OTHERS THEN
    IF strpos(SQLERRM, reason) = 0 THEN RAISE; END IF;
    RAISE NOTICE 'ok: refused %', reason;
    RETURN;
  END;
  RAISE EXCEPTION 'Expected refusal for %', reason;
END $$;
GRANT USAGE ON SCHEMA archive_test TO authenticated;
GRANT EXECUTE ON FUNCTION archive_test.refused(text,text) TO authenticated;

INSERT INTO auth.users(id,email)
SELECT md5('archive_' || name)::uuid, name || '@archive.test'
FROM unnest(ARRAY['dev','readonly','twin','archived','assistant','estimator','controller','master_technician','superintendent','subcontractor','helpers','primary']) name;
INSERT INTO public.users(id,email,name,role)
SELECT id,email,'Sample', CASE WHEN split_part(email,'@',1) IN ('readonly','twin','archived') THEN 'dev'::public.user_role
                              ELSE split_part(email,'@',1)::public.user_role END
FROM auth.users WHERE email LIKE '%@archive.test'
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name;
UPDATE public.users SET read_only = true WHERE id=md5('archive_readonly')::uuid;
UPDATE public.users SET is_digital_twin = true WHERE id=md5('archive_twin')::uuid;
UPDATE public.users SET archived_at = now() WHERE id=md5('archive_archived')::uuid;
INSERT INTO public.people(id,master_user_id,kind,name)
VALUES (md5('person')::uuid,md5('archive_dev')::uuid,'helper','Sample Person'),
       (md5('elsewhere')::uuid,md5('archive_dev')::uuid,'helper','Other Person');
INSERT INTO public.person_file_evidence(id,person_id,dated_on,title,memo,counsel_only)
VALUES (md5('record')::uuid,md5('person')::uuid,'2026-01-01','Sample recording','Test',true),
       (md5('ordinary')::uuid,md5('person')::uuid,'2026-01-02','Ordinary','Test',false),
       (md5('other')::uuid,md5('elsewhere')::uuid,'2026-01-03','Other','Test',false);
INSERT INTO public.documents(id,person_id,title,content,counsel_only,author_label,updated_at,source_drive_file_id,source_sha256,evidence_id)
VALUES (md5('doc')::uuid,md5('person')::uuid,'Sample title','Original',true,'Test','2026-01-01','fixture',repeat('a',64),md5('record')::uuid);

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  who text;
  target text;
  payload jsonb := jsonb_build_object('person_id',md5('person')::uuid,'doc_id',md5('doc')::uuid);
  archive jsonb := payload || '{"archive":true,"expect_updated_at":"2026-01-01T00:00:00Z"}';
  restore jsonb := payload || '{"archive":false}';
  stamp timestamptz;
  r public.person_documents%ROWTYPE;
  preview boolean;
BEGIN
  FOREACH who IN ARRAY ARRAY['assistant','estimator','controller','master_technician','superintendent','subcontractor','helpers','primary','readonly','twin','archived','dev'] LOOP
    PERFORM set_config('request.jwt.claim.sub',md5('archive_' || who)::uuid::text,true);
    IF who = 'dev' THEN EXIT; END IF;
    IF who NOT IN ('readonly','twin') AND EXISTS (SELECT FROM public.person_document_index WHERE id=md5('doc')::uuid) THEN
      RAISE EXCEPTION 'Unexpected index access for %', who;
    END IF;
    PERFORM archive_test.refused(format('SELECT public.dev_person_doc_write(%L,false)',archive),
      CASE WHEN who='readonly' THEN 'Read-only' WHEN who IN ('twin','archived') THEN 'cannot change' ELSE 'devs only' END);
  END LOOP;
  PERFORM archive_test.refused(format('SELECT public.dev_person_doc_write(%L,false)',archive || jsonb_build_object('person_id',md5('elsewhere')::uuid)), 'no document');
  PERFORM archive_test.refused(format('SELECT public.dev_person_doc_write(%L,false)',archive || '{"markdown":"edit"}'::jsonb),'separately');
  PERFORM archive_test.refused(format('SELECT public.dev_person_doc_write(%L,false)',archive || '{"expect_updated_at":"2026-01-01T00:00:00.000001Z"}'::jsonb),'latest version');
  PERFORM public.dev_person_doc_write(archive,true);
  IF EXISTS (SELECT FROM public.person_documents WHERE archived_at IS NOT NULL AND id=md5('doc')::uuid) THEN RAISE EXCEPTION 'Preview wrote'; END IF;
  stamp := (public.dev_person_doc_write(archive,false)->>'updated_at')::timestamptz;
  SELECT * INTO STRICT r FROM public.person_documents WHERE id=md5('doc')::uuid;
  IF r.archived_at IS NULL OR stamp IS DISTINCT FROM r.updated_at THEN RAISE EXCEPTION 'Archive failed'; END IF;
  FOREACH preview IN ARRAY ARRAY[true,false] LOOP
    PERFORM archive_test.refused(format('SELECT public.dev_person_doc_write(%L,%L)',payload || '{"markdown":"edit"}'::jsonb,preview),'restore this document');
    PERFORM archive_test.refused(format('SELECT public.dev_person_doc_write(%L,%L)',payload || '{"evidence_id":null}'::jsonb,preview),'restore this document');
    PERFORM archive_test.refused(format('SELECT public.dev_person_doc_write(%L,%L)',restore || '{"counsel_only":false}'::jsonb,preview),'separately');
  END LOOP;
  PERFORM archive_test.refused('UPDATE public.documents SET content=''stale'' WHERE id=md5(''doc'')::uuid','Restore');
  PERFORM archive_test.refused('UPDATE public.person_documents SET archived_at=NULL, evidence_id=NULL WHERE id=md5(''doc'')::uuid','separately');
  PERFORM archive_test.refused(format('SELECT public.dev_person_doc_write(%L,false)',archive || '{"archive":false}'::jsonb),'latest version');
  PERFORM public.dev_person_doc_write(restore || jsonb_build_object('expect_updated_at',stamp),false);
  SELECT * INTO STRICT r FROM public.person_documents WHERE id=md5('doc')::uuid;
  IF r.archived_at IS NOT NULL OR r.updated_at <= stamp OR r.content <> 'Original' OR r.title <> 'Sample title' OR NOT r.counsel_only
     OR r.source_drive_file_id IS DISTINCT FROM 'fixture' OR r.source_sha256 IS DISTINCT FROM repeat('a',64)
     OR r.evidence_id IS DISTINCT FROM md5('record')::uuid OR EXISTS (SELECT FROM public.document_revisions WHERE document_id=r.id)
  THEN RAISE EXCEPTION 'Archive or restore changed the document or its history'; END IF;
  PERFORM archive_test.refused(format('SELECT public.dev_person_doc_write(%L,false)',payload || '{"counsel_only":false}'::jsonb),'counsel-only');
  PERFORM archive_test.refused(format('SELECT public.dev_person_doc_write(%L,false)',payload || jsonb_build_object('markdown','stale','expect_updated_at',stamp)),'latest version');
  -- Both the underlying table and the writable HR view must enforce the same rule as the RPC.
  FOREACH target IN ARRAY ARRAY['public.documents','public.person_documents'] LOOP
    PERFORM archive_test.refused(format('UPDATE %s SET counsel_only=false WHERE id=%L',target,r.id),'counsel-only');
    PERFORM archive_test.refused(format('UPDATE %s SET evidence_id=%L WHERE id=%L',target,md5('other')::uuid,r.id),'same person');
    PERFORM archive_test.refused(format('INSERT INTO %s(person_id,title,content,author_label,evidence_id) VALUES(%L,%L,%L,%L,%L)',
        target,r.person_id,'Bad link','Sample','Test',r.evidence_id),'counsel-only');
    EXECUTE format('UPDATE %s SET evidence_id=NULL,counsel_only=false WHERE id=%L',target,r.id);
    PERFORM archive_test.refused(format('UPDATE %s SET evidence_id=%L WHERE id=%L',target,r.evidence_id,r.id),'counsel-only');
    EXECUTE format('UPDATE %s SET evidence_id=%L WHERE id=%L',target,md5('ordinary')::uuid,r.id);
    IF NOT EXISTS (SELECT FROM public.documents WHERE id=r.id AND NOT counsel_only AND evidence_id=md5('ordinary')::uuid)
      THEN RAISE EXCEPTION 'Valid ordinary link failed through %',target; END IF;
    EXECUTE format('UPDATE %s SET evidence_id=%L,counsel_only=true WHERE id=%L',target,r.evidence_id,r.id);
    IF NOT EXISTS (SELECT FROM public.documents WHERE id=r.id AND counsel_only AND evidence_id=r.evidence_id)
      THEN RAISE EXCEPTION 'Valid restricted link failed through %',target; END IF;
    RAISE NOTICE 'ok: evidence links through %', target;
  END LOOP;
  PERFORM public.dev_person_doc_write(payload || jsonb_build_object('markdown','New','expect_updated_at',r.updated_at),false);
  IF (SELECT count(*) FROM public.document_revisions WHERE document_id=r.id AND content='Original') <> 1 THEN RAISE EXCEPTION 'Edit lost history'; END IF;
  RAISE NOTICE 'ok: named document archive, restore and subsequent edit';
END $$;
ROLLBACK;
\echo person_file_numbers PASSED
