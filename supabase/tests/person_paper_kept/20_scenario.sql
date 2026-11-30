-- A copy names the wording it carries, and a copy that was out and is removed leaves a kept record (the contract
-- editor's keeping design, pieces B and C, migration *_person_paper_names_its_wording_and_is_kept).
-- Inside one transaction that rolls back, on a customer's library paper, whose saves are kept under the history's
-- first trigger and under the wider one alike:
--   B) a copy made with the paper's words names that wording; after the paper's words change the old copy still names
--      the old wording and a new copy names the new one; words that are no kept wording name none; so do another
--      format, no library paper and no words; words written back name their wording again; a copy that stops naming
--      its paper with its words untouched keeps the wording it named; and the mutant, the trigger
--      dropped inside a savepoint, where a copy names nothing.
--   C) an unsent copy that is deleted leaves no record; a sent one and a signed one leave theirs, with their words, who
--      they went to and the wording they named; a copy put back under its id and removed again is written over, never
--      twice; the kept table has row security, one permissive policy, a SELECT, and a signed-in session with no user
--      reads none of it; and the mutant, the delete trigger dropped inside a savepoint, where a sent copy's delete
--      keeps nothing.
-- Run as postgres. Raises on the first failed assertion; ends with "person_paper_kept PASSED". See
-- scripts/pgtest-person-paper-kept.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA ppk;
CREATE FUNCTION ppk.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
-- The words of the wording a copy names, or '(none)'.
CREATE FUNCTION ppk.named(copy uuid) RETURNS text LANGUAGE sql AS $$
  SELECT COALESCE((SELECT v.body FROM public.person_contract_documents d JOIN public.contract_text_versions v ON v.id = d.applied_text_version_id WHERE d.id = copy), '(none)')
$$;
-- A kept record as one line, or '(none)'.
CREATE FUNCTION ppk.kept(copy uuid) RETURNS text LANGUAGE sql AS $$
  SELECT COALESCE((SELECT r.status || '|' || r.person_name || '|' || r.document_name || '|' || COALESCE(r.signer_email, '-') || '|' || COALESCE(r.signing_body_html, '-')
                     || '|' || COALESCE((SELECT v.body FROM public.contract_text_versions v WHERE v.id = r.applied_text_version_id), '-')
                     || '|' || (r.removed_at IS NOT NULL)::text
                   FROM public.person_contract_documents_removed r WHERE r.id = copy), '(none)')
$$;

INSERT INTO public.contract_templates (id, name) VALUES ('00000000-0000-0000-0000-0000000e1b01', 'Kept paper bed');
INSERT INTO public.contract_template_documents (id, template_id, document_name, book_body_html, book_body_format, audience) VALUES
  ('00000000-0000-0000-0000-0000000e1bd1', '00000000-0000-0000-0000-0000000e1b01', 'Bed warranty terms', 'Terms, first.', 'plain', 'customer');

-- ── B) The wording a copy names ──────────────────────────────────────────────────────────────────────────────────
INSERT INTO public.person_contract_documents (id, person_name, document_name, contract_lineage_id, status, signing_body_html, signing_body_format, applied_contract_template_document_id) VALUES
  ('00000000-0000-0000-0000-0000000e1c01', 'Bed Person One', 'Bed warranty terms', gen_random_uuid(), 'unsent', 'Terms, first.', 'plain', '00000000-0000-0000-0000-0000000e1bd1');
SELECT ppk.same('a copy made with the paper''s words names that wording', ppk.named('00000000-0000-0000-0000-0000000e1c01'), 'Terms, first.');

UPDATE public.contract_template_documents SET book_body_html = 'Terms, second.' WHERE id = '00000000-0000-0000-0000-0000000e1bd1';
SELECT ppk.same('after the paper''s words change, the old copy still names the old wording', ppk.named('00000000-0000-0000-0000-0000000e1c01'), 'Terms, first.');

INSERT INTO public.person_contract_documents (id, person_name, document_name, contract_lineage_id, status, signing_body_html, signing_body_format, applied_contract_template_document_id) VALUES
  ('00000000-0000-0000-0000-0000000e1c02', 'Bed Person Two', 'Bed warranty terms', gen_random_uuid(), 'unsent', E'  Terms, second.\n', 'plain', '00000000-0000-0000-0000-0000000e1bd1'),
  ('00000000-0000-0000-0000-0000000e1c03', 'Bed Person Three', 'Bed warranty terms', gen_random_uuid(), 'unsent', 'Terms, changed for this send.', 'plain', '00000000-0000-0000-0000-0000000e1bd1'),
  ('00000000-0000-0000-0000-0000000e1c04', 'Bed Person Four', 'Bed warranty terms', gen_random_uuid(), 'unsent', 'Terms, second.', 'html', '00000000-0000-0000-0000-0000000e1bd1'),
  ('00000000-0000-0000-0000-0000000e1c05', 'Bed Person Five', 'Bed warranty terms', gen_random_uuid(), 'unsent', 'Terms, second.', 'plain', NULL),
  ('00000000-0000-0000-0000-0000000e1c06', 'Bed Person Six', 'Bed warranty terms', gen_random_uuid(), 'unsent', NULL, 'plain', '00000000-0000-0000-0000-0000000e1bd1');
