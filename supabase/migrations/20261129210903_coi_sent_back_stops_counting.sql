SET lock_timeout = '3s';

-- Punch list #416, the Document builder, a fault of walk 1j (2026-11-24): a certificate marked good and then sent back
-- kept status 'signed'. A company's own insurance is its newest signed certificate, and GC mode's start gate reads
-- it, so a certificate the office had just sent back still counted, and the trade's page read it as good.
--
-- The rule, answered 2026-11-29: it stops counting, and the one before it counts again.
--
--   * document_builder_coi_send_back now puts the paper back to 'received', the state a certificate has before the
--     office has marked it good, and clears the day it was filed. Every reader that counts a company's insurance
--     counts signed certificates alone, so this one stops counting and the company's newest signed certificate before
--     it counts again. Nothing else of the function changes: the same door, the same checks, the same refusals.
--   * A certificate sent back at its first look was already 'received', so both roads now end in one state: received,
--     with the day it was sent back and the lines it did not show.
--   * A newer upload still lands on that row (gc_trade_coi keeps one waiting certificate a company), with a sent_at
--     later than sheet_sent_back_at, which is how the builder reads a new certificate waiting for a look.
--   * The rows already in the old state take the rule too: a signed certificate with a send-back standing on it.
--     Marking one good clears sheet_sent_back_at, so that pair means marked good, then sent back, and nothing else.
--     The notice says how many rows it moved.
--
-- What it leaves: the insurance promise a signed certificate kept stays kept (gc_trade_promises), and
-- gc_mark_company_coi_good still takes a received certificate that was sent back. No table is made, so no fence call
-- closes the file. CREATE OR REPLACE, and an UPDATE that finds nothing on a second run.
-- Doc: docs/migrations/20261129210903_coi_sent_back_stops_counting.md.

CREATE OR REPLACE FUNCTION public.document_builder_coi_send_back(p_paper_id uuid, p_sheet_id uuid, p_missing text[])
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_sheet record;
  v_doc record;
BEGIN
  IF NOT public.is_dev() THEN
    RAISE EXCEPTION 'Only a dev checks a certificate while the Document builder is built.' USING ERRCODE = 'P0001';
  END IF;
  SELECT s.id, s.project_id, s.revision INTO v_sheet FROM public.document_builder_sheets s WHERE s.id = p_sheet_id;
  IF NOT FOUND OR v_sheet.revision < 1 THEN
    RAISE EXCEPTION 'Publish this job''s sheet first.' USING ERRCODE = 'P0001';
  END IF;
  SELECT d.id, d.status, d.doc_type, d.company_id, d.sheet_project_id INTO v_doc
  FROM public.person_contract_documents d WHERE d.id = p_paper_id FOR UPDATE;
  IF NOT FOUND OR v_doc.company_id IS NULL OR v_doc.doc_type <> 'coi' OR v_doc.status NOT IN ('received', 'signed') THEN
    RAISE EXCEPTION 'That is not a certificate a company sent.' USING ERRCODE = 'P0001';
  END IF;
  IF v_doc.sheet_project_id IS NOT NULL AND v_doc.sheet_project_id <> v_sheet.project_id THEN
    RAISE EXCEPTION 'That certificate was checked for another job.' USING ERRCODE = 'P0001';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.gc_invites i JOIN public.gc_trade_packages k ON k.id = i.package_id
    WHERE k.project_id = v_sheet.project_id AND i.company_id = v_doc.company_id
  ) THEN
    RAISE EXCEPTION 'That company is not on a trade of this job.' USING ERRCODE = 'P0001';
  END IF;
  IF p_missing IS NULL OR cardinality(p_missing) = 0 THEN
    RAISE EXCEPTION 'Say what the certificate is missing before sending it back.' USING ERRCODE = 'P0001';
  END IF;
  -- Sent back, it stops counting: received is the state that counts for nothing until the office marks it good.
  UPDATE public.person_contract_documents
  SET status = 'received',
      signed_at = NULL,
      sheet_project_id = v_sheet.project_id,
      sheet_revision = v_sheet.revision,
      sheet_sent_back_at = now(),
      sheet_missing = p_missing,
      sheet_checked_by = auth.uid()
  WHERE id = p_paper_id;
END;
$$;

COMMENT ON FUNCTION public.document_builder_coi_send_back(uuid, uuid, text[]) IS
  'Document builder, step 6: a dev sends a company''s certificate back for one job, keeping the sheet''s lines it did not show. Since punch list #416 a certificate sent back is received again, so it stops counting as the company''s insurance and the newest signed one before it counts.';

REVOKE ALL ON FUNCTION public.document_builder_coi_send_back(uuid, uuid, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.document_builder_coi_send_back(uuid, uuid, text[]) TO authenticated;

-- The rows already marked good and then sent back take the same rule. A second run finds none.
DO $$
DECLARE
  v_moved integer;
BEGIN
  UPDATE public.person_contract_documents
  SET status = 'received', signed_at = NULL
  WHERE company_id IS NOT NULL
    AND doc_type = 'coi'
    AND status = 'signed'
    AND sheet_sent_back_at IS NOT NULL;
  GET DIAGNOSTICS v_moved = ROW_COUNT;
  RAISE NOTICE 'coi_sent_back_stops_counting: % certificate(s) marked good and then sent back are received again.', v_moved;
END $$;
