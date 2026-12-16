SET lock_timeout = '3s';

-- Punch list #507, call 5 (507-m): a change order written for one of our own jobs says its hold to that job's crew.
--
-- gc_crew_job_holds (20261210131700) answers the Job Mode card what an unsigned change order holds on the job. It
-- read one road alone: a GC project's change order that holds a scope line of the trade linked to the job. A change
-- order written from the field, or by the office from Bids or Estimates, on one of our own jobs has no GC project and
-- no schedule bar. It is an estimates row of kind change_order that names its job (estimates.contract_job_id,
-- 20261208204800). The card said nothing of it, so a crew could build added work nobody had agreed to pay for.
--
-- This file restates the function by the same name, the same argument and the same three answers, so no reader
-- changes and the live client is safe on either side of the push. Its body is now two legs:
--
--   1. The GC leg, word for word as 20261210131700 wrote it.
--   2. The job's own leg: an estimates row where doc_kind is change_order, contract_job_id is a job asked about and
--      status is draft or sent. Signed (customer_accepted), declined and replaced (superseded) are other statuses, and
--      a deleted row is gone, so each of those lifts the hold with nothing to press. There is no Let it start here.
--
-- Which of them hold (the builder's picks 507-p and 507-q, and one more for the field's write-up):
--   a. One with a line that adds money: an element of line_items_snapshot whose amount is over zero. A credit alone,
--      every priced line under zero, holds nothing.
--   b. A write-up from the field that was handed to the office (field_write_up and sent_to_dispatch_at both set) and
--      that nobody has priced yet. The wizard saves every line at $0 (the ballpark is a $0 placeholder line), so
--      rule a alone would say nothing of it until the office priced it, and those are the days a crew might start.
--   A half-typed field draft (not handed over), and an office draft with no priced line, hold nothing.
--
-- The description. The field wizard writes "Job: …" and "Phone: …" paragraphs ahead of what the person typed, in
-- change_order_fields.description_of_change. The phone is the customer's. The function answers what the person
-- typed alone, as quickEstimateSplitChangeDescription (src/lib/quickEstimate.ts) reads it: paragraphs are split on a
-- blank line, a "Job: …" paragraph and the first "Phone: …" paragraph are left out, and the rest are joined by a
-- space. Never the raw field, never the title (a title may name a customer), never a line, a ballpark or a total.
--
-- The same four gates on the new leg as on the old: a signed-in caller, not a digital twin, not archived, and
-- can_read_job_activity(job, false), the house's rule for a job's activity without its money.
--
-- It creates no table, so the four fences have nothing to add. CREATE OR REPLACE keeps the owner and the grants;
-- they are said again so the file stands alone. It takes no lock on a table and can run again as written.

