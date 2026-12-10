SET lock_timeout = '3s';

-- Punch list #507, PR 1a: a change order holds its work (to-dos/change-order-holds-its-work/README.md).
--
-- An RFI holds the scope lines it is about, and a submittal does the same. A change order that is not signed held
-- nothing, so a crew could build what nobody agreed to pay for. The owner's picks of 2026-12-08: an unsigned change
-- order holds the lines it changes, and the office may let the work start unsigned with a reason kept.
--
-- What this file makes:
--   1. gc_change_order_holds: the scope lines a change order holds, in gc_rfi_holds' shape.
--   2. gc_change_order_hold_lifts: one row for a change order the office let start unsigned, with the day, who, their
--      name that day and the reason.
--   3. gc_draft_change_order restated: a draft may carry `holds`, a list of this job's scope lines.
--   4. gc_set_change_order_holds(change order, lines): the ticks, changed while it is a draft or sent.
--   5. gc_let_change_order_start(change order, reason): the Let it start press.
--
-- What it does not do. No screen reads either table yet, and no client code calls the two new functions: that is
-- PR 1b. It changes no row of gc_change_orders and leaves gc_change_orders_keep_what_went alone. A hold is a row
-- beside the change order, so ticking a line on a sent change order changes nothing the customer was sent. The rows
-- stay once a change order is signed or declined: whether a hold still counts is read from the change order's status
-- and its lift, never from the rows going away.
--
-- Safe for the client already live: both tables are new, the live client sends no `holds`, and a draft with no
-- `holds` takes the path it took before. Two tables are made, so the four fence calls close the file. The new foreign
-- keys take a brief lock on gc_change_orders, gc_scope_items and users. Idempotent: IF NOT EXISTS, OR REPLACE, DROP
-- POLICY IF EXISTS.
-- Doc: docs/migrations/20261210062159_gc_change_order_holds.md.

-- ---------- 1. The lines a change order holds ----------

-- Keyed to the scope line, as an RFI's holds are (gc_rfi_holds), so the schedule can read both the same way.
CREATE TABLE IF NOT EXISTS public.gc_change_order_holds (
  change_order_id uuid NOT NULL REFERENCES public.gc_change_orders(id) ON DELETE CASCADE,
  scope_item_id uuid NOT NULL REFERENCES public.gc_scope_items(id) ON DELETE CASCADE,
  PRIMARY KEY (change_order_id, scope_item_id)
);

COMMENT ON TABLE public.gc_change_order_holds IS
  'GC mode (punch list #507): the scope lines a change order holds until the customer signs it, in gc_rfi_holds'' shape. A change order with no row here holds nothing (a credit, a paper change). The rows stay once it is signed or declined: a hold counts only while the change order is a draft or sent and has no row in gc_change_order_hold_lifts. Written by gc_draft_change_order and gc_set_change_order_holds. The money team writes; the office team reads.';

CREATE INDEX IF NOT EXISTS gc_change_order_holds_scope_item_idx ON public.gc_change_order_holds (scope_item_id);

-- ---------- 2. A change order the office let start unsigned ----------

-- One row a change order, kept apart from gc_schedule_moves: a move needs a bar's four dates and makes a schedule
-- version, and letting work start moves no bar. Who and their name that day are kept the way a move keeps them.
CREATE TABLE IF NOT EXISTS public.gc_change_order_hold_lifts (
  change_order_id uuid PRIMARY KEY REFERENCES public.gc_change_orders(id) ON DELETE CASCADE,
  -- The company's day of the press.
  lifted_on date NOT NULL DEFAULT public.app_today(),
  lifted_by uuid DEFAULT auth.uid() REFERENCES public.users(id) ON DELETE SET NULL,
  -- Who let it start, as the name read that day, so the record still reads once an account is gone.
  lifted_by_name text NOT NULL
    CONSTRAINT gc_change_order_hold_lifts_by_named CHECK (btrim(lifted_by_name) <> ''),
  reason text NOT NULL
    CONSTRAINT gc_change_order_hold_lifts_reason_said CHECK (btrim(reason) <> '')
);

COMMENT ON TABLE public.gc_change_order_hold_lifts IS
  'GC mode (punch list #507): one row for a change order whose held work the office let start before the customer signed: the company''s day, who, their name that day and the reason they gave. Written only by gc_let_change_order_start. It stays as it was written: nobody signed in updates or deletes a row, and a deleted change order takes its row with it. The money team writes; the office team reads.';

CREATE INDEX IF NOT EXISTS gc_change_order_hold_lifts_by_idx ON public.gc_change_order_hold_lifts (lifted_by) WHERE lifted_by IS NOT NULL;

