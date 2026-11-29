SET lock_timeout = '3s';

-- ===============================================================================================================
-- The Document builder's link: the same visitor twice, and a try at a closed link (punch list #416, parts 4 and 5).
--
-- Every open of a link is a row of document_builder_link_opens (20261121190000). Nothing ties two opens together,
-- so the card lists each open on its own line. Taunya asked on 2026-11-21 what it would take to see that the same
-- person looked twice. The answer, decided 2026-11-24: a mark the link's page keeps in the browser, sent with every
-- open, and a match on what is already kept for an open with no mark. And an open of a link that is off, which
-- leaves no trace today, is kept as a try.
--
--   visitor        the browser's mark: random letters the link's page made on its first open and kept in that
--                  browser. One mark a browser, across links. Null for a signed-in open, for a preview, and for a
--                  browser that sent none.
--   tried_closed   true for a try at a link that was off. Such a row is no open: it was shown nothing, so its
--                  revision is null, and the link's own count does not move.
--
-- Both are written only by the edge function, with the service role, as every row here is. Who reads is as it was:
-- a dev, by the table's own policy. This migration adds two columns and one index to a small table. It writes no
-- row. Every statement is safe to run twice.
-- ===============================================================================================================

ALTER TABLE public.document_builder_link_opens
  ADD COLUMN IF NOT EXISTS visitor text,
  ADD COLUMN IF NOT EXISTS tried_closed boolean NOT NULL DEFAULT false;

ALTER TABLE public.document_builder_link_opens DROP CONSTRAINT IF EXISTS document_builder_link_opens_visitor_check;
ALTER TABLE public.document_builder_link_opens ADD CONSTRAINT document_builder_link_opens_visitor_check
  CHECK (visitor IS NULL OR visitor ~ '^[A-Za-z0-9_-]{16,64}$');
-- A mark is kept only for someone with no account, as the address and the browser are.
ALTER TABLE public.document_builder_link_opens DROP CONSTRAINT IF EXISTS document_builder_link_opens_visitor_no_account;
ALTER TABLE public.document_builder_link_opens ADD CONSTRAINT document_builder_link_opens_visitor_no_account
  CHECK (visitor IS NULL OR user_id IS NULL);
-- A try at a closed link was shown nothing.
ALTER TABLE public.document_builder_link_opens DROP CONSTRAINT IF EXISTS document_builder_link_opens_try_shown_nothing;
ALTER TABLE public.document_builder_link_opens ADD CONSTRAINT document_builder_link_opens_try_shown_nothing
  CHECK (NOT tried_closed OR revision IS NULL);

COMMENT ON COLUMN public.document_builder_link_opens.visitor IS 'The browser''s mark (punch list #416, part 4): random letters the link''s page made on its first open and kept in that browser, sent with every open. One mark a browser, across links, so the same visitor reads as one. Null for a signed-in open, for a preview and for a browser that sent none.';
COMMENT ON COLUMN public.document_builder_link_opens.tried_closed IS 'True for a try at a link that was off (punch list #416, part 5). Such a row is no open: nothing was shown, its revision is null, and the link''s own count does not move.';

-- The same mark on another link: read by mark when the card says a browser also opened another job''s sheet.
CREATE INDEX IF NOT EXISTS document_builder_link_opens_visitor_idx
  ON public.document_builder_link_opens (visitor) WHERE visitor IS NOT NULL;