CREATE OR REPLACE FUNCTION public.gc_crew_job_holds(p_job_ids uuid[])
RETURNS TABLE (job_id uuid, status text, description text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT x.job_id, x.status, x.description
  FROM (
    -- 1. The GC leg: a GC change order that holds a scope line of the trade linked to the job.
    (
      SELECT DISTINCT ON (k.job_ledger_id, co.number, co.id)
             k.job_ledger_id AS job_id,
             co.status::text AS status,
             COALESCE(co.description, '') AS description,
             1 AS leg,
             co.number::bigint AS num,
             co.id AS id
      FROM public.gc_trade_packages k
      JOIN public.gc_scope_items s ON s.package_id = k.id
      JOIN public.gc_change_order_holds h ON h.scope_item_id = s.id
      JOIN public.gc_change_orders co ON co.id = h.change_order_id
      WHERE (SELECT auth.uid()) IS NOT NULL
        AND NOT public.is_digital_twin()
        AND NOT public.caller_is_archived()
        AND k.job_ledger_id = ANY (COALESCE(p_job_ids, ARRAY[]::uuid[]))
        AND co.status::text IN ('draft', 'sent')
        AND NOT EXISTS (SELECT 1 FROM public.gc_change_order_hold_lifts l WHERE l.change_order_id = co.id)
        AND public.can_read_job_activity(k.job_ledger_id, false)
      ORDER BY k.job_ledger_id, co.number, co.id
    )
    UNION ALL
    -- 2. The job's own leg: an unsigned change order that names the job.
    SELECT e.contract_job_id AS job_id,
           e.status::text AS status,
           COALESCE(d.said, '') AS description,
           2 AS leg,
           e.estimate_number::bigint AS num,
           e.id AS id
    FROM public.estimates e
    LEFT JOIN LATERAL (
      -- What the person typed, without the wizard's "Job: …" paragraph and its first "Phone: …" paragraph.
      SELECT string_agg(p.t, ' ' ORDER BY p.ord) AS said
      FROM (
        SELECT q.t,
               q.ord,
               row_number() OVER (PARTITION BY (q.t LIKE 'Phone: %' AND strpos(q.t, chr(10)) = 0) ORDER BY q.ord) AS nth
        FROM (
          SELECT btrim(u.part, E' \t\r\n') AS t, u.ord
          FROM unnest(string_to_array(COALESCE(e.change_order_fields ->> 'description_of_change', ''), E'\n\n'))
               WITH ORDINALITY AS u(part, ord)
        ) q
      ) p
      WHERE p.t <> ''
        AND NOT (p.t LIKE 'Job: %' AND strpos(p.t, chr(10)) = 0)
        AND NOT (p.t LIKE 'Phone: %' AND strpos(p.t, chr(10)) = 0 AND p.nth = 1)
    ) d ON true
    LEFT JOIN LATERAL (
      -- The lines' amounts, read without a cast that could fail: amount_cents when it is a number, else
      -- quantity times unit_price_cents when both are.
      SELECT COALESCE(bool_or(a.cents > 0), false) AS adds_money,
             COALESCE(bool_or(a.cents <> 0), false) AS priced
      FROM (
        SELECT CASE
                 WHEN jsonb_typeof(l.el -> 'amount_cents') = 'number' THEN (l.el ->> 'amount_cents')::numeric
                 WHEN jsonb_typeof(l.el -> 'quantity') = 'number' AND jsonb_typeof(l.el -> 'unit_price_cents') = 'number'
                   THEN (l.el ->> 'quantity')::numeric * (l.el ->> 'unit_price_cents')::numeric
                 ELSE 0
               END AS cents
        FROM jsonb_array_elements(
               CASE WHEN jsonb_typeof(e.line_items_snapshot) = 'array' THEN e.line_items_snapshot ELSE '[]'::jsonb END
             ) AS l(el)
        WHERE jsonb_typeof(l.el) = 'object'
      ) a
    ) m ON true
    WHERE (SELECT auth.uid()) IS NOT NULL
      AND NOT public.is_digital_twin()
      AND NOT public.caller_is_archived()
      AND e.doc_kind = 'change_order'
      AND e.contract_job_id = ANY (COALESCE(p_job_ids, ARRAY[]::uuid[]))
      AND e.status::text IN ('draft', 'sent')
      AND (
        m.adds_money
        OR (e.field_write_up IS NOT NULL AND e.sent_to_dispatch_at IS NOT NULL AND NOT m.priced)
      )
      AND public.can_read_job_activity(e.contract_job_id, false)
  ) x
  ORDER BY x.job_id, x.leg, x.num, x.id
$fn$;

REVOKE ALL ON FUNCTION public.gc_crew_job_holds(uuid[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.gc_crew_job_holds(uuid[]) FROM anon;
GRANT EXECUTE ON FUNCTION public.gc_crew_job_holds(uuid[]) TO authenticated;

COMMENT ON FUNCTION public.gc_crew_job_holds(uuid[]) IS 'Punch list #507 (v2.9678, and call 5 in v2.9723): for each job asked about that the caller may read (can_read_job_activity(job, false)), the unsigned change orders that hold work on it. Two legs: a GC change order that holds a scope line of the trade linked to the job and that the office has not let start, and an estimates row of kind change_order that names the job (contract_job_id), is a draft or sent, and either has a line that adds money or is a field write-up handed to the office and not priced yet. Status (draft or sent) and description only; the field wizard''s Job and Phone paragraphs are left out of the description. No price, cost, number, day or name. A digital twin and an archived caller read no row.';
