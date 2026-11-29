SET lock_timeout = '3s';

-- ===============================================================================================================
-- The Document builder: a GC sends their picks (punch list #404, step 10).
--
-- A GC who was sent a walked builder reads it on the page they already open. Until now they could look only. The
-- owner's call of 2026-11-24 is that they may also send the levels they picked, for the office to read. Nothing is
-- set by it: no paper, no job and no send changes.
--
--   document_builders.gc_picks   whether a GC may send their picks from this builder. False until a dev says so,
--                                so the day this lands nothing changes on any GC's page.
--   document_builder_picks       one row each time a GC sends their picks: the send it came from, the builder's
--                                revision they walked, the picks whole, when they ticked the first page's box,
--                                the day, and who in the office read it.
--   document_builder_picks_mark_read(p_id)
--                                the office's one write: the picks were read, once, by the caller.
--
-- A row is written only by the portal's edge function, with the service role, after it has held the send to the
-- page's own customer and the picks to the published builder. So no signed-in caller inserts, changes or deletes
-- one. A dev reads them, as the rest of the Document builder.
--
-- The picks hang off the send and name no customer and no builder of their own: a send already names both, and a
-- customer merged into another keeps its picks through the send that moved.
--
-- This migration writes no row and no words. Every statement is safe to run twice.
-- ===============================================================================================================

-- 1) Whether a GC may send their picks from a builder.
ALTER TABLE public.document_builders
  ADD COLUMN IF NOT EXISTS gc_picks boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.document_builders.gc_picks IS 'Whether a GC who was sent this builder may send their picks back from their own page (punch list #404, step 10). False is look only. It changes no draft and no revision, so the stamp leaves the draft''s number as it was.';

-- 2) The picks a GC sent.
CREATE TABLE IF NOT EXISTS public.document_builder_picks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- The send they came from: which builder, which customer, which job it is about.
  send_id uuid NOT NULL REFERENCES public.document_builder_sends(id) ON DELETE CASCADE,
  -- The builder's revision they walked.
  revision integer NOT NULL CHECK (revision >= 1),
  -- What they picked, whole: {off, basis, topics}. The function has held it to the published builder.
  settings jsonb NOT NULL CHECK (jsonb_typeof(settings) = 'object' AND octet_length(settings::text) <= 8000),
  -- When they ticked the box on the first page.
  notice_read_at timestamptz,
  sent_at timestamptz NOT NULL DEFAULT now(),
  -- The office read it. The name is kept beside the account, which may later be removed.
  read_at timestamptz,
  read_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  read_by_name text NOT NULL DEFAULT '' CHECK (length(read_by_name) <= 120)
);
CREATE INDEX IF NOT EXISTS document_builder_picks_send_idx ON public.document_builder_picks (send_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS document_builder_picks_unread_idx ON public.document_builder_picks (sent_at DESC) WHERE read_at IS NULL;
COMMENT ON TABLE public.document_builder_picks IS 'The picks a GC sent from a walked builder on their own page (punch list #404, step 10): the send they came from, the builder''s revision they walked, the picks whole, and who in the office read them. It sets nothing: no paper, no job and no send changes. Written only by the portal''s edge function with the service role. A dev reads it, and marks one read through document_builder_picks_mark_read. Dev-only by RLS.';
COMMENT ON COLUMN public.document_builder_picks.settings IS 'What they picked: {off, basis, topics}, one stop a topic, held to the published builder by the function before it is written.';
COMMENT ON COLUMN public.document_builder_picks.revision IS 'The builder''s published revision the picks were made on. Picks on an older revision are refused, so this is the revision that was live when they were sent.';

ALTER TABLE public.document_builder_picks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.document_builder_picks FROM anon, authenticated;
GRANT SELECT ON TABLE public.document_builder_picks TO authenticated;
GRANT ALL ON TABLE public.document_builder_picks TO service_role;
DROP POLICY IF EXISTS document_builder_picks_select ON public.document_builder_picks;
CREATE POLICY document_builder_picks_select ON public.document_builder_picks FOR SELECT TO authenticated USING ((SELECT public.is_dev()));

-- 3) The office read it. A dev alone, as the rest of the Document builder. Once: a second press changes nothing
--    and answers the first reader.
CREATE OR REPLACE FUNCTION public.document_builder_picks_mark_read(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.document_builder_picks%ROWTYPE;
  v_name text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to mark picks as read.' USING ERRCODE = '42501';
  END IF;
  IF public.caller_is_archived() THEN
    RAISE EXCEPTION 'This account is archived.' USING ERRCODE = '42501';
  END IF;
  IF public.is_digital_twin() THEN
    RAISE EXCEPTION 'A digital twin cannot mark picks as read.' USING ERRCODE = '42501';
  END IF;
  IF NOT public.is_dev() THEN
    RAISE EXCEPTION 'Only a dev reads a GC''s picks while the Document builder is built.' USING ERRCODE = '42501';
  END IF;
  IF public.is_read_only() THEN
    RAISE EXCEPTION 'Training mode is read-only. Nothing was changed.' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_row FROM public.document_builder_picks p WHERE p.id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Those picks are gone.' USING ERRCODE = 'P0001';
  END IF;
  IF v_row.read_at IS NULL THEN
    SELECT left(coalesce(nullif(btrim(u.name), ''), ''), 120) INTO v_name FROM public.users u WHERE u.id = v_uid;
    UPDATE public.document_builder_picks
      SET read_at = now(), read_by = v_uid, read_by_name = coalesce(v_name, '')
      WHERE id = v_row.id
      RETURNING * INTO v_row;
  END IF;
  RETURN jsonb_build_object('id', v_row.id, 'read_at', v_row.read_at, 'read_by_name', v_row.read_by_name);
END;
$fn$;
COMMENT ON FUNCTION public.document_builder_picks_mark_read(uuid) IS 'Punch list #404, step 10: the office read a GC''s picks. A dev alone, signed in, not archived, not a twin and not in training mode. It stamps the row once with who and when, and a second call answers the first reader. Answers {id, read_at, read_by_name}.';
REVOKE ALL ON FUNCTION public.document_builder_picks_mark_read(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.document_builder_picks_mark_read(uuid) TO authenticated;

-- The four fences every CREATE TABLE migration closes with (CLAUDE.md, DB migrations).
SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
