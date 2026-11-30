SET lock_timeout = '3s';

-- The contract editor's keeping design, piece B's backfill. Migration 20261130003628 gave each copy of a library paper
-- a pointer to the wording it carries (person_contract_documents.applied_text_version_id), set by a trigger whenever a
-- copy's words, their format or its paper are written. Copies older than that push hold no pointer, so the paper's own
-- page matches them to a version by their words each time it is opened.
--
-- This fills the pointer for those copies, once: a copy that names its library paper, has words of its own and holds
-- no pointer takes the wording of that paper whose words and format equal its own. A paper's words can come back to
-- an earlier wording, so two of its wordings may read alike: the copy takes the one that stood when it went, the
-- newest of them saved on or before the day it was sent (the day it was made, for one never sent), and the oldest of
-- them when the copy is older than all. That is the page's own rule (versionOfWords in src/lib/contracts/
-- paperHistory.ts).
--
-- What it leaves alone: a copy that names no library paper (unassigning a packet clears that, and most older copies
-- name none), a copy with no words (a form, a link alone), a copy whose words are no kept wording of its paper, and
-- every copy that already holds a pointer. It writes one column and no other.
--
-- It fires no row trigger. Every row trigger on person_contract_documents is UPDATE OF named columns, none of them
-- this one, and the table has no updated_at trigger: an update of applied_text_version_id alone runs only the
-- statement-level training block, which lets a migration through. (20261130003628's own page said a backfill would
-- fire the table's other write triggers. That was wrong, and its page is corrected with this one.)
--
-- Idempotent: a second run finds no copy without a pointer that has a wording to take.

UPDATE public.person_contract_documents d
   SET applied_text_version_id = (
         SELECT v.id
           FROM public.contract_text_versions v
          WHERE v.source_kind = 'contract_book'
            AND v.source_key = d.applied_contract_template_document_id::text
            AND v.change_kind <> 'removed'
            AND v.body_format = d.signing_body_format
            AND btrim(v.body, E' \t\n\r') = btrim(d.signing_body_html, E' \t\n\r')
          ORDER BY (v.changed_at <= COALESCE(d.sent_at, d.created_at, now())) DESC,
                   CASE WHEN v.changed_at <= COALESCE(d.sent_at, d.created_at, now()) THEN v.changed_at END DESC,
                   v.changed_at ASC,
                   v.id ASC
          LIMIT 1
       )
 WHERE d.applied_text_version_id IS NULL
   AND d.applied_contract_template_document_id IS NOT NULL
   AND btrim(COALESCE(d.signing_body_html, ''), E' \t\n\r') <> ''
   AND EXISTS (
         SELECT 1
           FROM public.contract_text_versions v
          WHERE v.source_kind = 'contract_book'
            AND v.source_key = d.applied_contract_template_document_id::text
            AND v.change_kind <> 'removed'
            AND v.body_format = d.signing_body_format
            AND btrim(v.body, E' \t\n\r') = btrim(d.signing_body_html, E' \t\n\r')
       );