-- ---------- 3. Who reads and writes them ----------

-- The money team writes both, as it writes gc_change_orders (20261009050000). The office team reads both, since a
-- hold carries no dollar and the schedule draws it for the whole office.
ALTER TABLE public.gc_change_order_holds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gc_change_order_hold_lifts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gc_change_order_holds_money ON public.gc_change_order_holds;
CREATE POLICY gc_change_order_holds_money ON public.gc_change_order_holds FOR ALL TO authenticated
  USING ((SELECT public.gc_money_team())) WITH CHECK ((SELECT public.gc_money_team()));
DROP POLICY IF EXISTS gc_change_order_holds_office_read ON public.gc_change_order_holds;
CREATE POLICY gc_change_order_holds_office_read ON public.gc_change_order_holds FOR SELECT TO authenticated
  USING ((SELECT public.gc_office_team()));

DROP POLICY IF EXISTS gc_change_order_hold_lifts_money ON public.gc_change_order_hold_lifts;
CREATE POLICY gc_change_order_hold_lifts_money ON public.gc_change_order_hold_lifts FOR ALL TO authenticated
  USING ((SELECT public.gc_money_team())) WITH CHECK ((SELECT public.gc_money_team()));
DROP POLICY IF EXISTS gc_change_order_hold_lifts_office_read ON public.gc_change_order_hold_lifts;
CREATE POLICY gc_change_order_hold_lifts_office_read ON public.gc_change_order_hold_lifts FOR SELECT TO authenticated
  USING ((SELECT public.gc_office_team()));

-- Nobody signed out reaches them, and a lift stays as it was written.
REVOKE ALL ON TABLE public.gc_change_order_holds, public.gc_change_order_hold_lifts FROM anon;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.gc_change_order_hold_lifts FROM authenticated;

-- ---------- 4. A draft may carry what it holds ----------

