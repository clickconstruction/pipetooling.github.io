-- A copy older than the pointer takes the wording it carries (the contract editor's keeping design, piece B's
-- backfill, migration *_person_paper_wording_backfill). What the migration made of 10_fixtures.sql's nine copies,
-- after it was applied over them twice:
--   a copy takes the wording that stood when it went; the oldest when it is older than every one that reads like it;
--   the only one when one reads like it; a line break at the end of its words aside;
--   a copy of no wording, one that names no paper, one with no words and one of another format name none;
--   a copy that already held a pointer keeps it.
-- Then, inside one transaction that rolls back, the mutant: a fill that takes the newest wording that reads alike,
-- where the old copy names the wrong one.
-- Run as postgres. Raises on the first failed assertion; ends with "person_paper_wording_backfill PASSED". See
-- scripts/pgtest-person-paper-wording-backfill.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA pwb;
CREATE FUNCTION pwb.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
-- The wording a copy names, as the day it was kept and its words, or '(none)'.
CREATE FUNCTION pwb.named(copy uuid) RETURNS text LANGUAGE sql AS $$
  SELECT COALESCE((SELECT to_char(v.changed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') || ':' || v.body
                     FROM public.person_contract_documents d JOIN public.contract_text_versions v ON v.id = d.applied_text_version_id
                    WHERE d.id = copy), '(none)')
$$;

SELECT pwb.same('the paper holds three wordings, two that read alike',
  (SELECT string_agg(to_char(v.changed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') || ':' || v.body, ' | ' ORDER BY v.changed_at)
     FROM public.contract_text_versions v WHERE v.source_key = '00000000-0000-0000-0000-0000000f1bd1'),
  '2026-09-01:Words A. | 2026-10-01:Words B. | 2026-11-03:Words A.');

SELECT pwb.same('a copy takes the wording that stood when it went', pwb.named('00000000-0000-0000-0000-0000000f1c01'), '2026-09-01:Words A.');
SELECT pwb.same('a later copy of the same words takes the later wording, a line break at its end aside', pwb.named('00000000-0000-0000-0000-0000000f1c02'), '2026-11-03:Words A.');
SELECT pwb.same('a copy older than every wording that reads like it takes the oldest', pwb.named('00000000-0000-0000-0000-0000000f1c03'), '2026-09-01:Words A.');
SELECT pwb.same('a copy never sent takes the one wording that reads like it', pwb.named('00000000-0000-0000-0000-0000000f1c04'), '2026-10-01:Words B.');
SELECT pwb.same('a copy whose words are no wording of its paper names none', pwb.named('00000000-0000-0000-0000-0000000f1c05'), '(none)');
SELECT pwb.same('a copy that names no paper names none', pwb.named('00000000-0000-0000-0000-0000000f1c06'), '(none)');
SELECT pwb.same('a copy with no words names none', pwb.named('00000000-0000-0000-0000-0000000f1c07'), '(none)');
SELECT pwb.same('a copy of another format names none', pwb.named('00000000-0000-0000-0000-0000000f1c08'), '(none)');
SELECT pwb.same('a copy that already named a wording keeps it', pwb.named('00000000-0000-0000-0000-0000000f1c09'), '2026-10-01:Words B.');
SELECT pwb.same('five copies name a wording: the four that were filled and the one that already did',
  (SELECT count(*)::text FROM public.person_contract_documents d WHERE d.id::text LIKE '00000000-0000-0000-0000-0000000f1c0%' AND d.applied_text_version_id IS NOT NULL), '5');

-- ── The mutant: the newest wording that reads alike ──────────────────────────────────────────────────────────────
SAVEPOINT mutant;
UPDATE public.person_contract_documents SET applied_text_version_id = NULL WHERE id = '00000000-0000-0000-0000-0000000f1c01';
UPDATE public.person_contract_documents d
   SET applied_text_version_id = (SELECT v.id FROM public.contract_text_versions v
                                   WHERE v.source_key = d.applied_contract_template_document_id::text AND v.change_kind <> 'removed'
                                     AND v.body_format = d.signing_body_format AND btrim(v.body, E' \t\n\r') = btrim(d.signing_body_html, E' \t\n\r')
                                   ORDER BY v.changed_at DESC LIMIT 1)
 WHERE d.id = '00000000-0000-0000-0000-0000000f1c01';
SELECT pwb.same('mutant: a fill that takes the newest wording names the wrong one for an old copy', pwb.named('00000000-0000-0000-0000-0000000f1c01'), '2026-11-03:Words A.');
ROLLBACK TO SAVEPOINT mutant;
SELECT pwb.same('... and the migration''s answer stands again', pwb.named('00000000-0000-0000-0000-0000000f1c01'), '2026-09-01:Words A.');

DO $$ BEGIN RAISE NOTICE 'person_paper_wording_backfill PASSED'; END $$;
ROLLBACK;
