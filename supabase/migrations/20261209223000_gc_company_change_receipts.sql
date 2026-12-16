SET lock_timeout = '3s';

-- A change reaches the job's people, PR 5: the trade's side (punch list #494, v2.9628). A trade company is not an
-- account, so job_change_receipts (v2.9604), whose rows are a person's, cannot say a company was told. This is the
-- company's own receipt: one row for a change and a company, written when Tell the trades has sent it, and stamped
-- once when the company presses We saw it in its portal. Two kinds: an owner's change order that was signed and sent
-- to its trade, and an RFI that was answered. A moved date keeps its own record (gc_schedule_move_tells) and its own
-- answer (gc_schedule_move_answers). One table, two verbs.

CREATE TABLE IF NOT EXISTS public.gc_company_change_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.gc_projects(project_id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.gc_companies(id) ON DELETE CASCADE,
  change_kind text NOT NULL,
  -- The change order's id or the RFI's id. No foreign key: one column names two tables.
  change_id uuid NOT NULL,
  told_on date NOT NULL,
  told_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  email_send_log_id uuid REFERENCES public.email_send_log(id) ON DELETE SET NULL,
  seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT gc_company_change_receipts_kind_known CHECK (change_kind IN ('change_order_signed', 'rfi_answered')),
  CONSTRAINT gc_company_change_receipts_once UNIQUE (change_kind, change_id, company_id)
);

COMMENT ON TABLE public.gc_company_change_receipts IS
  'GC mode (v2.9628, punch list #494 PR 5): a trade company told of a change on a job by Tell the trades, and when it pressed We saw it in its portal (seen_at). One per change and company. change_kind is change_order_signed (change_id is a gc_change_orders id) or rfi_answered (a gc_rfis id). Written by gc_record_change_tells and, for seen_at, by the service role''s gc_trade_saw_change.';

CREATE INDEX IF NOT EXISTS gc_company_change_receipts_project_idx ON public.gc_company_change_receipts (project_id);
CREATE INDEX IF NOT EXISTS gc_company_change_receipts_company_idx ON public.gc_company_change_receipts (company_id) WHERE seen_at IS NULL;

ALTER TABLE public.gc_company_change_receipts ENABLE ROW LEVEL SECURITY;

-- Tell the trades is the schedule's press, so the receipt opens with the schedule's team door: the GC office and the
-- job's project manager. A company reads its own rows through its portal's function, never through a policy.
DROP POLICY IF EXISTS gc_company_change_receipts_team ON public.gc_company_change_receipts;
CREATE POLICY gc_company_change_receipts_team ON public.gc_company_change_receipts FOR ALL TO authenticated
  USING (public.gc_on_schedule_team(project_id)) WITH CHECK (public.gc_on_schedule_team(project_id));

REVOKE ALL ON TABLE public.gc_company_change_receipts FROM anon;
-- A receipt is a record: the office adds one through its verb and never edits or removes one.
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.gc_company_change_receipts FROM authenticated;

-- The companies told of changes (Tell the trades): once gc-trade-email has sent a company its email, one row for each
-- change in it, with the send's log row. A row already there stays as it is, so a press again after a send that went
-- but was not recorded records it once. A change on another job, a change order not signed or not sent to that
-- company, or an RFI not answered is refused whole. Under the table's own policy. Returns how many rows it added.
CREATE OR REPLACE FUNCTION public.gc_record_change_tells(p_project_id uuid, p_company_id uuid, p_email_send_log_id uuid, p_tells jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_tell jsonb;
  v_kind text;
  v_id uuid;
  v_added integer := 0;
BEGIN
  IF jsonb_typeof(p_tells) IS DISTINCT FROM 'array' OR jsonb_array_length(p_tells) = 0 THEN
    RAISE EXCEPTION 'Nothing was told.' USING ERRCODE = 'P0001';
  END IF;
  FOR v_tell IN SELECT value FROM jsonb_array_elements(p_tells) LOOP
    v_kind := v_tell ->> 'kind';
    v_id := nullif(v_tell ->> 'changeId', '')::uuid;
    IF v_kind = 'change_order_signed' THEN
      IF NOT EXISTS (
        SELECT 1
          FROM public.gc_change_orders co
          JOIN public.gc_change_order_trade_sends ts ON ts.change_order_id = co.id
          JOIN public.gc_sows s ON s.id = ts.sow_id
         WHERE co.id = v_id AND co.project_id = p_project_id AND co.status = 'signed' AND s.company_id = p_company_id
      ) THEN
        RAISE EXCEPTION 'A change order in this tell is not signed and sent to that company. Reload and try again.' USING ERRCODE = 'P0001';
      END IF;
    ELSIF v_kind = 'rfi_answered' THEN
      IF NOT EXISTS (SELECT 1 FROM public.gc_rfis r WHERE r.id = v_id AND r.project_id = p_project_id AND r.answered_on IS NOT NULL) THEN
        RAISE EXCEPTION 'A question in this tell is not answered on this job. Reload and try again.' USING ERRCODE = 'P0001';
      END IF;
    ELSE
      RAISE EXCEPTION 'A change in this tell is of no kind this record keeps.' USING ERRCODE = 'P0001';
    END IF;
    INSERT INTO public.gc_company_change_receipts (project_id, company_id, change_kind, change_id, told_on, told_by, email_send_log_id)
    VALUES (p_project_id, p_company_id, v_kind, v_id, public.app_today(), (SELECT auth.uid()), p_email_send_log_id)
    ON CONFLICT (change_kind, change_id, company_id) DO NOTHING;
    IF FOUND THEN
      v_added := v_added + 1;
    END IF;
  END LOOP;
  RETURN v_added;
END;
$$;

-- We saw it, from the company's portal: the receipt of a change it was told of takes the time of the press, and the
-- first press stands. Its refusals are the portal's keys, each with its words as DETAIL. Service role only: the submit
-- function calls it once it has turned a link into its company.
CREATE OR REPLACE FUNCTION public.gc_trade_saw_change(p_company_id uuid, p_receipt_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_company uuid;
BEGIN
  SELECT company_id INTO v_company FROM public.gc_company_change_receipts WHERE id = p_receipt_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'notFound' USING ERRCODE = 'P0001', DETAIL = 'No change with that id.';
  END IF;
  IF v_company IS DISTINCT FROM p_company_id THEN
    RAISE EXCEPTION 'notYours' USING ERRCODE = 'P0001', DETAIL = 'That company was not told of that change.';
  END IF;
  UPDATE public.gc_company_change_receipts SET seen_at = now() WHERE id = p_receipt_id AND seen_at IS NULL;
END;
$$;

COMMENT ON FUNCTION public.gc_record_change_tells(uuid, uuid, uuid, jsonb) IS
  'GC mode (v2.9628, punch list #494 PR 5): the companies told of changes by Tell the trades, after gc-trade-email sent each its email. One row per change and company with the send''s log row; one already there stays. A change order not signed and sent to that company, an RFI not answered, or a change on another job is refused whole.';
COMMENT ON FUNCTION public.gc_trade_saw_change(uuid, uuid) IS
  'GC mode (v2.9628, punch list #494 PR 5): We saw it, from a company''s portal. Stamps the receipt''s seen_at once; the first press stands. Only a receipt of that company. Service role only.';

-- The office's record: signed-in users, the receipts' own policy deciding who.
REVOKE ALL ON FUNCTION public.gc_record_change_tells(uuid, uuid, uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gc_record_change_tells(uuid, uuid, uuid, jsonb) TO authenticated;
-- The trade's press: only the service role, the submit function after it has turned a link into its company.
REVOKE ALL ON FUNCTION public.gc_trade_saw_change(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gc_trade_saw_change(uuid, uuid) TO service_role;

SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
