SET lock_timeout = '3s';

-- A site's materials: the ledger value, and site prices read by the office alone (v2.9095).
--
-- Two changes, one reason. The site's Worth is what the material on site cost, at the price of
-- one for each row (on_site_prices, punch list #342). The office keeps a second figure beside it,
-- the ledger value: Worth times a multiplier the company sets for the site, with the reason for
-- it in words. The ledger value is the office's own working figure. It is never a price, it never
-- touches the ledger of movements, and no money figure outside the Worth tile reads it: a line
-- short at a count is still priced at the price of one.
--
-- 1. on_site_multipliers: one row per answer, scoped like a price or a tie (a development, or one
--    job on no site). The newest row of a scope is the one read. An answer is undone by deleting
--    its row, and the row that stood before it stands again. Nothing is ever updated.
--
-- 2. Site prices were read and written by on_site_can_tie_parts(), which names primary, the
--    client-side login. No screen has drawn a price for a primary since v2.8060 (Jobs → Materials
--    turns a primary to Reports), but the table still answered one who asked it directly. A price
--    is our cost, so the three policies of on_site_prices and the read of its removed answers move
--    to a new helper, on_site_can_read_money(): dev, master_technician, assistant, controller.
--    The part ties keep on_site_can_tie_parts(): a tie is a name, not money.
--
-- See docs/migrations/20261130233000_on_site_ledger_value.md.

-- ── Who reads the money of a site's materials ───────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.on_site_can_read_money()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.id = (SELECT auth.uid())
      AND u.role = ANY (ARRAY['dev'::public.user_role, 'master_technician'::public.user_role, 'assistant'::public.user_role, 'controller'::public.user_role])
  )
$$;

COMMENT ON FUNCTION public.on_site_can_read_money() IS
  'v2.9095: may the caller read the money of a site''s materials (its prices, its multiplier). The office roles: dev, master_technician, assistant, controller. Never primary, the client-side login. SECURITY INVOKER.';

-- Who may set the multiplier: the two roles that read every cost.
CREATE OR REPLACE FUNCTION public.on_site_can_set_multiplier()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.id = (SELECT auth.uid())
      AND u.role = ANY (ARRAY['dev'::public.user_role, 'controller'::public.user_role])
  )
$$;

COMMENT ON FUNCTION public.on_site_can_set_multiplier() IS
  'v2.9095: may the caller set or undo a site''s ledger value multiplier. dev and controller. SECURITY INVOKER.';

REVOKE ALL ON FUNCTION public.on_site_can_read_money() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.on_site_can_set_multiplier() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.on_site_can_read_money() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.on_site_can_set_multiplier() TO authenticated, service_role;

-- ── on_site_multipliers ─────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.on_site_multipliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  development_id uuid REFERENCES public.developments(id) ON DELETE CASCADE,
  job_id uuid REFERENCES public.jobs_ledger(id) ON DELETE CASCADE,
  -- Worth times this is the ledger value. 3 means three times what the material cost.
  multiplier numeric(6, 2) NOT NULL,
  -- Why this number, in the words of the person who set it. Never empty: a number with no reason is not kept.
  why text NOT NULL,
  by_user_id uuid DEFAULT auth.uid(),
  by_name text NOT NULL DEFAULT '',
  at timestamptz NOT NULL DEFAULT now(),
  -- One scope, never both and never neither. Both branches name IS NOT NULL: a CHECK passes on unknown.
  CONSTRAINT on_site_multipliers_scope_check CHECK (
    (development_id IS NOT NULL AND job_id IS NULL) OR (development_id IS NULL AND job_id IS NOT NULL)
  ),
  CONSTRAINT on_site_multipliers_range_check CHECK (multiplier > 0 AND multiplier <= 20),
  CONSTRAINT on_site_multipliers_len_check CHECK (
    char_length(btrim(why)) BETWEEN 1 AND 300 AND char_length(by_name) <= 120
  )
);

