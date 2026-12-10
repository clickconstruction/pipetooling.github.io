SET lock_timeout = '3s';

-- The office's low marks, read by every signed-in seat (punch list #503, to-dos/site-ledger-low-marks/README.md,
-- the owner's word of 2026-12-10: "Yes, add it").
--
-- The mark lives on the part (material_parts.low_mark, 20261210024942). The parts book is read by seven roles. A
-- helper and a subcontractor read no row of it, and theirs is the screen at the box: the Tally's On site tab. With
-- the column alone they would never read a part low by the office's mark. This is the one door that hands them the
-- marks and nothing else.
--
--   * It answers part id and mark pairs, only for the parts that carry a mark. No name, no price, no other column.
--   * It answers a signed-in person with a row in users. Anon may not call it, and the service role, which carries
--     no person, reads nothing through it.
--   * An archived caller reads nothing, as the archived fence has it on every table.
--   * A person in training mode and a digital twin read the marks: both fences close writes, and this is a read.
--   * STABLE and plain SQL: it writes nothing, so it runs over GET in a read-only transaction.
--   * A thousand marks at most. A mark is never asked for, so the list is short.
--
-- Additive: one new function. No table changes, so no fence is added or needed. No client calls it before this push.

CREATE OR REPLACE FUNCTION public.part_low_marks()
RETURNS TABLE (part_id uuid, low_mark integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.low_mark
  FROM public.material_parts p
  WHERE p.low_mark IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.users u WHERE u.id = (SELECT auth.uid()))
    AND NOT public.caller_is_archived()
  ORDER BY p.id
  LIMIT 1000;
$$;

COMMENT ON FUNCTION public.part_low_marks() IS 'The office''s own low marks (punch list #503): part id and mark for every part that carries one, and nothing else of the parts book. For every signed-in seat, a helper and a subcontractor included, who read no row of material_parts. An archived caller and a caller with no users row read nothing.';

REVOKE ALL ON FUNCTION public.part_low_marks() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.part_low_marks() TO authenticated;
