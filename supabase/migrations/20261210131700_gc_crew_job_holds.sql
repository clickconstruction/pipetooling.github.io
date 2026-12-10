SET lock_timeout = '3s';

-- Punch list #507, PR 3b: what an unsigned change order holds, for our own crew's job.
--
-- A GC trade we do ourselves is linked to its Pipeline job (`gc_trade_packages.job_ledger_id`, 20261010063000). An
-- unsigned change order may hold that trade's scope lines (`gc_change_order_holds`, 20261210062159). The crew on the
-- job reads no `gc_*` table: every one opens to `gc_office_team()` alone. So the Job Mode card could not say that
-- work on the job waits on a signature.
--
-- This function answers that one fact for the jobs asked about, and nothing else: whose move it is (`draft` is ours
-- to send, `sent` waits on the customer) and the change order's own description, the added work. Never a price, a
-- cost, a number, a day or a name. It answers only for a job the caller may read, by the house's own rule for a
-- job's activity without its money: `can_read_job_activity(job, false)`, which lets in the job's master, its team,
-- the office and a primary among the job's people.
--
-- The function is SECURITY DEFINER, so no restrictive row policy runs inside it. It says the two seals itself, as
-- `gc_bench_holds` does: an archived caller reads no row (`caller_is_archived()`; the job rule's master and team legs
-- read no `archived_at`), and a digital twin reads no row (`is_digital_twin()`; a twin is an estimator, and the job
-- rule's office leg would open every job to it). A training account may read it: it writes nothing.
--
-- It creates no table, so the four fences have nothing to add. It is additive and can run again as written.

CREATE OR REPLACE FUNCTION public.gc_crew_job_holds(p_job_ids uuid[])
RETURNS TABLE (job_id uuid, status text, description text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT DISTINCT ON (k.job_ledger_id, co.number, co.id)
         k.job_ledger_id AS job_id,
         co.status::text AS status,
         COALESCE(co.description, '') AS description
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
$fn$;

REVOKE ALL ON FUNCTION public.gc_crew_job_holds(uuid[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.gc_crew_job_holds(uuid[]) FROM anon;
GRANT EXECUTE ON FUNCTION public.gc_crew_job_holds(uuid[]) TO authenticated;

COMMENT ON FUNCTION public.gc_crew_job_holds(uuid[]) IS 'Punch list #507, PR 3b (v2.9678): for each job asked about that the caller may read (can_read_job_activity(job, false)), the unsigned change orders that hold a scope line of the GC trade linked to that job and that the office has not let start: status (draft or sent) and description only. No price, cost, number, day or name. A digital twin and an archived caller read no row.';
