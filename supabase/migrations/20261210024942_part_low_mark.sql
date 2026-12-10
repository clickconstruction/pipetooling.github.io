SET lock_timeout = '3s';

-- The office's own low mark on a part (punch list #503, to-dos/site-ledger-low-marks/README.md, call 2, answered
-- yes by the owner on 2026-12-08, and the pick of 2026-12-10: the mark lives on the part).
--
-- The app works out what is running low on a site from how fast the site used each part in the last two weeks.
-- Nobody is asked for a mark. On a part the pace gets wrong the office may set its own: a count. A part with a mark
-- is low at or under it, whatever the pace says.
--
--   * One column on the parts book, so a mark is book-wide: the same on every site.
--   * Empty is no mark, and every part starts with none. The part is then low by its pace alone.
--   * A mark is a whole number from 1 to 100,000, the ledger's own cap on a count.
--   * A part known only by a name typed on site has no row here, so it carries no mark.
--   * Who reads and who changes it is the table's own rule, unchanged: the seven roles that read the parts book.
--     A helper and a subcontractor read no row of this table: the marks reach them through part_low_marks()
--     (20261210025618).
--
-- Additive: one nullable column with no default, so no row is rewritten. No table is created, so no fence is added
-- or needed. The client live before this push never names the column.

ALTER TABLE public.material_parts
  ADD COLUMN IF NOT EXISTS low_mark integer;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'material_parts_low_mark_range' AND conrelid = 'public.material_parts'::regclass
  ) THEN
    ALTER TABLE public.material_parts
      ADD CONSTRAINT material_parts_low_mark_range CHECK (low_mark IS NULL OR (low_mark >= 1 AND low_mark <= 100000));
  END IF;
END
$$;

COMMENT ON COLUMN public.material_parts.low_mark IS 'The office''s own low mark, a count (punch list #503): on a site the part is low at or under it, whatever the pace of use says. Null is no mark, and the part is low by its pace alone.';
