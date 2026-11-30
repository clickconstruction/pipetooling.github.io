SET lock_timeout = '3s';

-- The contract editor's keeping design, pieces B and C (the owner's "Yes, every pick" of 2026-11-29 and "Build all of
-- it" of 2026-11-30). Piece A, *_contract_library_every_wording_kept, made every save of a Contract library paper a
-- row of contract_text_versions. Two gaps were left:
--
--   B) A copy sent to a person holds its words (signing_body_html) and the paper it came from
--      (applied_contract_template_document_id), and nothing says WHICH wording of that paper it carries. A copy sent
--      before an edit and one sent after it read alike.
--   C) A paper that is taken back, or deleted on People → Contracts, is a deleted row. Its words, who it went to and
--      the day it went are gone, a signed one's too.
--
-- This migration:
--   1) person_contract_documents gains applied_text_version_id: the contract_text_versions row whose words the copy
--      carries, or null when its words are no kept wording of that paper (changed for this send, a form, a link alone).
--      A trigger sets it whenever the copy's words, their format or its paper are written, so every road that writes a
--      copy is covered and no client names it. A copy that stops naming its paper with its words untouched (a packet
--      unassigned) keeps the wording it named. Existing rows are NOT backfilled: an UPDATE of every paper would fire
--      the table's other triggers. A reader matches an older copy by its words.
--   2) person_contract_documents_removed: one row for a copy that was out (sent, signed or received) and is deleted,
--      written by a trigger on the delete, whatever road deleted it. It keeps the words, who it went to, the dates,
--      the wording it named and the pointers to its files. It does not keep a form's typed values, the signer's
--      address on the network, or the signing link. Read by a dev, the owner, an assistant and the controller, which
--      is narrower than the copies' own read; no client writes it.
--   3) The controller reads contract_text_versions: is_assistant() already covers the role, so no policy changes.
--
-- Additive: one nullable column, one index, two functions, two triggers, one table. Nothing reads these until the
-- client that follows.

-- ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
-- 1) The wording a copy names
-- ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.person_contract_documents
  ADD COLUMN IF NOT EXISTS applied_text_version_id uuid REFERENCES public.contract_text_versions(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.person_contract_documents.applied_text_version_id IS
  'The contract_text_versions row (source_kind contract_book) whose words this copy carries: the newest kept wording of applied_contract_template_document_id whose body and format equal signing_body_html and signing_body_format. Null when the copy''s words are no kept wording of that paper (changed for this send), when it has no words (a form, a link alone) or no library paper. Set by the trigger person_paper_names_its_wording on every write of those three columns; never by a client. A copy whose paper pointer is cleared with its words untouched (a packet unassigned) keeps the wording it named. Rows older than the column are null until their words are next written.';

CREATE INDEX IF NOT EXISTS person_contract_documents_applied_text_version_idx
  ON public.person_contract_documents (applied_text_version_id)
  WHERE applied_text_version_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.person_paper_names_its_wording()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- A copy that stops naming its paper with its words untouched keeps the wording it named: unassigning a packet
  -- clears applied_contract_template_document_id on the person's copies, and their words are what they were.
  IF TG_OP = 'UPDATE'
     AND NEW.applied_contract_template_document_id IS NULL
     AND OLD.applied_contract_template_document_id IS NOT NULL
     AND NEW.signing_body_html IS NOT DISTINCT FROM OLD.signing_body_html
     AND NEW.signing_body_format IS NOT DISTINCT FROM OLD.signing_body_format THEN
    NEW.applied_text_version_id := OLD.applied_text_version_id;
    RETURN NEW;
  END IF;
  NEW.applied_text_version_id := NULL;
  -- Words are compared with the blanks around them taken off, line breaks and tabs among them: btrim alone takes
  -- spaces only, and a paper's words often end on a line break.
  IF NEW.applied_contract_template_document_id IS NOT NULL AND btrim(COALESCE(NEW.signing_body_html, ''), E' \t\n\r') <> '' THEN
    SELECT v.id INTO NEW.applied_text_version_id
    FROM public.contract_text_versions v
    WHERE v.source_kind = 'contract_book'
      AND v.source_key = NEW.applied_contract_template_document_id::text
      AND v.change_kind <> 'removed'
      AND v.body_format = NEW.signing_body_format
      AND btrim(v.body, E' \t\n\r') = btrim(NEW.signing_body_html, E' \t\n\r')
    ORDER BY v.changed_at DESC, v.id DESC
    LIMIT 1;
  END IF;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.person_paper_names_its_wording() IS
  'Trigger function: sets person_contract_documents.applied_text_version_id to the newest kept wording of the copy''s library paper that its words equal (trimmed, same format), or null. SECURITY DEFINER because the writer of a copy need not read contract_text_versions.';

REVOKE ALL ON FUNCTION public.person_paper_names_its_wording() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE TRIGGER person_paper_names_its_wording
  BEFORE INSERT OR UPDATE OF signing_body_html, signing_body_format, applied_contract_template_document_id
  ON public.person_contract_documents
  FOR EACH ROW
  EXECUTE FUNCTION public.person_paper_names_its_wording();

-- ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
-- 2) The kept record of a copy that was out and is removed
-- ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

