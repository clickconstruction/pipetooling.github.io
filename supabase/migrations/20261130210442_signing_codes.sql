SET lock_timeout = '3s';

-- ===============================================================================================================
-- A signing code: the code anyone at the table can use (punch list #458, step 4).
--
-- A Leader shows one code. Each person who scans it types who they are and gets a paper of their own, on a signing
-- link of their own. Until now a paper had to be named for one person before a link could be made (steps 1 to 3).
--
--   signing_codes                 one row for each code: a hash of its token, the Contract library paper, the site
--                                 in the columns a paper's row uses, who made it, its kind, when it ends, how many
--                                 papers it may make and how many it has made. The token itself is never kept.
--                                 A code is one of two kinds (the owner's answer of 2026-11-30 to call 3): `window`
--                                 lives while its window shows, one hour at the most; `print` is made to be
--                                 printed, with an end its maker sets and a limit on papers its maker sets.
--   person_contract_documents     five nullable columns: the code a paper came off and the person's key on that
--                                 code, a mobile number a walk-up gave, and who saw them sign and when.
--   signing_code_take_seat(id)    the one write that counts a paper against a code. It takes a seat only while the
--                                 code works and a seat is left, in one statement, so two scans at once never pass
--                                 the cap.
--
-- Every row of signing_codes is written by the edge functions signing-code and signing-code-open, with the service
-- role, after each has said who its caller may be. So no signed-in caller inserts, changes or deletes one. The four
-- roles that send a paper read them, to draw the code's window.
--
-- A plain id and no foreign key on shown_by, book_document_id, site_development_id and the paper's signing_code_id,
-- on purpose: a reference would lock users, the library or the papers for this, and each reader already treats a
-- thing that is gone as gone.
--
-- This migration writes no row. Every statement is safe to run twice.
-- ===============================================================================================================

-- 1) A code.
CREATE TABLE IF NOT EXISTS public.signing_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- SHA-256 of the token in the code, in hex. The token is drawn once and kept nowhere.
  token_hash text NOT NULL CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  -- The Contract library paper each walk-up's paper takes its words from, as they stand when that person types in.
  book_document_id uuid NOT NULL,
  -- The site every paper off this code names, in the columns a paper's row keeps. None of them: no site.
  site_development_id uuid,
  site_address_key text CHECK (site_address_key IS NULL OR length(btrim(site_address_key)) BETWEEN 1 AND 300),
  site_address text CHECK (site_address IS NULL OR length(btrim(site_address)) BETWEEN 1 AND 500),
  -- Who showed the code. They are kept as the maker of each paper's link, so the signed notice reaches them.
  shown_by uuid NOT NULL,
  -- The kind of code: one that lives while its window shows, or one made to print with an end its maker set.
  kind text NOT NULL DEFAULT 'window' CHECK (kind IN ('window', 'print')),
  -- How they asked to be told. Null: the app's own way of the day. Nothing reads it until the picks are built.
  tell jsonb CHECK (tell IS NULL OR jsonb_typeof(tell) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  -- A window's code: one hour, from the database's own clock. A printed code: the end its maker set.
  ends_at timestamptz NOT NULL DEFAULT (now() + interval '1 hour'),
  -- Ended by hand before its time was up: closing the window, End the code, or a newer window code by the same person.
  ended_at timestamptz,
  ended_by uuid,
  paper_cap integer NOT NULL DEFAULT 25,
  papers_made integer NOT NULL DEFAULT 0,
  -- The table holds the outer bounds. The picks inside them are the kernel's (_shared/signingCode.ts), so a pick
  -- that changes needs no migration: a window's code one hour and 25 papers, a printed code a year and 1000.
  CONSTRAINT signing_codes_life CHECK (
    ends_at > created_at
    AND ends_at <= created_at + CASE WHEN kind = 'window' THEN interval '1 hour' ELSE interval '366 days' END
  ),
  CONSTRAINT signing_codes_cap CHECK (
    paper_cap BETWEEN 1 AND CASE WHEN kind = 'window' THEN 25 ELSE 1000 END
    AND papers_made BETWEEN 0 AND paper_cap
  ),
  CONSTRAINT signing_codes_one_site CHECK (
    NOT (site_development_id IS NOT NULL AND site_address_key IS NOT NULL)
    AND ((site_address_key IS NULL) = (site_address IS NULL))
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS signing_codes_token_hash_once ON public.signing_codes (token_hash);
CREATE INDEX IF NOT EXISTS signing_codes_shown_by_live_idx ON public.signing_codes (shown_by) WHERE ended_at IS NULL;

COMMENT ON TABLE public.signing_codes IS 'Punch list #458: a signing code anyone at the table can use. One row for each code: a hash of its token, the Contract library paper, the site, who made it, its kind, when it ends and how many papers it has made. A window code lives one hour and makes 25 papers at the most; a print code ends when its maker set and makes as many as its maker set. Written only by the edge functions signing-code and signing-code-open with the service role. The four roles that send a paper read it.';
COMMENT ON COLUMN public.signing_codes.kind IS 'window: the code lives while its window shows, one hour at the most. print: the code is made to be printed, with an end and a limit on papers its maker set.';
COMMENT ON COLUMN public.signing_codes.token_hash IS 'SHA-256 of the token in the code, in hex. The token itself is kept nowhere, so a code cannot be drawn a second time.';
COMMENT ON COLUMN public.signing_codes.ends_at IS 'When the code stops working at the latest. A window code: one hour after it was made, by the database''s clock. A print code: the end its maker set.';
COMMENT ON COLUMN public.signing_codes.ended_at IS 'When the code was ended by hand, before its hour was up. Null on a code that ran its hour.';
COMMENT ON COLUMN public.signing_codes.papers_made IS 'How many papers this code has made. Counted one seat at a time by signing_code_take_seat, and never past paper_cap.';
COMMENT ON COLUMN public.signing_codes.tell IS 'How whoever showed the code asked to be told of a signature. Null until the notice picks are built (punch list #458, step 7).';

ALTER TABLE public.signing_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.signing_codes FROM anon, authenticated;
GRANT SELECT ON TABLE public.signing_codes TO authenticated;
GRANT ALL ON TABLE public.signing_codes TO service_role;
DROP POLICY IF EXISTS signing_codes_select ON public.signing_codes;
CREATE POLICY signing_codes_select ON public.signing_codes FOR SELECT TO authenticated
  USING ((SELECT public.is_office_staff()));

-- 2) A paper that came off a code.
ALTER TABLE public.person_contract_documents
  ADD COLUMN IF NOT EXISTS signing_code_id uuid,
  ADD COLUMN IF NOT EXISTS signing_code_person_key text,
  ADD COLUMN IF NOT EXISTS signer_phone text,
  ADD COLUMN IF NOT EXISTS witnessed_by uuid,
  ADD COLUMN IF NOT EXISTS witnessed_at timestamptz;

COMMENT ON COLUMN public.person_contract_documents.signing_code_id IS 'Punch list #458: the signing code this paper came off (signing_codes.id). Null on every paper sent or handed over the other ways. No foreign key: the papers are not locked for it.';
COMMENT ON COLUMN public.person_contract_documents.signing_code_person_key IS 'Punch list #458: who the walk-up is on that code: email:<address in lower case> or phone:<ten digits>, then |name:<their name, cleaned>. One paper for each key on a code, so two people who share a phone or an address each get their own. Null with signing_code_id.';
COMMENT ON COLUMN public.person_contract_documents.signer_phone IS 'Punch list #458: the mobile number a walk-up gave, ten digits. Nobody is texted at it by the app. Null on every other paper.';
COMMENT ON COLUMN public.person_contract_documents.witnessed_by IS 'Punch list #458: the user who showed the code and pressed I saw these sign. Null when nobody did. No foreign key: users is not locked for it.';
COMMENT ON COLUMN public.person_contract_documents.witnessed_at IS 'Punch list #458: when witnessed_by pressed it. Null with witnessed_by.';

-- One paper for each person on a code, held here so two presses at once make one. It also finds a code's papers for
-- the list under the code. Every row is null in both columns today, so the index is built over no rows.
CREATE UNIQUE INDEX IF NOT EXISTS person_contract_documents_code_person_once
  ON public.person_contract_documents (signing_code_id, signing_code_person_key)
  WHERE signing_code_id IS NOT NULL;

-- 3) A seat on a code.
CREATE OR REPLACE FUNCTION public.signing_code_take_seat(p_code_id uuid)
RETURNS integer
LANGUAGE sql
VOLATILE
SECURITY INVOKER
SET search_path = public
AS $fn$
  UPDATE public.signing_codes
     SET papers_made = papers_made + 1
   WHERE id = p_code_id
     AND ended_at IS NULL
     AND ends_at > now()
     AND papers_made < paper_cap
  RETURNING papers_made
$fn$;
COMMENT ON FUNCTION public.signing_code_take_seat(uuid) IS 'Punch list #458: count one paper against a signing code. It takes a seat only while the code works and a seat is left, in one statement, and answers the new count, or null when it took none. The service role alone calls it, from signing-code-open.';
REVOKE ALL ON FUNCTION public.signing_code_take_seat(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.signing_code_take_seat(uuid) TO service_role;

-- The four fences every CREATE TABLE migration closes with (CLAUDE.md, DB migrations).
SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