-- gc_draft_change_order as 20261008110000_gc_change_order_rpcs.sql left it, its only definition, with one addition
-- after the insert: p_draft's `holds`, a list of scope line ids. Absent, empty or not a list means none. Each must be
-- a scope line of this project, the check gc_add_rfi makes of an RFI's holds (20261010012000). Its security mode, its
-- search_path, its grants and its return value are as they were.
CREATE OR REPLACE FUNCTION public.gc_draft_change_order(p_project_id uuid, p_draft jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_stage text;
  v_lost date;
  v_description text := btrim(coalesce(p_draft ->> 'description', ''));
  v_reason text := p_draft ->> 'reason';
  v_package uuid;
  v_set uuid;
  v_cost numeric;
  v_price numeric;
  v_days integer;
  v_schedule text;
  v_number integer;
  v_id uuid;
  v_holds uuid[];
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in to draft a change order.';
  END IF;
  SELECT stage, lost_on INTO v_stage, v_lost FROM public.gc_projects WHERE project_id = p_project_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That GC project is not there.';
  END IF;
  IF v_stage = 'bidding' OR v_lost IS NOT NULL THEN
    RAISE EXCEPTION 'A change order is for a job we won. Change our number while we bid.';
  END IF;
  IF v_description = '' THEN
    RAISE EXCEPTION 'Say what is changing.';
  END IF;
  IF v_reason IS NULL OR v_reason NOT IN ('owner', 'field', 'plans') THEN
    RAISE EXCEPTION 'Pick why it changed: the customer asked, a field condition, or a plan revision.';
  END IF;
  BEGIN
    v_cost := round((p_draft ->> 'cost')::numeric);
    v_price := round((p_draft ->> 'price')::numeric);
    v_days := coalesce(round((p_draft ->> 'days')::numeric)::integer, 0);
    v_package := nullif(p_draft ->> 'packageId', '')::uuid;
    v_set := nullif(p_draft ->> 'planSetId', '')::uuid;
  EXCEPTION WHEN others THEN
    RAISE EXCEPTION 'The cost, the price and the days must be numbers.';
  END;
  IF v_cost IS NULL OR v_cost = 0 THEN
    RAISE EXCEPTION 'Type what it costs us. A credit is a cost below zero.';
  END IF;
  IF v_price IS NULL THEN
    RAISE EXCEPTION 'Type what it adds to their price.';
  END IF;
  IF v_days < 0 THEN
    RAISE EXCEPTION 'The days it adds cannot be below zero.';
  END IF;
  IF v_package IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.gc_trade_packages WHERE id = v_package AND project_id = p_project_id) THEN
    RAISE EXCEPTION 'That trade is not on this project.';
  END IF;
  IF v_set IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.gc_plan_sets WHERE id = v_set AND project_id = p_project_id) THEN
    RAISE EXCEPTION 'That set of plans is not this project''s.';
  END IF;
  v_schedule := btrim(coalesce(p_draft ->> 'schedule', ''));
  IF v_schedule = '' THEN
    v_schedule := CASE WHEN v_days > 0 THEN '+' || v_days || CASE WHEN v_days = 1 THEN ' day' ELSE ' days' END ELSE 'none' END;
  END IF;
  SELECT coalesce(max(number), 0) + 1 INTO v_number FROM public.gc_change_orders WHERE project_id = p_project_id;
  INSERT INTO public.gc_change_orders (project_id, number, description, reason, schedule_words, package_id, cost, price, days, plan_set_id)
  VALUES (p_project_id, v_number, v_description, v_reason, v_schedule, v_package, v_cost, v_price, v_days, v_set)
  RETURNING id INTO v_id;
  -- The work it holds until the customer signs (punch list #507): this job's scope lines, each once.
  IF jsonb_typeof(p_draft -> 'holds') = 'array' THEN
    BEGIN
      v_holds := ARRAY(
        SELECT DISTINCT btrim(h)::uuid
        FROM jsonb_array_elements_text(p_draft -> 'holds') h
        WHERE btrim(h) <> ''
      );
    EXCEPTION WHEN invalid_text_representation THEN
      RAISE EXCEPTION 'A change order holds only this job''s work.';
    END;
    IF EXISTS (
      SELECT 1 FROM unnest(v_holds) h(id)
      WHERE NOT EXISTS (
        SELECT 1 FROM public.gc_scope_items i JOIN public.gc_trade_packages k ON k.id = i.package_id
        WHERE i.id = h.id AND k.project_id = p_project_id
      )
    ) THEN
      RAISE EXCEPTION 'A change order holds only this job''s work.';
    END IF;
    INSERT INTO public.gc_change_order_holds (change_order_id, scope_item_id)
    SELECT v_id, h FROM unnest(v_holds) h;
  END IF;
  RETURN v_id;
END;
$$;

COMMENT ON FUNCTION public.gc_draft_change_order(uuid, jsonb) IS
  'GC mode (O3; punch list #507): drafts a change order to the customer on a GC project we won, with the next number, from the prototype''s draftChangeOrder shape. Its `holds`, when given, are this job''s scope lines it holds until signed (gc_change_order_holds). SECURITY INVOKER.';

-- ---------- 5. The ticks, changed while it is a draft or sent ----------

-- Replaces the change order's held lines with the set given: the ones left out go, the missing ones come. An empty
-- or missing list clears them. Not once it is signed or declined: a signed one's work is free and a declined one's
-- hold has lifted, and the rows stay as the record of what it held.
CREATE OR REPLACE FUNCTION public.gc_set_change_order_holds(p_change_order_id uuid, p_lines uuid[])
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v record;
  v_lines uuid[] := ARRAY(SELECT DISTINCT l FROM unnest(coalesce(p_lines, '{}'::uuid[])) l WHERE l IS NOT NULL);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in to say what a change order holds.' USING ERRCODE = 'P0001';
  END IF;
  -- The tables' read-only blocks and the twin fence refuse the write too; this says it in words first.
  IF public.is_read_only() THEN
    RAISE EXCEPTION 'A training account cannot say what a change order holds.' USING ERRCODE = '42501';
  END IF;
  IF public.is_digital_twin() THEN
    RAISE EXCEPTION 'A digital twin cannot say what a change order holds.' USING ERRCODE = '42501';
  END IF;
  IF NOT public.gc_money_team() THEN
    RAISE EXCEPTION 'Only the money team says what a change order holds.' USING ERRCODE = '42501';
  END IF;
  SELECT c.project_id, c.number, c.status INTO v FROM public.gc_change_orders c WHERE c.id = p_change_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That change order is not there.' USING ERRCODE = 'P0001';
  END IF;
  IF v.status = 'signed' THEN
    RAISE EXCEPTION 'Change order % is signed, so it holds no work now. The lines it held stay on its record.', v.number USING ERRCODE = 'P0001';
  END IF;
  IF v.status = 'declined' THEN
    RAISE EXCEPTION 'Change order % was declined, so it holds no work now. The lines it held stay on its record.', v.number USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (
    SELECT 1 FROM unnest(v_lines) h(id)
    WHERE NOT EXISTS (
      SELECT 1 FROM public.gc_scope_items i JOIN public.gc_trade_packages k ON k.id = i.package_id
      WHERE i.id = h.id AND k.project_id = v.project_id
    )
  ) THEN
    RAISE EXCEPTION 'A change order holds only this job''s work.' USING ERRCODE = 'P0001';
  END IF;
  DELETE FROM public.gc_change_order_holds
  WHERE change_order_id = p_change_order_id AND NOT (scope_item_id = ANY (v_lines));
  INSERT INTO public.gc_change_order_holds (change_order_id, scope_item_id)
  SELECT p_change_order_id, h FROM unnest(v_lines) h
  ON CONFLICT (change_order_id, scope_item_id) DO NOTHING;
END;
$$;

-- ---------- 6. Let it start ----------

-- The office lets the held work start before the customer signs, and says why. One lift a change order: a second
-- press is refused in words, with the day and the name of the first, as a second send or a second answer is.
CREATE OR REPLACE FUNCTION public.gc_let_change_order_start(p_change_order_id uuid, p_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v record;
  v_lift record;
  v_reason text := btrim(coalesce(p_reason, ''));
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in to let the work start.' USING ERRCODE = 'P0001';
  END IF;
  -- The table's read-only blocks and the twin fence refuse the write too; this says it in words first.
  IF public.is_read_only() THEN
    RAISE EXCEPTION 'A training account cannot let a change order''s work start.' USING ERRCODE = '42501';
  END IF;
  IF public.is_digital_twin() THEN
    RAISE EXCEPTION 'A digital twin cannot let a change order''s work start.' USING ERRCODE = '42501';
  END IF;
  IF NOT public.gc_money_team() THEN
    RAISE EXCEPTION 'Only the money team lets a change order''s work start before it is signed.' USING ERRCODE = '42501';
  END IF;
  IF v_reason = '' THEN
    RAISE EXCEPTION 'Say why the work may start before the customer signs.' USING ERRCODE = 'P0001';
  END IF;
  SELECT c.number, c.status INTO v FROM public.gc_change_orders c WHERE c.id = p_change_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That change order is not there.' USING ERRCODE = 'P0001';
  END IF;
  IF v.status = 'signed' THEN
    RAISE EXCEPTION 'Change order % is signed, so its work is free to start.', v.number USING ERRCODE = 'P0001';
  END IF;
  IF v.status = 'declined' THEN
    RAISE EXCEPTION 'Change order % was declined, so it holds no work.', v.number USING ERRCODE = 'P0001';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.gc_change_order_holds WHERE change_order_id = p_change_order_id) THEN
    RAISE EXCEPTION 'Change order % holds no work, so there is nothing to let start.', v.number USING ERRCODE = 'P0001';
  END IF;
  SELECT l.lifted_on, l.lifted_by_name INTO v_lift FROM public.gc_change_order_hold_lifts l WHERE l.change_order_id = p_change_order_id;
  IF FOUND THEN
    RAISE EXCEPTION 'Change order % was let start already, on % by %.', v.number, to_char(v_lift.lifted_on, 'Mon FMDD'), v_lift.lifted_by_name USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.gc_change_order_hold_lifts (change_order_id, lifted_on, lifted_by, lifted_by_name, reason)
  VALUES (
    p_change_order_id, public.app_today(), auth.uid(),
    coalesce((SELECT nullif(btrim(u.name), '') FROM public.users u WHERE u.id = auth.uid()), 'The office'),
    v_reason
  );
END;
$$;

COMMENT ON FUNCTION public.gc_set_change_order_holds(uuid, uuid[]) IS
  'GC mode (punch list #507): replaces the scope lines a change order holds with the set given, each a line of its own job; an empty set clears them. While it is a draft or sent; refused in words once it is signed or declined, and for anyone off the money team. SECURITY INVOKER: the money team''s policy decides.';
COMMENT ON FUNCTION public.gc_let_change_order_start(uuid, text) IS
  'GC mode (punch list #507): the office lets a change order''s held work start before the customer signs, keeping the day, who, their name and the reason (gc_change_order_hold_lifts). A draft or sent change order that holds a line, once; refused in words for a blank reason, a second press, one that holds nothing, one signed or declined, and anyone off the money team. SECURITY INVOKER: the money team''s policy decides.';

REVOKE ALL ON FUNCTION public.gc_set_change_order_holds(uuid, uuid[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.gc_set_change_order_holds(uuid, uuid[]) FROM anon;
GRANT EXECUTE ON FUNCTION public.gc_set_change_order_holds(uuid, uuid[]) TO authenticated;

REVOKE ALL ON FUNCTION public.gc_let_change_order_start(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.gc_let_change_order_start(uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.gc_let_change_order_start(uuid, text) TO authenticated;

-- House rules for every CREATE TABLE: the training-mode blocks, the digital-twin fence and the archived seal.
SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
