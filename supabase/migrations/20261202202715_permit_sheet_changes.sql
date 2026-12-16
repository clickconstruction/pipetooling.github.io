SET lock_timeout = '3s';

-- Permits, the sheet of what we want (punch list #464, step 2): every change a person keeps on the
-- sheet, one row a change. The sheet as it stands is the newest row of each key, and a key with no
-- row reads today's rules, the constant `TODAYS_SHEET` in `src/lib/research/permitBand.ts`. So the
-- table opens empty and nothing sorts differently until a person keeps a change.
--
-- Append-only, as `builder_marks` is: nobody updates a row and nobody deletes one. An undo is a new
-- row that puts the earlier value back and names the row it undoes, so the record of who changed
-- what, and when, is the table itself.

CREATE TABLE IF NOT EXISTS public.permit_sheet_changes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Which value of the sheet: `want_usd`, `acceptable_miles`, `want_kinds` and so on. The client
  -- names the keys it reads; a key it does not know is left out of the sheet.
  key text NOT NULL,
  -- The value kept: a number, a yes or no, or a list of picks.
  value jsonb NOT NULL,
  -- The value it stood at before, so the record can say what a change went from. Null when the
  -- value stood at today's rules and the client did not say.
  previous jsonb,
  -- The row this one undoes, when it is an undo.
  undoes uuid REFERENCES public.permit_sheet_changes(id) ON DELETE SET NULL,
  -- Who kept it. The record outlives the login.
  changed_by uuid DEFAULT auth.uid() REFERENCES public.users(id) ON DELETE SET NULL,
  changed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT permit_sheet_changes_key_check CHECK (key ~ '^[a-z][a-z0-9_]{0,59}$'),
  CONSTRAINT permit_sheet_changes_value_check CHECK (jsonb_typeof(value) <> 'null' AND length(value::text) <= 2000),
  CONSTRAINT permit_sheet_changes_previous_check CHECK (previous IS NULL OR length(previous::text) <= 2000)
);

-- The one read: the newest row of each key.
CREATE INDEX IF NOT EXISTS permit_sheet_changes_key_changed_idx ON public.permit_sheet_changes (key, changed_at DESC);

COMMENT ON TABLE public.permit_sheet_changes IS 'Permits (punch list #464): every change kept on the sheet of what we want, append-only. The newest row of a key is the sheet''s value; a key with no row reads today''s rules in the client. An undo is a new row that names the row it undoes.';

ALTER TABLE public.permit_sheet_changes ENABLE ROW LEVEL SECURITY;

-- Everyone who may research permits reads the sheet and changes it: the owner's two answers of
-- 2026-12-01 under the card's call 6, the office and every estimator.
DROP POLICY IF EXISTS permit_sheet_changes_select ON public.permit_sheet_changes;
CREATE POLICY permit_sheet_changes_select ON public.permit_sheet_changes
  FOR SELECT TO authenticated
  USING (public.user_can_research_permits());

-- A change is kept in the caller's own name and at the moment it is kept, so nobody writes a row
-- dated ahead to pin a value, or back to slip one under another person's.
DROP POLICY IF EXISTS permit_sheet_changes_insert ON public.permit_sheet_changes;
CREATE POLICY permit_sheet_changes_insert ON public.permit_sheet_changes
  FOR INSERT TO authenticated
  WITH CHECK (
    public.user_can_research_permits()
    AND changed_by = auth.uid()
    AND changed_at BETWEEN now() - interval '1 minute' AND now() + interval '1 minute'
  );

REVOKE ALL ON TABLE public.permit_sheet_changes FROM anon;
REVOKE ALL ON TABLE public.permit_sheet_changes FROM authenticated;
GRANT SELECT, INSERT ON TABLE public.permit_sheet_changes TO authenticated;
GRANT ALL ON TABLE public.permit_sheet_changes TO service_role;

-- The four fences every CREATE TABLE migration closes with (CLAUDE.md → DB migrations).
SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
