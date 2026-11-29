SET lock_timeout = '3s';

-- v2.8850 — An estimator reads What we buy (punch list #298, call 7; docs/migrations/20261129050800_estimator_reads_bill_lines.md).
--
-- Materials → What we buy, Price over time and What to stock read one view, supply_purchase_lines, which is an invoker
-- over supply_papers and supply_paper_lines. Both tables were read by the office alone (is_office_staff: a dev, a
-- master, an assistant, a controller), with a second policy that lets the parts book roles read a quote or a bid. So
-- an estimator, who prices the next job from what the last one cost, read no bill's line. The owner's call 7 was
-- answered on 2026-11-25: estimators too.
--
-- Two read policies, one a table, and nothing else:
--
--   1. supply_papers: an estimator who is not a digital twin reads a paper whose kind is invoice or credit.
--   2. supply_paper_lines: the same estimator reads the lines of those papers.
--
-- What stays closed to an estimator, as before: a ship ticket, an acknowledgement and a statement; the bills' own rows
-- (supply_house_invoices: what is owed, what is paid, the PO text); which job a bill is on
-- (supply_house_invoice_job_allocations); the PO Generator's ledger; the sweep's holds and reads. So the estimator's
-- page has the house and the months to filter by and no job, and the client leaves the job's filter and column off
-- when it reads no bill's jobs. A digital twin carries the estimator's role and reads none of this: the rule the
-- outside papers' read keeps (20261120080000_estimator_reads_outside_papers.sql). An archived account is closed by
-- the fence already on both tables. No write policy changes: the service role writes these tables, and
-- supply_paper_save keeps its own office gate.
--
-- No table is made, so there is no fence to call. Policies only: CREATE POLICY takes an ACCESS EXCLUSIVE lock on its
-- table for an instant and reads no row. Every statement is safe to run twice. A client on either side of the Pages
-- deploy is unharmed: before this push an estimator's read answers no row and the page says it has no bill lines.

DROP POLICY IF EXISTS supply_papers_estimator_purchase_read ON public.supply_papers;
CREATE POLICY supply_papers_estimator_purchase_read ON public.supply_papers
  FOR SELECT TO authenticated
  USING (
    kind IN ('invoice', 'credit')
    AND (SELECT public.is_estimator())
    AND NOT (SELECT public.is_digital_twin())
  );

COMMENT ON POLICY supply_papers_estimator_purchase_read ON public.supply_papers IS
  'Punch list #298, call 7 (v2.8850): an estimator who is not a digital twin reads a supply house paper that is a bill or a credit, so What we buy draws for them. No ship ticket, acknowledgement or statement, and no write.';

DROP POLICY IF EXISTS supply_paper_lines_estimator_purchase_read ON public.supply_paper_lines;
CREATE POLICY supply_paper_lines_estimator_purchase_read ON public.supply_paper_lines
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_estimator())
    AND NOT (SELECT public.is_digital_twin())
    AND EXISTS (
      SELECT 1 FROM public.supply_papers p
      WHERE p.id = supply_paper_lines.paper_id AND p.kind IN ('invoice', 'credit')
    )
  );

COMMENT ON POLICY supply_paper_lines_estimator_purchase_read ON public.supply_paper_lines IS
  'Punch list #298, call 7 (v2.8850): an estimator who is not a digital twin reads the lines of a supply house bill or credit, so What we buy draws for them. The paper is read under the estimator''s own policy on supply_papers.';