-- Made from the copies' own table with no rows, so each kept column has the type it has there. The pointers (person,
-- company, party, job, library paper, the copy it replaced) are plain ids on purpose: the thing they name may be
-- deleted in the same statement that deletes the copy, and a kept record must outlive it.
CREATE TABLE IF NOT EXISTS public.person_contract_documents_removed AS
  SELECT
    d.id,
    d.person_name, d.person_id, d.company_id, d.partnership_id, d.party_contact_id, d.party_name, d.job_id,
    d.document_name, d.doc_type, d.status,
    d.created_at, d.sent_at, d.signed_at,
    d.signer_name, d.signer_printed_name, d.signer_title, d.signer_email, d.signing_for, d.signer_consented_at,
    d.signing_body_html, d.signing_body_format, d.canonical_document_url, d.clause_versions,
    d.applied_contract_template_document_id, d.applied_text_version_id, d.applied_version_date,
    d.contract_lineage_id, d.lineage_version, d.supersedes_person_contract_document_id,
    d.form_template_id, d.form_pdf_storage_path, d.signed_pdf_storage_path, d.signer_signature_storage_path,
    d.site_development_id, d.site_address
  FROM public.person_contract_documents d
  WITH NO DATA;

ALTER TABLE public.person_contract_documents_removed
  ADD COLUMN IF NOT EXISTS removed_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS removed_by uuid REFERENCES public.users(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'person_contract_documents_removed_pkey') THEN
    ALTER TABLE public.person_contract_documents_removed ADD CONSTRAINT person_contract_documents_removed_pkey PRIMARY KEY (id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'person_contract_documents_removed_text_version_fkey') THEN
    ALTER TABLE public.person_contract_documents_removed
      ADD CONSTRAINT person_contract_documents_removed_text_version_fkey
      FOREIGN KEY (applied_text_version_id) REFERENCES public.contract_text_versions(id) ON DELETE SET NULL;
  END IF;
END $$;

COMMENT ON TABLE public.person_contract_documents_removed IS
  'A copy of a paper that was out (status sent, signed or received, or with a sent or signed day) and was then deleted: taken back, deleted on People → Contracts, or gone with what it hung on. One row per copy, under the copy''s own id, written by the trigger person_paper_kept_when_removed. Keeps the words, who it went to, the days, the wording it named and the pointers to its files; not a form''s typed values, the signer''s network address or the signing link. A copy put back under its id and removed again is written over. No client writes it.';
COMMENT ON COLUMN public.person_contract_documents_removed.removed_by IS
  'The signed-in user whose delete removed the copy; null for a delete with no user (a sweep, a cascade from a job run by the system).';

CREATE INDEX IF NOT EXISTS person_contract_documents_removed_paper_idx
  ON public.person_contract_documents_removed (applied_contract_template_document_id, removed_at DESC);
CREATE INDEX IF NOT EXISTS person_contract_documents_removed_name_idx
  ON public.person_contract_documents_removed (document_name);

ALTER TABLE public.person_contract_documents_removed ENABLE ROW LEVEL SECURITY;

-- A dev, the owner, an assistant and the controller (is_assistant() is assistant-like and covers the controller): the
-- owner's pick 7. Narrower than the copies' own read on purpose: person_contract_documents is also read through
-- has_payroll_access() and, for an outside company's paper, by an estimator, and neither reads a removed copy here.
DROP POLICY IF EXISTS person_contract_documents_removed_select_office ON public.person_contract_documents_removed;
CREATE POLICY person_contract_documents_removed_select_office
  ON public.person_contract_documents_removed FOR SELECT TO authenticated
  USING ((SELECT public.is_dev()) OR (SELECT public.is_master_or_dev()) OR (SELECT public.is_assistant()));
-- No INSERT / UPDATE / DELETE policy on purpose: the trigger below writes it.

REVOKE ALL ON public.person_contract_documents_removed FROM anon;
GRANT SELECT ON public.person_contract_documents_removed TO authenticated;
GRANT ALL ON public.person_contract_documents_removed TO service_role;