SELECT ppk.same('a new copy names the new wording, spaces around its words aside', ppk.named('00000000-0000-0000-0000-0000000e1c02'), 'Terms, second.');
SELECT ppk.same('words that are no kept wording of the paper name none', ppk.named('00000000-0000-0000-0000-0000000e1c03'), '(none)');
SELECT ppk.same('the same words in another format name none', ppk.named('00000000-0000-0000-0000-0000000e1c04'), '(none)');
SELECT ppk.same('a copy of no library paper names none', ppk.named('00000000-0000-0000-0000-0000000e1c05'), '(none)');
SELECT ppk.same('a copy with no words names none', ppk.named('00000000-0000-0000-0000-0000000e1c06'), '(none)');
-- Blanks alone are no words: a copy of line breaks and tabs names none.
UPDATE public.person_contract_documents SET signing_body_html = E' \n\t\r\n' WHERE id = '00000000-0000-0000-0000-0000000e1c06';
SELECT ppk.same('a copy of line breaks and tabs alone names none', ppk.named('00000000-0000-0000-0000-0000000e1c06'), '(none)');

UPDATE public.person_contract_documents SET signing_body_html = 'Terms, first.' WHERE id = '00000000-0000-0000-0000-0000000e1c03';
SELECT ppk.same('words written back to a kept wording name it again', ppk.named('00000000-0000-0000-0000-0000000e1c03'), 'Terms, first.');
UPDATE public.person_contract_documents SET signing_body_html = 'Terms, changed again.' WHERE id = '00000000-0000-0000-0000-0000000e1c03';
SELECT ppk.same('... and words changed away from it name none', ppk.named('00000000-0000-0000-0000-0000000e1c03'), '(none)');
UPDATE public.person_contract_documents SET note = 'a write of another column' WHERE id = '00000000-0000-0000-0000-0000000e1c01';
SELECT ppk.same('a write of another column leaves the name as it was', ppk.named('00000000-0000-0000-0000-0000000e1c01'), 'Terms, first.');

-- Unassigning a packet clears the copy's paper and leaves its words: the wording it named stays named.
UPDATE public.person_contract_documents SET applied_contract_template_document_id = NULL WHERE id = '00000000-0000-0000-0000-0000000e1c01';
SELECT ppk.same('a copy that stops naming its paper keeps the wording it named', ppk.named('00000000-0000-0000-0000-0000000e1c01'), 'Terms, first.');
UPDATE public.person_contract_documents SET signing_body_html = 'Terms, typed over with no paper.' WHERE id = '00000000-0000-0000-0000-0000000e1c01';
SELECT ppk.same('... until its words are written with no paper to name', ppk.named('00000000-0000-0000-0000-0000000e1c01'), '(none)');
UPDATE public.person_contract_documents SET signing_body_html = 'Terms, first.', applied_contract_template_document_id = '00000000-0000-0000-0000-0000000e1bd1' WHERE id = '00000000-0000-0000-0000-0000000e1c01';
SELECT ppk.same('... and it names its wording again once it names its paper', ppk.named('00000000-0000-0000-0000-0000000e1c01'), 'Terms, first.');

SAVEPOINT mutant_b;
DROP TRIGGER person_paper_names_its_wording ON public.person_contract_documents;
INSERT INTO public.person_contract_documents (id, person_name, document_name, contract_lineage_id, status, signing_body_html, signing_body_format, applied_contract_template_document_id) VALUES
  ('00000000-0000-0000-0000-0000000e1c07', 'Bed Person Seven', 'Bed warranty terms', gen_random_uuid(), 'unsent', 'Terms, second.', 'plain', '00000000-0000-0000-0000-0000000e1bd1');
SELECT ppk.same('mutant: with the trigger gone a copy names nothing', ppk.named('00000000-0000-0000-0000-0000000e1c07'), '(none)');
ROLLBACK TO SAVEPOINT mutant_b;

