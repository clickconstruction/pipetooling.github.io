SET lock_timeout = '3s';

-- Punch list #499, PR 2b (pick 499-M): Your application on the trade partner's portal. The portal's own form for a
-- company new to us is drawn as three lines (License, Insurance certificate, Two references), and the company adds
-- one at a time. So the form's verb, gc_trade_vetting_form, takes a piece at a time:
--   - A piece that is sent is kept. A piece that is not sent leaves what is there. A send of nothing is refused.
--   - The two references are two rows of a name and a phone, kept in the new column reference_rows. The same two are
--     written to reference_list in words, so every reader of the words still reads them.
--   - Years in business, past jobs and insurance in words stay, none of them required.
-- The verb gains a seventh value with a default, so the six values the page before sends still land: the old verb is
-- dropped and the new one made in this file. A certificate still goes by gc_trade_coi.
-- Doc: docs/migrations/20261213023149_gc_trade_application_pieces.md.

-- 1) The two references, as rows. Null: none yet, or references in words alone (a form sent before this).
ALTER TABLE public.gc_company_vetting_forms
  ADD COLUMN IF NOT EXISTS reference_rows jsonb
    CONSTRAINT gc_company_vetting_forms_reference_rows CHECK (reference_rows IS NULL OR jsonb_typeof(reference_rows) = 'array');

COMMENT ON COLUMN public.gc_company_vetting_forms.reference_rows IS
  'Punch list #499 (PR 2b): the two references of Your application, an array of two objects with a name and a phone, written by gc_trade_vetting_form beside the same two in words (reference_list). Null: none yet, or a form whose references came in words alone.';

-- 2) The form's verb, a piece at a time.
DROP FUNCTION IF EXISTS public.gc_trade_vetting_form(uuid, text, text, integer, text, text);

CREATE OR REPLACE FUNCTION public.gc_trade_vetting_form(
  p_company_id uuid,
  p_license text,
  p_insurance text,
  p_years integer,
  p_references text,
  p_past_jobs text,
  p_reference_rows jsonb DEFAULT NULL
)
RETURNS date
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_status text;
  v_license text := btrim(coalesce(p_license, ''));
  v_insurance text := btrim(coalesce(p_insurance, ''));
  v_references text := btrim(coalesce(p_references, ''));
  v_past_jobs text := btrim(coalesce(p_past_jobs, ''));
  v_rows jsonb := NULL;
  v_row jsonb;
  v_name text;
  v_phone text;
