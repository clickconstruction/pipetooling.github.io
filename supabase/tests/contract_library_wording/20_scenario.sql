-- The Contract library keeps every wording a paper has had (the contract editor's change 4, migration
-- *_contract_library_every_wording_kept). contract_text_versions was written for a customer's paper alone, so a staff
-- paper's and a sub's paper's save overwrote the words with nothing kept.
-- First, what the migration made of 10_fixtures.sql's three papers, after it was applied over them twice: the paper
-- with no history has one first row of its words, the paper whose words moved unseen has one more row of what it says
-- now, and the paper whose history was whole has what it had. A second apply added nothing to any of them.
-- Then, inside one transaction that rolls back: a staff paper, a sub's and a customer's each write one row when added
-- and one for each change of words, format, name or version date; a change of audience or of tags writes none; a
-- delete writes its row and the earlier words stay on record; and the mutant, the old customer-only trigger put back
-- inside a savepoint, where a staff paper's save is kept nowhere.
-- Run as postgres. Raises on the first failed assertion; ends with "contract_library_wording PASSED". See
-- scripts/pgtest-contract-library-wording.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA clw;
CREATE FUNCTION clw.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
-- A paper's history as one line: each row's kind and words, oldest first. Rows of one instant are ordered by words.
CREATE FUNCTION clw.history(paper uuid) RETURNS text LANGUAGE sql AS $$
  SELECT COALESCE(string_agg(v.change_kind || ':' || v.body, ' | ' ORDER BY v.changed_at, v.body), '(none)')
  FROM public.contract_text_versions v WHERE v.source_kind = 'contract_book' AND v.source_key = paper::text
$$;
CREATE FUNCTION clw.rows_of(paper uuid) RETURNS text LANGUAGE sql AS $$
  SELECT count(*)::text FROM public.contract_text_versions v WHERE v.source_kind = 'contract_book' AND v.source_key = paper::text
$$;

-- ── What the migration made of the three fixtures ────────────────────────────────────────────────────────────────
SELECT clw.same('a paper with no history gets one first row of what it says',
  clw.history('00000000-0000-0000-0000-0000000c1bd1'), 'baseline:Staff words, first.');
SELECT clw.same('a paper whose words moved unseen gets one row of what it says now, once',
  clw.history('00000000-0000-0000-0000-0000000c1bd2'), 'changed:Sub words, first. | changed:Sub words, second.');
SELECT clw.same('a paper whose history was whole is left alone',
  clw.history('00000000-0000-0000-0000-0000000c1bd3'), 'changed:Customer words, first.');
SELECT clw.same('both triggers stand on the table with no audience test',
  (SELECT string_agg(t.tgname || '=' || (pg_get_triggerdef(t.oid) ~* 'WHEN')::text, ',' ORDER BY t.tgname)
     FROM pg_trigger t WHERE t.tgrelid = 'public.contract_template_documents'::regclass AND t.tgname LIKE 'contract_book_version_on_%'),
  'contract_book_version_on_delete=false,contract_book_version_on_write=false');

-- ── Every audience, every kind of save ───────────────────────────────────────────────────────────────────────────
INSERT INTO public.contract_template_documents (id, template_id, document_name, book_body_html, book_body_format, audience) VALUES
  ('00000000-0000-0000-0000-0000000c1be1', '00000000-0000-0000-0000-0000000c1b01', 'Bed secrecy paper', 'One.', 'plain', 'staff'),
  ('00000000-0000-0000-0000-0000000c1be2', '00000000-0000-0000-0000-0000000c1b01', 'Bed sub exhibit', 'Sub one.', 'plain', 'sub'),
  ('00000000-0000-0000-0000-0000000c1be3', '00000000-0000-0000-0000-0000000c1b01', 'Bed warranty terms', 'Customer one.', 'plain', 'customer');
SELECT clw.same('a staff paper added writes one row', clw.history('00000000-0000-0000-0000-0000000c1be1'), 'changed:One.');
SELECT clw.same('a sub''s paper added writes one row', clw.history('00000000-0000-0000-0000-0000000c1be2'), 'changed:Sub one.');
SELECT clw.same('a customer''s paper added writes one row', clw.history('00000000-0000-0000-0000-0000000c1be3'), 'changed:Customer one.');

UPDATE public.contract_template_documents SET book_body_html = 'Two.' WHERE id = '00000000-0000-0000-0000-0000000c1be1';
SELECT clw.same('a staff paper''s new words write a row, and the words before stay on record',
  clw.history('00000000-0000-0000-0000-0000000c1be1'), 'changed:One. | changed:Two.');
