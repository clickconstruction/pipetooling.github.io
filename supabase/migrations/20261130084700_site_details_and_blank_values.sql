SET lock_timeout = '3s';

-- A site keeps its contact, and a signed copy keeps the values its blanks were filled with (punch list #457, step 2).
--
-- The company's secrecy papers are fixed words with a few blanks: the code name, the company's contact for the site,
-- the signer's name, a day. A site's row already keeps a code name (site_secrecy.code_name, 20261127052337), and no
-- screen wrote or read it. The contact had no home. A blank is filled when a paper is read, never onto a copy's
-- words, so the values a signer read need a home on the signed copy.
--
--   1. site_secrecy.contact_name and contact_phone: the company's contact for the site, a name and a phone.
--   2. site_secrecy_set_details(): the office sets a site's code name and contact while secrecy is on. The table has
--      no write policy, so this is the one way in beside the three presses that turn secrecy on and off.
--   3. person_contract_documents.blank_values: what each blank read when the copy was signed. Written by the
--      signing, with the signature. A trigger keeps it as signed.
--
-- No table is made, so no fence is owed. Two tables gain nullable columns with no default: no row is rewritten and
-- the lock is a moment, three seconds at most. Nothing reads or writes the new columns until the screens and the
-- signing that use them are on main. A second run changes nothing.

-- ─────────────────────────────────────────────────────────────────
-- 1) The site's contact.
ALTER TABLE public.site_secrecy ADD COLUMN IF NOT EXISTS contact_name text;
ALTER TABLE public.site_secrecy ADD COLUMN IF NOT EXISTS contact_phone text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'site_secrecy_contact_name_words' AND conrelid = 'public.site_secrecy'::regclass) THEN
    ALTER TABLE public.site_secrecy ADD CONSTRAINT site_secrecy_contact_name_words
      CHECK (contact_name IS NULL OR (btrim(contact_name) <> '' AND char_length(contact_name) <= 120));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'site_secrecy_contact_phone_words' AND conrelid = 'public.site_secrecy'::regclass) THEN
    ALTER TABLE public.site_secrecy ADD CONSTRAINT site_secrecy_contact_phone_words
      CHECK (contact_phone IS NULL OR (btrim(contact_phone) <> '' AND char_length(contact_phone) <= 40));
  END IF;
END;
$$;

COMMENT ON COLUMN public.site_secrecy.contact_name IS
  'Punch list #457, step 2: the company''s contact for the site, a name, as a secrecy paper prints it in the blank {site_contact_name}. Null until the office sets it. Written only by site_secrecy_set_details().';
COMMENT ON COLUMN public.site_secrecy.contact_phone IS
  'Punch list #457, step 2: that contact''s phone, as typed, as a secrecy paper prints it in the blank {site_contact_phone}. Null until the office sets it. Written only by site_secrecy_set_details().';

-- ─────────────────────────────────────────────────────────────────
-- 2) The office sets a site's code name and contact. Every value is passed each time: an empty one clears it.
CREATE OR REPLACE FUNCTION public.site_secrecy_set_details(
  p_site_secrecy_id uuid,
  p_code_name text,
  p_contact_name text,
  p_contact_phone text
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_code text := nullif(btrim(regexp_replace(coalesce(p_code_name, ''), '[[:space:]]+', ' ', 'g')), '');
  v_name text := nullif(btrim(regexp_replace(coalesce(p_contact_name, ''), '[[:space:]]+', ' ', 'g')), '');
  v_phone text := nullif(btrim(regexp_replace(coalesce(p_contact_phone, ''), '[[:space:]]+', ' ', 'g')), '');
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_office_staff() THEN
    RAISE EXCEPTION 'Only the office sets a site''s code name and contact.' USING ERRCODE = '42501';
  END IF;
  IF public.caller_is_archived() THEN
    RAISE EXCEPTION 'This account is archived.' USING ERRCODE = '42501';
  END IF;
  IF public.is_digital_twin() THEN
    RAISE EXCEPTION 'A digital twin cannot set a site''s code name and contact.' USING ERRCODE = '42501';
  END IF;
  IF public.is_read_only() THEN
    RAISE EXCEPTION 'Training mode is read-only. Nothing was changed.' USING ERRCODE = '42501';
  END IF;
  IF v_code IS NOT NULL AND char_length(v_code) > 120 THEN
    RAISE EXCEPTION 'A code name is 120 characters at most.' USING ERRCODE = 'P0001';
  END IF;
  IF v_name IS NOT NULL AND char_length(v_name) > 120 THEN
    RAISE EXCEPTION 'A contact''s name is 120 characters at most.' USING ERRCODE = 'P0001';
  END IF;
  IF v_phone IS NOT NULL AND char_length(v_phone) > 40 THEN
    RAISE EXCEPTION 'A phone number is 40 characters at most.' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.site_secrecy
    SET code_name = v_code, contact_name = v_name, contact_phone = v_phone
    WHERE id = p_site_secrecy_id AND turned_off_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Secrecy is not on for that site.' USING ERRCODE = 'P0001';
  END IF;
  RETURN jsonb_build_object('id', p_site_secrecy_id, 'code_name', v_code, 'contact_name', v_name, 'contact_phone', v_phone);
END;
$$;

COMMENT ON FUNCTION public.site_secrecy_set_details(uuid, text, text, text) IS
  'Punch list #457, step 2: the office sets a site''s code name and its contact (a name and a phone) on a site whose secrecy is on, and gets back {id, code_name, contact_name, contact_phone}. Every value is passed each time, trimmed, and an empty one clears it. Office only, never a twin, an archived account or training. A secrecy paper prints them in its blanks.';
REVOKE ALL ON FUNCTION public.site_secrecy_set_details(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.site_secrecy_set_details(uuid, text, text, text) TO authenticated;

-- ─────────────────────────────────────────────────────────────────
-- 3) What a signed copy's blanks read.
ALTER TABLE public.person_contract_documents ADD COLUMN IF NOT EXISTS blank_values jsonb;

COMMENT ON COLUMN public.person_contract_documents.blank_values IS
  'Punch list #457, step 2: the value each blank of the paper read when this copy was signed, by the blank''s key, e.g. {"code_name": "..."}. Null on a copy with no blank and on one not yet signed. The copy''s words stay as the library''s, so they still match a kept wording. Written by the signing, with the signature, and kept as signed by person_paper_blank_values_kept().';

CREATE OR REPLACE FUNCTION public.person_paper_blank_values_kept()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF OLD.status = 'signed' AND NEW.blank_values IS DISTINCT FROM OLD.blank_values THEN
    RAISE EXCEPTION 'A signed paper keeps the values it was signed with.' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.person_paper_blank_values_kept() IS
  'BEFORE UPDATE OF blank_values on person_contract_documents (punch list #457, step 2): a copy that is signed keeps the values its blanks read. The signing writes them in the update that signs the copy, which passes, since the row was not signed before it.';
REVOKE ALL ON FUNCTION public.person_paper_blank_values_kept() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS person_paper_blank_values_kept ON public.person_contract_documents;
CREATE TRIGGER person_paper_blank_values_kept
  BEFORE UPDATE OF blank_values ON public.person_contract_documents
  FOR EACH ROW
  WHEN (NEW.blank_values IS DISTINCT FROM OLD.blank_values)
  EXECUTE FUNCTION public.person_paper_blank_values_kept();
