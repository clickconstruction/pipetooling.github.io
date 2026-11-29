SET lock_timeout = '3s';

-- Punch list #453, PR 4 (v2.8930): the office is let into the forms it marks.
--
-- Documents → Agreements' Upload a document keeps a file of the office's own as a form (contract_form_templates,
-- doc_type 'agreement') with its PDF in the private bucket contract-form-templates. Until now a form could be
-- written by a dev and the controller (20260904220000, 20261109005000), and the bucket's one policy, made
-- out-of-band on 2026-09-04, stored a file for a dev alone. So the controller saw the Forms tab and was refused the
-- upload and the open, and the owner and an assistant could do neither.
--
-- The person's pick of 2026-11-29: the office's four roles upload and mark. This lets the owner and an assistant
-- in, beside the controller and a dev, for agreement forms and no other. A W-9, an I-9, a workers' comp form, a lien
-- waiver and a signed hours statement keep their paperwork type, so they stay a dev's and the controller's as they
-- were. is_assistant() answers for an assistant and the controller both.
--
-- Additive and idempotent. No table is created, so no fence call is owed. The older policies stand beside these.

-- 1) The table: insert, update and delete of an agreement form.
DROP POLICY IF EXISTS "Office inserts agreement form templates" ON public.contract_form_templates;
CREATE POLICY "Office inserts agreement form templates" ON public.contract_form_templates
  FOR INSERT TO authenticated
  WITH CHECK (doc_type = 'agreement' AND ((SELECT public.is_master_or_dev()) OR (SELECT public.is_assistant())));

DROP POLICY IF EXISTS "Office updates agreement form templates" ON public.contract_form_templates;
CREATE POLICY "Office updates agreement form templates" ON public.contract_form_templates
  FOR UPDATE TO authenticated
  USING (doc_type = 'agreement' AND ((SELECT public.is_master_or_dev()) OR (SELECT public.is_assistant())))
  WITH CHECK (doc_type = 'agreement' AND ((SELECT public.is_master_or_dev()) OR (SELECT public.is_assistant())));

-- A draft was never published, so no paper in the Contract Book stands on it. A published form's delete stays a
-- dev's and the controller's.
DROP POLICY IF EXISTS "Office deletes draft agreement form templates" ON public.contract_form_templates;
CREATE POLICY "Office deletes draft agreement form templates" ON public.contract_form_templates
  FOR DELETE TO authenticated
  USING (doc_type = 'agreement' AND status = 'draft' AND ((SELECT public.is_master_or_dev()) OR (SELECT public.is_assistant())));

-- 2) The bucket. A file is stored before its row is written, and a deleted draft's row goes before its file, so a
--    file's policy cannot ask for its row. It asks the other way round: the office reads every template and stores a
--    new one, and replaces or removes a file unless a form of another paperwork type stands on it.
--
--    Training mode. The read-only sweep covers the public schema and not storage.objects (20260713090000), whose
--    one restrictive fence is the archived caller's. So each policy here that writes a file says so itself, as the
--    person-photos bucket's do (20261111200000): an office account flagged users.read_only reads the templates and
--    stores, replaces and removes none. The table's own fences already refuse such an account's row.
DROP POLICY IF EXISTS "Office reads contract form templates" ON storage.objects;
CREATE POLICY "Office reads contract form templates" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'contract-form-templates' AND ((SELECT public.is_master_or_dev()) OR (SELECT public.is_assistant())));

DROP POLICY IF EXISTS "Office stores contract form templates" ON storage.objects;
CREATE POLICY "Office stores contract form templates" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'contract-form-templates' AND ((SELECT public.is_master_or_dev()) OR (SELECT public.is_assistant())) AND NOT (SELECT public.is_read_only()));

DROP POLICY IF EXISTS "Office replaces agreement form template files" ON storage.objects;
CREATE POLICY "Office replaces agreement form template files" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'contract-form-templates'
    AND ((SELECT public.is_master_or_dev()) OR (SELECT public.is_assistant()))
    AND NOT (SELECT public.is_read_only())
    AND ((SELECT public.is_dev()) OR (SELECT public.is_controller()) OR NOT EXISTS (
      SELECT 1 FROM public.contract_form_templates t WHERE t.pdf_storage_path = storage.objects.name AND t.doc_type <> 'agreement'
    ))
  )
  WITH CHECK (bucket_id = 'contract-form-templates' AND ((SELECT public.is_master_or_dev()) OR (SELECT public.is_assistant())) AND NOT (SELECT public.is_read_only()));

DROP POLICY IF EXISTS "Office removes agreement form template files" ON storage.objects;
CREATE POLICY "Office removes agreement form template files" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'contract-form-templates'
    AND ((SELECT public.is_master_or_dev()) OR (SELECT public.is_assistant()))
    AND NOT (SELECT public.is_read_only())
    AND ((SELECT public.is_dev()) OR (SELECT public.is_controller()) OR NOT EXISTS (
      SELECT 1 FROM public.contract_form_templates t WHERE t.pdf_storage_path = storage.objects.name AND t.doc_type <> 'agreement'
    ))
  );