-- ── C) The kept record ───────────────────────────────────────────────────────────────────────────────────────────
UPDATE public.person_contract_documents SET status = 'sent', sent_at = now(), signer_email = 'one@example.test' WHERE id = '00000000-0000-0000-0000-0000000e1c01';
UPDATE public.person_contract_documents SET status = 'signed', sent_at = now(), signed_at = now(), signer_email = 'two@example.test' WHERE id = '00000000-0000-0000-0000-0000000e1c02';

DELETE FROM public.person_contract_documents WHERE id = '00000000-0000-0000-0000-0000000e1c05';
SELECT ppk.same('an unsent copy that is deleted leaves no record', ppk.kept('00000000-0000-0000-0000-0000000e1c05'), '(none)');

DELETE FROM public.person_contract_documents WHERE id = '00000000-0000-0000-0000-0000000e1c01';
SELECT ppk.same('a sent copy that is deleted leaves its words, who it went to and the wording it named',
  ppk.kept('00000000-0000-0000-0000-0000000e1c01'), 'sent|Bed Person One|Bed warranty terms|one@example.test|Terms, first.|Terms, first.|true');

DELETE FROM public.person_contract_documents WHERE id = '00000000-0000-0000-0000-0000000e1c02';
SELECT ppk.same('a signed copy that is deleted leaves its record too',
  ppk.kept('00000000-0000-0000-0000-0000000e1c02'), E'signed|Bed Person Two|Bed warranty terms|two@example.test|  Terms, second.\n|Terms, second.|true');

-- A copy put back under its id and removed again: one record, of what it said last.
INSERT INTO public.person_contract_documents (id, person_name, document_name, contract_lineage_id, status, sent_at, signing_body_html, signing_body_format, applied_contract_template_document_id) VALUES
  ('00000000-0000-0000-0000-0000000e1c01', 'Bed Person One', 'Bed warranty terms', gen_random_uuid(), 'sent', now(), 'Terms, second.', 'plain', '00000000-0000-0000-0000-0000000e1bd1');
DELETE FROM public.person_contract_documents WHERE id = '00000000-0000-0000-0000-0000000e1c01';
SELECT ppk.same('a copy put back and removed again is written over',
  ppk.kept('00000000-0000-0000-0000-0000000e1c01'), 'sent|Bed Person One|Bed warranty terms|-|Terms, second.|Terms, second.|true');
SELECT ppk.same('... and never kept twice', (SELECT count(*)::text FROM public.person_contract_documents_removed), '2');

-- The library paper deleted: the kept records stay, and still say their words.
DELETE FROM public.contract_template_documents WHERE id = '00000000-0000-0000-0000-0000000e1bd1';
SELECT ppk.same('the kept records outlive the library paper', (SELECT count(*)::text FROM public.person_contract_documents_removed WHERE signing_body_html IS NOT NULL), '2');

SELECT ppk.same('the kept table has row security',
  (SELECT c.relrowsecurity::text FROM pg_class c WHERE c.oid = 'public.person_contract_documents_removed'::regclass), 'true');
SELECT ppk.same('its one permissive policy is a SELECT',
  (SELECT string_agg(p.polname::text || ':' || p.polcmd::text, ',' ORDER BY p.polname) FROM pg_policy p
     WHERE p.polrelid = 'public.person_contract_documents_removed'::regclass AND p.polpermissive),
  'person_contract_documents_removed_select_office:r');

SET LOCAL ROLE authenticated;
SELECT count(*) AS seen FROM public.person_contract_documents_removed \gset
RESET ROLE;
SELECT ppk.same('a signed-in session with no user reads none of it', :'seen', '0');

SAVEPOINT mutant_c;
DROP TRIGGER person_paper_kept_when_removed ON public.person_contract_documents;
INSERT INTO public.person_contract_documents (id, person_name, document_name, contract_lineage_id, status, sent_at, signing_body_html, signing_body_format) VALUES
  ('00000000-0000-0000-0000-0000000e1c08', 'Bed Person Eight', 'Bed warranty terms', gen_random_uuid(), 'sent', now(), 'Terms.', 'plain');
DELETE FROM public.person_contract_documents WHERE id = '00000000-0000-0000-0000-0000000e1c08';
SELECT ppk.same('mutant: with the delete trigger gone a sent copy''s delete keeps nothing', ppk.kept('00000000-0000-0000-0000-0000000e1c08'), '(none)');
ROLLBACK TO SAVEPOINT mutant_c;

DO $$ BEGIN RAISE NOTICE 'person_paper_kept PASSED'; END $$;
ROLLBACK;
