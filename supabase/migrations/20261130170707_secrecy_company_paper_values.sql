SET lock_timeout = '3s';

-- Punch list #457, step 2: the company's own two values a secrecy paper prints.
--
-- The base agreement and a vendor's paper print the company's legal name, and the base names who a secrecy paper from
-- outside the company goes to first (the owner's settled call 15). Each is one row of app_settings, plain words in
-- value_text:
--
--   secrecy_company_legal_name_v1      the name the company signs under
--   secrecy_outside_paper_goes_to_v1   a name or a title
--
-- The owner and a dev set them on Settings, Company (the owner's answer to that card's calls C and D, 2026-11-30).
-- Until now only the devs' blanket policy could write a new key, so the owner's save would be refused. An insert
-- policy and an update policy on those two keys, for the owner and a dev, as the other owner-set keys have. A value
-- is cleared by saving it empty, so no delete policy is added. Everyone signed in already reads app_settings, and a
-- function that fills a paper's blanks reads the two rows with the service role.
--
-- No table is created, so there are no fence calls: the read-only, twin and archived fences on app_settings stand.

DROP POLICY IF EXISTS master_or_dev_insert_secrecy_company_values ON public.app_settings;
CREATE POLICY master_or_dev_insert_secrecy_company_values
  ON public.app_settings FOR INSERT TO authenticated
  WITH CHECK (key IN ('secrecy_company_legal_name_v1', 'secrecy_outside_paper_goes_to_v1') AND public.is_master_or_dev());

DROP POLICY IF EXISTS master_or_dev_update_secrecy_company_values ON public.app_settings;
CREATE POLICY master_or_dev_update_secrecy_company_values
  ON public.app_settings FOR UPDATE TO authenticated
  USING (key IN ('secrecy_company_legal_name_v1', 'secrecy_outside_paper_goes_to_v1') AND public.is_master_or_dev())
  WITH CHECK (key IN ('secrecy_company_legal_name_v1', 'secrecy_outside_paper_goes_to_v1') AND public.is_master_or_dev());