CREATE OR REPLACE FUNCTION public.person_paper_kept_when_removed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid;
BEGIN
  SELECT u.id INTO v_actor FROM public.users u WHERE u.id = auth.uid();
  INSERT INTO public.person_contract_documents_removed (
    id,
    person_name, person_id, company_id, partnership_id, party_contact_id, party_name, job_id,
    document_name, doc_type, status,
    created_at, sent_at, signed_at,
    signer_name, signer_printed_name, signer_title, signer_email, signing_for, signer_consented_at,
    signing_body_html, signing_body_format, canonical_document_url, clause_versions,
    applied_contract_template_document_id, applied_text_version_id, applied_version_date,
    contract_lineage_id, lineage_version, supersedes_person_contract_document_id,
    form_template_id, form_pdf_storage_path, signed_pdf_storage_path, signer_signature_storage_path,
    site_development_id, site_address,
    removed_at, removed_by
  ) VALUES (
    OLD.id,
    OLD.person_name, OLD.person_id, OLD.company_id, OLD.partnership_id, OLD.party_contact_id, OLD.party_name, OLD.job_id,
    OLD.document_name, OLD.doc_type, OLD.status,
    OLD.created_at, OLD.sent_at, OLD.signed_at,
    OLD.signer_name, OLD.signer_printed_name, OLD.signer_title, OLD.signer_email, OLD.signing_for, OLD.signer_consented_at,
    OLD.signing_body_html, OLD.signing_body_format, OLD.canonical_document_url, OLD.clause_versions,
    OLD.applied_contract_template_document_id, OLD.applied_text_version_id, OLD.applied_version_date,
    OLD.contract_lineage_id, OLD.lineage_version, OLD.supersedes_person_contract_document_id,
    OLD.form_template_id, OLD.form_pdf_storage_path, OLD.signed_pdf_storage_path, OLD.signer_signature_storage_path,
    OLD.site_development_id, OLD.site_address,
    now(), v_actor
  )
  ON CONFLICT (id) DO UPDATE SET
    person_name = EXCLUDED.person_name, person_id = EXCLUDED.person_id, company_id = EXCLUDED.company_id,
    partnership_id = EXCLUDED.partnership_id, party_contact_id = EXCLUDED.party_contact_id, party_name = EXCLUDED.party_name,
    job_id = EXCLUDED.job_id, document_name = EXCLUDED.document_name, doc_type = EXCLUDED.doc_type, status = EXCLUDED.status,
    created_at = EXCLUDED.created_at, sent_at = EXCLUDED.sent_at, signed_at = EXCLUDED.signed_at,
    signer_name = EXCLUDED.signer_name, signer_printed_name = EXCLUDED.signer_printed_name, signer_title = EXCLUDED.signer_title,
    signer_email = EXCLUDED.signer_email, signing_for = EXCLUDED.signing_for, signer_consented_at = EXCLUDED.signer_consented_at,
    signing_body_html = EXCLUDED.signing_body_html, signing_body_format = EXCLUDED.signing_body_format,
    canonical_document_url = EXCLUDED.canonical_document_url, clause_versions = EXCLUDED.clause_versions,
    applied_contract_template_document_id = EXCLUDED.applied_contract_template_document_id,
    applied_text_version_id = EXCLUDED.applied_text_version_id, applied_version_date = EXCLUDED.applied_version_date,
    contract_lineage_id = EXCLUDED.contract_lineage_id, lineage_version = EXCLUDED.lineage_version,
    supersedes_person_contract_document_id = EXCLUDED.supersedes_person_contract_document_id,
    form_template_id = EXCLUDED.form_template_id, form_pdf_storage_path = EXCLUDED.form_pdf_storage_path,
    signed_pdf_storage_path = EXCLUDED.signed_pdf_storage_path, signer_signature_storage_path = EXCLUDED.signer_signature_storage_path,
    site_development_id = EXCLUDED.site_development_id, site_address = EXCLUDED.site_address,
    removed_at = EXCLUDED.removed_at, removed_by = EXCLUDED.removed_by;
  RETURN NULL;
END;
$$;

COMMENT ON FUNCTION public.person_paper_kept_when_removed() IS
  'Trigger function: when a copy that was out is deleted from person_contract_documents, keeps its words, who it went to, its days and its pointers in person_contract_documents_removed. SECURITY DEFINER: the table has no write policy.';

REVOKE ALL ON FUNCTION public.person_paper_kept_when_removed() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE TRIGGER person_paper_kept_when_removed
  AFTER DELETE ON public.person_contract_documents
  FOR EACH ROW
  WHEN (OLD.status IN ('sent', 'signed', 'received') OR OLD.sent_at IS NOT NULL OR OLD.signed_at IS NOT NULL)
  EXECUTE FUNCTION public.person_paper_kept_when_removed();

-- ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
-- 3) Training mode, digital twins and the archived seal: the new table gets its blocks. All four create only what is
-- missing.
-- ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