COMMENT ON TABLE public.on_site_multipliers IS
  'A site''s materials (v2.9095): the multiplier the office sets for a site, and why. The site screen''s Ledger value is its Worth times the newest row of the scope. Scope is a development or one job on no site. Insert and delete only: an answer is undone by deleting its row. It multiplies the Worth tile alone; no price, no shortfall and no movement reads it.';
COMMENT ON COLUMN public.on_site_multipliers.multiplier IS 'Worth times this is the ledger value. Above 0, at most 20.';
COMMENT ON COLUMN public.on_site_multipliers.why IS 'Why this number, in the words of the person who set it. Never empty.';

-- The newest answer of a scope is the one read.
CREATE INDEX IF NOT EXISTS on_site_multipliers_site_idx
  ON public.on_site_multipliers (development_id, at DESC)
  WHERE development_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS on_site_multipliers_job_idx
  ON public.on_site_multipliers (job_id, at DESC)
  WHERE job_id IS NOT NULL;

ALTER TABLE public.on_site_multipliers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS on_site_multipliers_select ON public.on_site_multipliers;
CREATE POLICY on_site_multipliers_select ON public.on_site_multipliers
  FOR SELECT TO authenticated
  USING (public.on_site_can_read_money() AND public.on_site_can_read_ties(development_id, job_id));

DROP POLICY IF EXISTS on_site_multipliers_insert ON public.on_site_multipliers;
CREATE POLICY on_site_multipliers_insert ON public.on_site_multipliers
  FOR INSERT TO authenticated
  WITH CHECK (
    by_user_id = (SELECT auth.uid())
    AND public.on_site_can_set_multiplier()
    AND public.on_site_can_read_ties(development_id, job_id)
  );

DROP POLICY IF EXISTS on_site_multipliers_delete ON public.on_site_multipliers;
CREATE POLICY on_site_multipliers_delete ON public.on_site_multipliers
  FOR DELETE TO authenticated
  USING (public.on_site_can_set_multiplier() AND public.on_site_can_read_ties(development_id, job_id));

REVOKE ALL ON TABLE public.on_site_multipliers FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.on_site_multipliers TO authenticated;
GRANT ALL ON TABLE public.on_site_multipliers TO service_role;

-- ── Site prices: the office alone ───────────────────────────────────────────────────────────────
-- The same three policies as 20261113160000, on the new helper. A policy swap takes a brief lock on
-- on_site_prices, a table of a site's answers.
DROP POLICY IF EXISTS on_site_prices_select ON public.on_site_prices;
CREATE POLICY on_site_prices_select ON public.on_site_prices
  FOR SELECT TO authenticated
  USING (public.on_site_can_read_money() AND public.on_site_can_read_ties(development_id, job_id));

DROP POLICY IF EXISTS on_site_prices_insert ON public.on_site_prices;
CREATE POLICY on_site_prices_insert ON public.on_site_prices
  FOR INSERT TO authenticated
  WITH CHECK (
    by_user_id = (SELECT auth.uid())
    AND public.on_site_can_read_money()
    AND public.on_site_can_read_ties(development_id, job_id)
  );

DROP POLICY IF EXISTS on_site_prices_delete ON public.on_site_prices;
CREATE POLICY on_site_prices_delete ON public.on_site_prices
  FOR DELETE TO authenticated
  USING (public.on_site_can_read_money() AND public.on_site_can_read_ties(development_id, job_id));

-- A removed answer keeps the row as it stood, a price's unit price among it: a removed price is read by
-- the office alone, a removed tie by whoever may tie, as before.
DROP POLICY IF EXISTS on_site_removed_answers_select ON public.on_site_removed_answers;
CREATE POLICY on_site_removed_answers_select ON public.on_site_removed_answers FOR SELECT TO authenticated
  USING (
    public.on_site_can_read_ties(development_id, job_id)
    AND (
      public.on_site_can_read_money()
      OR (answer = 'tie' AND public.on_site_can_tie_parts())
    )
  );

-- The four fences every CREATE TABLE migration closes with (CLAUDE.md → DB migrations).
SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
