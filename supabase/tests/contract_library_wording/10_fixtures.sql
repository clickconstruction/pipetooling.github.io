-- Three papers as prod held them before *_contract_library_every_wording_kept was pushed. Committed, in the bed's
-- throwaway database alone: the migration is applied again after this file, and it must see them.
--   d1, a staff paper with no history at all: the old triggers never ran for it.
--   d2, a sub's paper whose words moved while no trigger watched: its newest row is not what it says today.
--   d3, a customer's paper whose history is whole: the migration must leave it alone.
-- Never against prod. See scripts/pgtest-contract-library-wording.sh.
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO public.contract_templates (id, name) VALUES ('00000000-0000-0000-0000-0000000c1b01', 'Library wording bed');

INSERT INTO public.contract_template_documents (id, template_id, document_name, book_body_html, book_body_format, audience) VALUES
  ('00000000-0000-0000-0000-0000000c1bd1', '00000000-0000-0000-0000-0000000c1b01', 'Bed staff handbook', 'Staff words, first.', 'plain', 'staff'),
  ('00000000-0000-0000-0000-0000000c1bd2', '00000000-0000-0000-0000-0000000c1b01', 'Bed general conditions', 'Sub words, first.', 'plain', 'sub'),
  ('00000000-0000-0000-0000-0000000c1bd3', '00000000-0000-0000-0000-0000000c1b01', 'Bed customer terms', 'Customer words, first.', 'plain', 'customer');

-- d1: no history. The table has no write policy for the app; postgres removes the rows the new triggers just wrote.
DELETE FROM public.contract_text_versions WHERE source_kind = 'contract_book' AND source_key = '00000000-0000-0000-0000-0000000c1bd1';

-- d2: one row of its first words, then a save nothing recorded.
ALTER TABLE public.contract_template_documents DISABLE TRIGGER contract_book_version_on_write;
UPDATE public.contract_template_documents SET book_body_html = 'Sub words, second.' WHERE id = '00000000-0000-0000-0000-0000000c1bd2';
ALTER TABLE public.contract_template_documents ENABLE TRIGGER contract_book_version_on_write;

COMMIT;