BEGIN
  SELECT c.vetting_status INTO v_status FROM public.gc_companies c WHERE c.id = p_company_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'notFound' USING ERRCODE = 'P0001', DETAIL = 'No company with that id.';
  END IF;
  -- Null is a company we know (approved); only a company still new sends the form.
  IF v_status IS DISTINCT FROM 'new' THEN
    RAISE EXCEPTION 'vetDecided' USING ERRCODE = 'P0001', DETAIL = 'The office has decided on this company.';
  END IF;
  IF p_years IS NOT NULL AND p_years < 0 THEN
    RAISE EXCEPTION 'badRequest' USING ERRCODE = 'P0001', DETAIL = 'Years in business is a number from 0 to 200.';
  END IF;
  -- The two references: exactly two rows, each a name and a phone with a number in it.
  IF p_reference_rows IS NOT NULL AND jsonb_typeof(p_reference_rows) <> 'null' THEN
    IF jsonb_typeof(p_reference_rows) <> 'array' OR jsonb_array_length(p_reference_rows) <> 2 THEN
      RAISE EXCEPTION 'refsNeeded' USING ERRCODE = 'P0001', DETAIL = 'Two references are needed, each a name and a phone.';
    END IF;
    v_rows := '[]'::jsonb;
    FOR v_row IN SELECT e.value FROM jsonb_array_elements(p_reference_rows) WITH ORDINALITY AS e(value, ord) ORDER BY e.ord LOOP
      IF jsonb_typeof(v_row) <> 'object' THEN
        RAISE EXCEPTION 'refsNeeded' USING ERRCODE = 'P0001', DETAIL = 'Two references are needed, each a name and a phone.';
      END IF;
      v_name := btrim(coalesce(v_row ->> 'name', ''));
      v_phone := btrim(coalesce(v_row ->> 'phone', ''));
      IF v_name = '' OR char_length(regexp_replace(v_phone, '\D', '', 'g')) < 7 THEN
        RAISE EXCEPTION 'refsNeeded' USING ERRCODE = 'P0001', DETAIL = 'Two references are needed, each a name and a phone.';
      END IF;
      IF char_length(v_name) > 200 OR char_length(v_phone) > 200 THEN
        RAISE EXCEPTION 'tooLong' USING ERRCODE = 'P0001', DETAIL = 'A line is over 2,000 characters, a reference over 200, or the years over 200.';
      END IF;
      v_rows := v_rows || jsonb_build_array(jsonb_build_object('name', v_name, 'phone', v_phone));
      v_references := CASE WHEN jsonb_array_length(v_rows) = 1 THEN '' ELSE v_references || E'\n' END || v_name || ', ' || v_phone;
    END LOOP;
  END IF;
  IF v_license = '' AND v_insurance = '' AND v_references = '' AND v_past_jobs = '' AND p_years IS NULL THEN
    RAISE EXCEPTION 'formIncomplete' USING ERRCODE = 'P0001', DETAIL = 'Nothing was sent to add.';
  END IF;
  IF greatest(char_length(v_license), char_length(v_insurance), char_length(v_references), char_length(v_past_jobs)) > 2000 OR p_years > 200 THEN
    RAISE EXCEPTION 'tooLong' USING ERRCODE = 'P0001', DETAIL = 'A line is over 2,000 characters, a reference over 200, or the years over 200.';
  END IF;
  -- A piece sent replaces that piece; a piece not sent leaves what is there. References in words take the rows away,
  -- so the two never disagree.
  INSERT INTO public.gc_company_vetting_forms AS f (company_id, license, insurance, years_in_business, reference_list, reference_rows, past_jobs, sent_on)
  VALUES (p_company_id, v_license, v_insurance, p_years, v_references, v_rows, v_past_jobs, public.app_today())
  ON CONFLICT (company_id) DO UPDATE SET
    license = CASE WHEN EXCLUDED.license <> '' THEN EXCLUDED.license ELSE f.license END,
    insurance = CASE WHEN EXCLUDED.insurance <> '' THEN EXCLUDED.insurance ELSE f.insurance END,
    years_in_business = coalesce(EXCLUDED.years_in_business, f.years_in_business),
    reference_list = CASE WHEN EXCLUDED.reference_list <> '' THEN EXCLUDED.reference_list ELSE f.reference_list END,
    reference_rows = CASE WHEN EXCLUDED.reference_list <> '' THEN EXCLUDED.reference_rows ELSE f.reference_rows END,
    past_jobs = CASE WHEN EXCLUDED.past_jobs <> '' THEN EXCLUDED.past_jobs ELSE f.past_jobs END,
    sent_on = EXCLUDED.sent_on;
  RETURN public.app_today();
END;
$$;

COMMENT ON FUNCTION public.gc_trade_vetting_form(uuid, text, text, integer, text, text, jsonb) IS
  'GC mode (P5b; punch list #499, PR 2b): a trade partner company new to us (vetting_status new) sends a piece of its application from its portal, written to gc_company_vetting_forms. A piece sent replaces that piece and a piece not sent leaves what is there; a send of nothing is refused. The two references are two rows of a name and a phone (reference_rows), written in words too (reference_list). Refused once the office decides. Service role only (submit-gc-trade-portal, kind vetting_form). SECURITY INVOKER.';

REVOKE ALL ON FUNCTION public.gc_trade_vetting_form(uuid, text, text, integer, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gc_trade_vetting_form(uuid, text, text, integer, text, text, jsonb) TO service_role;
