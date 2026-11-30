-- A paper and nine copies as prod held them before copies named their wording. Committed, in the bed's throwaway
-- database alone: the migration is applied again after this file, and it must see them.
--   The paper said "Words A." (kept Sep 1), then "Words B." (Oct 1), then "Words A." again (Nov 3).
--   The copies are written with the wording trigger off, so none holds a pointer but c9, which is given one by hand.
-- Never against prod. See scripts/pgtest-person-paper-wording-backfill.sh.
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO public.contract_templates (id, name) VALUES ('00000000-0000-0000-0000-0000000f1b01', 'Wording backfill bed');
INSERT INTO public.contract_template_documents (id, template_id, document_name, book_body_html, book_body_format, audience) VALUES
  ('00000000-0000-0000-0000-0000000f1bd1', '00000000-0000-0000-0000-0000000f1b01', 'Bed handbook', 'Words A.', 'plain', 'customer');
UPDATE public.contract_text_versions SET changed_at = TIMESTAMPTZ '2026-09-01 15:00:00+00' WHERE source_key = '00000000-0000-0000-0000-0000000f1bd1';
UPDATE public.contract_template_documents SET book_body_html = 'Words B.' WHERE id = '00000000-0000-0000-0000-0000000f1bd1';
UPDATE public.contract_text_versions SET changed_at = TIMESTAMPTZ '2026-10-01 15:00:00+00' WHERE source_key = '00000000-0000-0000-0000-0000000f1bd1' AND body = 'Words B.';
UPDATE public.contract_template_documents SET book_body_html = 'Words A.' WHERE id = '00000000-0000-0000-0000-0000000f1bd1';
UPDATE public.contract_text_versions SET changed_at = TIMESTAMPTZ '2026-11-03 15:00:00+00'
 WHERE source_key = '00000000-0000-0000-0000-0000000f1bd1' AND body = 'Words A.' AND changed_at <> TIMESTAMPTZ '2026-09-01 15:00:00+00';

ALTER TABLE public.person_contract_documents DISABLE TRIGGER person_paper_names_its_wording;
INSERT INTO public.person_contract_documents (id, person_name, document_name, contract_lineage_id, status, sent_at, signing_body_html, signing_body_format, applied_contract_template_document_id) VALUES
  ('00000000-0000-0000-0000-0000000f1c01', 'Bed Copy One', 'Bed handbook', gen_random_uuid(), 'sent', TIMESTAMPTZ '2026-09-10 16:00:00+00', 'Words A.', 'plain', '00000000-0000-0000-0000-0000000f1bd1'),
  ('00000000-0000-0000-0000-0000000f1c02', 'Bed Copy Two', 'Bed handbook', gen_random_uuid(), 'sent', TIMESTAMPTZ '2026-11-05 16:00:00+00', E'Words A.\n', 'plain', '00000000-0000-0000-0000-0000000f1bd1'),
  ('00000000-0000-0000-0000-0000000f1c03', 'Bed Copy Three', 'Bed handbook', gen_random_uuid(), 'sent', TIMESTAMPTZ '2026-08-01 16:00:00+00', 'Words A.', 'plain', '00000000-0000-0000-0000-0000000f1bd1'),
  ('00000000-0000-0000-0000-0000000f1c04', 'Bed Copy Four', 'Bed handbook', gen_random_uuid(), 'unsent', NULL, 'Words B.', 'plain', '00000000-0000-0000-0000-0000000f1bd1'),
  ('00000000-0000-0000-0000-0000000f1c05', 'Bed Copy Five', 'Bed handbook', gen_random_uuid(), 'sent', TIMESTAMPTZ '2026-11-05 16:00:00+00', 'Words of no wording.', 'plain', '00000000-0000-0000-0000-0000000f1bd1'),
  ('00000000-0000-0000-0000-0000000f1c06', 'Bed Copy Six', 'Bed handbook', gen_random_uuid(), 'sent', TIMESTAMPTZ '2026-11-05 16:00:00+00', 'Words A.', 'plain', NULL),
  ('00000000-0000-0000-0000-0000000f1c07', 'Bed Copy Seven', 'Bed handbook', gen_random_uuid(), 'sent', TIMESTAMPTZ '2026-11-05 16:00:00+00', NULL, 'plain', '00000000-0000-0000-0000-0000000f1bd1'),
  ('00000000-0000-0000-0000-0000000f1c08', 'Bed Copy Eight', 'Bed handbook', gen_random_uuid(), 'sent', TIMESTAMPTZ '2026-11-05 16:00:00+00', 'Words A.', 'html', '00000000-0000-0000-0000-0000000f1bd1');
-- c9 already names a wording, and not the one its words would find: it must be left as it is.
INSERT INTO public.person_contract_documents (id, person_name, document_name, contract_lineage_id, status, sent_at, signing_body_html, signing_body_format, applied_contract_template_document_id, applied_text_version_id)
SELECT '00000000-0000-0000-0000-0000000f1c09', 'Bed Copy Nine', 'Bed handbook', gen_random_uuid(), 'sent', TIMESTAMPTZ '2026-11-05 16:00:00+00', 'Words A.', 'plain', '00000000-0000-0000-0000-0000000f1bd1', v.id
  FROM public.contract_text_versions v WHERE v.source_key = '00000000-0000-0000-0000-0000000f1bd1' AND v.body = 'Words B.';
ALTER TABLE public.person_contract_documents ENABLE TRIGGER person_paper_names_its_wording;

COMMIT;
