SET lock_timeout = '3s';

-- The Contract library keeps every wording a paper has had (the contract editor's design, change 4, the owner's
-- word of 2026-11-29: "We also need to keep copies of every contract that has been sent out and has been saved.").
--
-- contract_text_versions (20260928050129) is the history of a paper's words, written by two triggers on
-- contract_template_documents. Both ran WHEN (audience = 'customer'), so a staff paper's and a sub's paper's Edit and
-- Save overwrote the words with nothing kept, and a Delete left nothing at all. That was 19 of the library's 20 papers.
--
-- This migration:
--   1) records a wording only when the words, their format, the name or the version date change. The audience alone
--      no longer writes a row: the editor sets it in a second UPDATE, which would now write every paper's words twice.
--   2) gives every paper that has no history a first row, what it says today.
--   3) runs the two triggers for every paper, whatever its audience.
--   4) writes what a paper says now where a save slipped in between 2 and 3.
--
-- Additive: no column, no table, no policy. Readers are the history's own (dev, master, assistant-like). The one
-- screen that reads the table today, Settings → Contracts & terms, matches rows to its own entries by key and leaves
-- the rest alone, so it draws nothing new for a staff paper.
--
-- A lock, and why it is short: CREATE OR REPLACE TRIGGER takes SHARE ROW EXCLUSIVE on contract_template_documents,
-- a table of twenty rows that only the office's library writes. The baseline runs first, so the earlier words of
-- every paper are on record before anything else moves, and step 4 closes the moment between.

-- ---------------------------------------------------------------------------
-- 1) What counts as a new wording
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.record_contract_book_version()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid;
BEGIN
  -- A history row must never be the reason a Book save fails.
  BEGIN
    SELECT u.id INTO v_actor FROM public.users u WHERE u.id = auth.uid();
    IF TG_OP = 'DELETE' THEN
      INSERT INTO public.contract_text_versions (source_kind, source_key, name, body, body_format, version_date, change_kind, changed_by)
      VALUES ('contract_book', OLD.id::text, OLD.document_name, '', COALESCE(OLD.book_body_format, 'plain'), OLD.book_version_date, 'removed', v_actor);
    ELSIF TG_OP = 'INSERT'
      OR COALESCE(NEW.book_body_html, '') IS DISTINCT FROM COALESCE(OLD.book_body_html, '')
      OR COALESCE(NEW.book_body_format, 'plain') IS DISTINCT FROM COALESCE(OLD.book_body_format, 'plain')
      OR NEW.document_name IS DISTINCT FROM OLD.document_name
      OR NEW.book_version_date IS DISTINCT FROM OLD.book_version_date
    THEN
      INSERT INTO public.contract_text_versions (source_kind, source_key, name, body, body_format, version_date, change_kind, changed_by)
      VALUES ('contract_book', NEW.id::text, NEW.document_name, COALESCE(NEW.book_body_html, ''), COALESCE(NEW.book_body_format, 'plain'), NEW.book_version_date, 'changed', v_actor);
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'record_contract_book_version: % (%)', SQLERRM, SQLSTATE;
  END;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.record_contract_book_version() IS
  'Writes one contract_text_versions row when a Contract library paper is added, when its words, format, name or version date change, and when it is deleted. Every audience since 20261129212406. Catches its own errors: a history row is never the reason a save fails.';

-- ---------------------------------------------------------------------------
-- 2) A first row for every paper that has none, before the triggers widen
-- ---------------------------------------------------------------------------

-- Idempotent: a paper that already has a row is left alone. A paper a customer signs has had its row since 20260928.
INSERT INTO public.contract_text_versions (source_kind, source_key, name, body, body_format, version_date, change_kind, changed_at)
SELECT 'contract_book', d.id::text, d.document_name, COALESCE(d.book_body_html, ''), COALESCE(d.book_body_format, 'plain'), d.book_version_date, 'baseline', COALESCE(d.updated_at, now())
FROM public.contract_template_documents d
WHERE NOT EXISTS (
  SELECT 1 FROM public.contract_text_versions v WHERE v.source_kind = 'contract_book' AND v.source_key = d.id::text
);

-- ---------------------------------------------------------------------------
-- 3) Every paper, whatever its audience
-- ---------------------------------------------------------------------------

-- CREATE OR REPLACE, never DROP then CREATE: there is no moment with no trigger on the table.
CREATE OR REPLACE TRIGGER contract_book_version_on_write
  AFTER INSERT OR UPDATE OF book_body_html, book_body_format, document_name, book_version_date ON public.contract_template_documents
  FOR EACH ROW
  EXECUTE FUNCTION public.record_contract_book_version();

CREATE OR REPLACE TRIGGER contract_book_version_on_delete
  AFTER DELETE ON public.contract_template_documents
  FOR EACH ROW
  EXECUTE FUNCTION public.record_contract_book_version();

-- ---------------------------------------------------------------------------
-- 4) Catch up: a paper whose words today are not its newest row
-- ---------------------------------------------------------------------------

-- A save that landed between step 2 and step 3 was seen by the old triggers, which skipped it. Its paper then says
-- something the history does not hold. This writes what each such paper says now: a first row for a paper added in
-- that moment, a changed row for one edited in it. On a second run every paper matches its newest row and nothing is
-- written.
INSERT INTO public.contract_text_versions (source_kind, source_key, name, body, body_format, version_date, change_kind, changed_at)
SELECT 'contract_book', d.id::text, d.document_name, COALESCE(d.book_body_html, ''), COALESCE(d.book_body_format, 'plain'), d.book_version_date,
       CASE WHEN newest.id IS NULL THEN 'baseline' ELSE 'changed' END,
       -- A changed row is stamped now, never at the paper's updated_at: that can equal the stamp of the row it
       -- follows, and two rows at one instant have no newest, so a second run would write the row again.
       CASE WHEN newest.id IS NULL THEN COALESCE(d.updated_at, now()) ELSE now() END
FROM public.contract_template_documents d
LEFT JOIN LATERAL (
  SELECT v.id, v.name, v.body, v.body_format, v.version_date
  FROM public.contract_text_versions v
  WHERE v.source_kind = 'contract_book' AND v.source_key = d.id::text
  ORDER BY v.changed_at DESC, v.id DESC
  LIMIT 1
) newest ON true
WHERE newest.id IS NULL
   OR newest.body IS DISTINCT FROM COALESCE(d.book_body_html, '')
   OR newest.body_format IS DISTINCT FROM COALESCE(d.book_body_format, 'plain')
   OR newest.name IS DISTINCT FROM d.document_name
   OR newest.version_date IS DISTINCT FROM d.book_version_date;

COMMENT ON TABLE public.contract_text_versions IS
  'History of contract wording: one row per change to a customer-facing app_settings text (Settings → Contracts & terms) or to any Contract library paper (every audience since 20261129212406), written by triggers. Append-only; the app has no write policy on it.';
