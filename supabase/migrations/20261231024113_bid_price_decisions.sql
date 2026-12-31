SET lock_timeout = '3s';

-- Keep internal rationale out of customer documents, shared bid notes, and robot inputs.
CREATE TABLE IF NOT EXISTS public.bid_price_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bid_id uuid NOT NULL REFERENCES public.bids(id) ON DELETE CASCADE,
  bid_version_id uuid,
  previous_sent_on date,
  pricing_id uuid NOT NULL,
  price_name text NOT NULL CHECK (length(price_name) BETWEEN 1 AND 250),
  grid_amount numeric(16,2) NOT NULL CHECK (grid_amount >= 0 AND grid_amount < 100000000000000),
  target_amount numeric(16,2) NOT NULL CHECK (target_amount > 0 AND target_amount < 100000000000000),
  strategy text NOT NULL CHECK (strategy IN ('Standard','Competitive','Relationship','Capacity premium','Risk premium','Intentionally high','Courtesy bid','Other')),
  reason text NOT NULL DEFAULT '' CHECK (length(reason) <= 1500),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  recorded_by uuid DEFAULT auth.uid() REFERENCES public.users(id) ON DELETE SET NULL
);
COMMENT ON TABLE public.bid_price_decisions IS 'Append-only human pricing decisions, keyed by the original bid, version and price ids. Snapshot references survive price and version removal. A target does not change a quote.';
CREATE INDEX IF NOT EXISTS bid_price_decisions_lookup ON public.bid_price_decisions (bid_id, recorded_at DESC);
ALTER TABLE public.bid_price_decisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bid_price_decisions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.bid_price_decisions TO authenticated;
GRANT INSERT (bid_id,bid_version_id,previous_sent_on,pricing_id,price_name,grid_amount,target_amount,strategy,reason) ON public.bid_price_decisions TO authenticated;

DROP POLICY IF EXISTS bid_price_decisions_staff ON public.bid_price_decisions;
CREATE POLICY bid_price_decisions_staff ON public.bid_price_decisions AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.is_bid_pricing_user()) AND NOT (SELECT public.is_digital_twin())
    AND EXISTS (SELECT 1 FROM public.bids b WHERE b.id = bid_price_decisions.bid_id AND b.twin_source_bid_id IS NULL))
  WITH CHECK ((SELECT public.is_bid_pricing_user()) AND NOT (SELECT public.is_digital_twin())
    AND EXISTS (SELECT 1 FROM public.bids b WHERE b.id = bid_price_decisions.bid_id AND b.twin_source_bid_id IS NULL));
DROP POLICY IF EXISTS bid_price_decisions_read ON public.bid_price_decisions;
CREATE POLICY bid_price_decisions_read ON public.bid_price_decisions FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS bid_price_decisions_append ON public.bid_price_decisions;
CREATE POLICY bid_price_decisions_append ON public.bid_price_decisions FOR INSERT TO authenticated
  WITH CHECK (recorded_by = (SELECT auth.uid()) AND recorded_at = now()
    AND EXISTS (SELECT 1 FROM public.price_book_versions p
      JOIN public.bids owner_bid ON owner_bid.id = p.bid_id
      WHERE owner_bid.bid_date_sent IS NOT DISTINCT FROM bid_price_decisions.previous_sent_on
      AND p.id = bid_price_decisions.pricing_id AND p.bid_id = bid_price_decisions.bid_id AND NOT p.is_robot
      AND p.bid_version_id IS NOT DISTINCT FROM bid_price_decisions.bid_version_id));
-- No update/delete grants or permissive policies. A correction is another entry.
SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