UPDATE public.contract_template_documents SET book_body_html = 'Sub two.' WHERE id = '00000000-0000-0000-0000-0000000c1be2';
SELECT clw.same('a sub''s paper''s new words write a row', clw.rows_of('00000000-0000-0000-0000-0000000c1be2'), '2');
UPDATE public.contract_template_documents SET book_body_html = 'Customer two.' WHERE id = '00000000-0000-0000-0000-0000000c1be3';
SELECT clw.same('a customer''s paper''s new words still write a row', clw.rows_of('00000000-0000-0000-0000-0000000c1be3'), '2');

UPDATE public.contract_template_documents SET book_body_html = 'Two.' WHERE id = '00000000-0000-0000-0000-0000000c1be1';
SELECT clw.same('a save of the same words writes nothing', clw.rows_of('00000000-0000-0000-0000-0000000c1be1'), '2');
UPDATE public.contract_template_documents SET audience = 'sub' WHERE id = '00000000-0000-0000-0000-0000000c1be1';
SELECT clw.same('a change of audience alone writes nothing', clw.rows_of('00000000-0000-0000-0000-0000000c1be1'), '2');
UPDATE public.contract_template_documents SET tags = ARRAY['bed'] WHERE id = '00000000-0000-0000-0000-0000000c1be1';
SELECT clw.same('a change of tags alone writes nothing', clw.rows_of('00000000-0000-0000-0000-0000000c1be1'), '2');

UPDATE public.contract_template_documents SET document_name = 'Bed secrecy paper, renamed' WHERE id = '00000000-0000-0000-0000-0000000c1be1';
SELECT clw.same('a new name writes a row', clw.rows_of('00000000-0000-0000-0000-0000000c1be1'), '3');
SELECT clw.same('... which holds the new name', (SELECT count(*)::text FROM public.contract_text_versions v
  WHERE v.source_key = '00000000-0000-0000-0000-0000000c1be1' AND v.name = 'Bed secrecy paper, renamed' AND v.body = 'Two.'), '1');
UPDATE public.contract_template_documents SET book_body_format = 'markdown' WHERE id = '00000000-0000-0000-0000-0000000c1be1';
SELECT clw.same('a new format writes a row', clw.rows_of('00000000-0000-0000-0000-0000000c1be1'), '4');
UPDATE public.contract_template_documents SET book_version_date = DATE '2026-11-01' WHERE id = '00000000-0000-0000-0000-0000000c1be1';
SELECT clw.same('a new version date writes a row', clw.rows_of('00000000-0000-0000-0000-0000000c1be1'), '5');

DELETE FROM public.contract_template_documents WHERE id = '00000000-0000-0000-0000-0000000c1be1';
SELECT clw.same('a deleted staff paper writes its removed row', (SELECT count(*)::text FROM public.contract_text_versions v
  WHERE v.source_key = '00000000-0000-0000-0000-0000000c1be1' AND v.change_kind = 'removed'), '1');
SELECT clw.same('... and what it said is still on record', (SELECT count(*)::text FROM public.contract_text_versions v
  WHERE v.source_key = '00000000-0000-0000-0000-0000000c1be1' AND v.change_kind = 'changed' AND v.body IN ('One.', 'Two.')), '5');

-- ── The mutant: the customer-only trigger put back ───────────────────────────────────────────────────────────────
SAVEPOINT mutant;
CREATE OR REPLACE TRIGGER contract_book_version_on_write
  AFTER INSERT OR UPDATE OF book_body_html, book_body_format, document_name, book_version_date, audience ON public.contract_template_documents
  FOR EACH ROW WHEN (NEW.audience = 'customer') EXECUTE FUNCTION public.record_contract_book_version();
UPDATE public.contract_template_documents SET book_body_html = 'Sub three.' WHERE id = '00000000-0000-0000-0000-0000000c1be2';
SELECT clw.same('mutant: with the old trigger a sub''s paper''s new words are kept nowhere', clw.rows_of('00000000-0000-0000-0000-0000000c1be2'), '2');
ROLLBACK TO SAVEPOINT mutant;
UPDATE public.contract_template_documents SET book_body_html = 'Sub three.' WHERE id = '00000000-0000-0000-0000-0000000c1be2';
SELECT clw.same('... and with the migration''s trigger back they are kept', clw.rows_of('00000000-0000-0000-0000-0000000c1be2'), '3');

DO $$ BEGIN RAISE NOTICE 'contract_library_wording PASSED'; END $$;
ROLLBACK;
