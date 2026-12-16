SET lock_timeout = '3s';

-- #502. Job access does not imply purchase order access. Keep the existing nonempty retry
-- marker and fingerprint, but never copy a name into a row shared with the job.
CREATE OR REPLACE FUNCTION public.mark_arrival_inventory()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $fn$
DECLARE
  v_match jsonb;
BEGIN
  -- The arrival RPC runs as its owner. Direct developer inserts are not receipts from the phone.
  IF current_user <> 'authenticated' AND NEW.by_user = auth.uid()
      AND NEW.source = 'order' AND NEW.answer = 'all' AND NEW.landed_at IS NULL THEN
    v_match := public.materials_arrival_order(NEW.line_ids);
    NEW.inventory_stamp := v_match->>'stamp';
    IF NEW.inventory_stamp IS NOT NULL THEN
      NEW.pending_inventory := 'Delivery';
    END IF;
  END IF;
  RETURN NEW;
END
$fn$;
REVOKE EXECUTE ON FUNCTION public.mark_arrival_inventory() FROM PUBLIC, anon, authenticated;

-- Same guards, locks and posting transaction as 20261214090343. Only the API wrapper
-- resolves a name. Even the internal posting result contains no purchase order text.
CREATE OR REPLACE FUNCTION app_private.delivery_land_order_core(p_arrival_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_uid uuid := auth.uid();
  v_a public.delivery_arrivals%ROWTYPE;
  v_match jsonb;
  v_order_id uuid;
  v_box uuid;
  v_lines integer;
BEGIN
  IF COALESCE(current_setting('request.path', true), '') ~ '/delivery_land_order_core/?$' THEN
    RAISE EXCEPTION 'Post through delivery_land_order.' USING ERRCODE = '42501';
  END IF;
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to land a delivery.' USING ERRCODE = 'P0001';
  END IF;
  -- A definer passes the read-only blocks, the twin fence and the archived seal, so each is said here before the write.
  IF public.is_read_only() THEN
    RAISE EXCEPTION 'A training account cannot land a delivery.' USING ERRCODE = '42501';
  END IF;
  IF public.is_digital_twin() THEN
    RAISE EXCEPTION 'A digital twin cannot land a delivery.' USING ERRCODE = '42501';
  END IF;
  IF public.caller_is_archived() THEN
    RAISE EXCEPTION 'An archived account cannot land a delivery.' USING ERRCODE = '42501';
  END IF;
  IF p_arrival_id IS NULL THEN
    RAISE EXCEPTION 'Name the delivery that came.' USING ERRCODE = '22023';
  END IF;

  -- The arrival is locked, so the same press sent twice lands once.
  SELECT * INTO v_a FROM public.delivery_arrivals a WHERE a.id = p_arrival_id FOR UPDATE;
  IF NOT FOUND OR NOT public.delivery_can_touch_job(v_a.job_id) THEN
    RAISE EXCEPTION 'That delivery is not on a job of yours.' USING ERRCODE = '42501';
  END IF;
  IF v_a.by_user IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'The person who took the delivery in lands it.' USING ERRCODE = '42501';
  END IF;
  IF v_a.landed_at IS NOT NULL THEN
    RETURN jsonb_build_object('landed', COALESCE(v_a.landed_lines, 0), 'order_id', v_a.landed_order_id, 'why', NULL);
  END IF;
  -- Only an order whose whole load is here lands. A wait names no order, and a short load is not all in.
  IF v_a.source <> 'order' OR v_a.answer <> 'all' THEN
    RETURN jsonb_build_object('landed', 0, 'order_id', NULL, 'why', 'no_number');
  END IF;

  v_match := public.materials_arrival_order(v_a.line_ids);
  v_order_id := (v_match->>'id')::uuid;
  IF v_a.inventory_stamp IS NOT NULL AND (v_match->>'stamp') IS DISTINCT FROM v_a.inventory_stamp THEN
    UPDATE public.delivery_arrivals SET pending_inventory = NULL WHERE id = v_a.id;
    RETURN jsonb_build_object('landed', 0, 'order_id', NULL, 'why', 'changed');
  END IF;
  IF v_order_id IS NULL THEN
    RETURN jsonb_build_object('landed', 0, 'order_id', NULL, 'why', v_match->>'why');
  END IF;

  -- Two arrivals have different row locks. Serialize per job + resolved PO before checking the ledger.
  PERFORM pg_advisory_xact_lock(hashtextextended('delivery:' || v_a.job_id::text || ':' || v_order_id::text, 0));

  -- A purchase order lands once on a job, whichever of its loads came first.
  IF EXISTS (
    SELECT 1 FROM public.delivery_arrivals b
    WHERE b.job_id = v_a.job_id AND b.landed_order_id = v_order_id AND b.id <> v_a.id
  ) THEN
    UPDATE public.delivery_arrivals SET pending_inventory = NULL WHERE id = v_a.id AND pending_inventory IS NOT NULL;
    RETURN jsonb_build_object('landed', 0, 'order_id', v_order_id, 'why', 'already');
  END IF;

  IF v_match->>'stamp' IS NULL THEN
    RETURN jsonb_build_object('landed', 0, 'order_id', v_order_id, 'why', 'empty');
  END IF;

  -- A missing response is not permission to stock a historical row, an office-handled load, or a closed request.
  IF v_a.pending_inventory IS NULL OR v_a.inventory_stamp IS NULL THEN
    RETURN jsonb_build_object('landed', 0, 'order_id', NULL, 'why', 'unconfirmed');
  END IF;

  -- The job's Unsorted place, made on first use as the app makes it (unsortedContainer).
  SELECT c.id INTO v_box
  FROM public.job_containers c
  WHERE c.job_id = v_a.job_id AND c.kind = 'unsorted' AND c.retired_at IS NULL
  ORDER BY c.created_at
  LIMIT 1;
  IF v_box IS NULL THEN
    INSERT INTO public.job_containers (job_id, label, kind, where_note, created_by)
    VALUES (v_a.job_id, 'Unsorted', 'unsorted', '', v_uid)
    ON CONFLICT (job_id, lower(TRIM(label))) WHERE retired_at IS NULL DO NOTHING
    RETURNING id INTO v_box;
    IF v_box IS NULL THEN
      SELECT c.id INTO v_box
      FROM public.job_containers c
      WHERE c.job_id = v_a.job_id AND c.kind = 'unsorted' AND c.retired_at IS NULL
      ORDER BY c.created_at
      LIMIT 1;
    END IF;
    -- A box a person named Unsorted holds the name, and it is not the app's own row.
    IF v_box IS NULL THEN
      RETURN jsonb_build_object('landed', 0, 'order_id', v_order_id, 'why', 'no_place');
    END IF;
  END IF;

  INSERT INTO public.job_material_movements
    (job_id, part_id, part_name, manufacturer, quantity, reason, from_container_id, to_container_id, note, source, by_user_id, by_name, at)
  SELECT v_a.job_id,
         p.id,
         left(btrim(p.name), 160),
         NULLIF(left(btrim(COALESCE(p.manufacturer, '')), 120), ''),
         LEAST(100000, GREATEST(1, round(i.quantity)::integer)),
         'delivered',
         NULL,
         v_box,
         '',
         'Delivery',
         v_uid,
         left(COALESCE(v_a.by_name, ''), 120),
         now()
  FROM public.purchase_order_items i
  JOIN public.material_parts p ON p.id = i.part_id
  WHERE i.purchase_order_id = v_order_id AND btrim(COALESCE(p.name, '')) <> ''
  ORDER BY i.sequence_order, i.id;
  GET DIAGNOSTICS v_lines = ROW_COUNT;
  -- Reject a concurrent order edit too. An exception rolls back every movement, leaving the arrival recoverable.
  IF v_lines = 0 OR public.materials_arrival_order(v_a.line_ids)->>'stamp' IS DISTINCT FROM v_match->>'stamp' THEN
    RAISE EXCEPTION 'This order changed. Check with the office before trying again.' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.delivery_arrivals a
  SET pending_inventory = NULL, landed_at = now(), landed_order_id = v_order_id, landed_order = NULL, landed_lines = v_lines
  WHERE a.id = v_a.id;

  RETURN jsonb_build_object('landed', v_lines, 'order_id', v_order_id, 'why', NULL);
END
$fn$;
REVOKE EXECUTE ON FUNCTION app_private.delivery_land_order_core(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION app_private.delivery_land_order_core(uuid) TO authenticated, service_role;

-- Read the current name under the caller's actual purchase_orders policies, on every
-- outcome including a replay. A missing or unreadable order leaves a JSON null.
CREATE OR REPLACE FUNCTION public.delivery_land_order(p_arrival_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $fn$
DECLARE
  v_result jsonb;
  v_name text;
BEGIN
  v_result := app_private.delivery_land_order_core(p_arrival_id);
  SELECT btrim(o.name, E' \t\n\r') INTO v_name
  FROM public.purchase_orders o
  WHERE o.id = (v_result->>'order_id')::uuid;
  RETURN jsonb_build_object('landed', v_result->'landed', 'order', v_name, 'why', v_result->'why');
END
$fn$;
REVOKE EXECUTE ON FUNCTION public.delivery_land_order(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delivery_land_order(uuid) TO authenticated;
COMMENT ON FUNCTION public.delivery_land_order(uuid) IS 'Post a whole delivery once per job and order. Returns {landed, order, why}. Only the current caller may read a visible order name, including on replay.';

-- Earlier versions used the same transaction timestamp, recipient and 120-character
-- label for both rows. A container may since have moved to another job. Match the
-- original write before clearing its receipt, never a source by name alone.
DO $cleanup$
BEGIN
  LOCK TABLE public.delivery_arrivals IN SHARE ROW EXCLUSIVE MODE;
  UPDATE public.job_material_movements m
  SET source = 'Delivery'
  FROM public.delivery_arrivals a
  WHERE a.source = 'order' AND a.landed_at = m.at
    AND m.reason = 'delivered' AND m.source = a.landed_order
    AND m.by_user_id IS NOT DISTINCT FROM a.by_user
    AND m.source <> 'Delivery';

  UPDATE public.delivery_arrivals
  SET pending_inventory = CASE WHEN pending_inventory IS NOT NULL THEN 'Delivery' END,
      landed_order = NULL
  WHERE landed_order IS NOT NULL OR pending_inventory <> 'Delivery';
END
$cleanup$;
COMMENT ON COLUMN public.delivery_arrivals.pending_inventory IS 'Nonempty retry marker for a new whole delivery awaiting inventory. Never a purchase order name.';
COMMENT ON COLUMN public.delivery_arrivals.landed_order IS 'Legacy label, cleared for privacy. Read the order through purchase_orders under caller policies using landed_order_id.';
