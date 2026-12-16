SET lock_timeout = '3s';

-- ===============================================================================================================
-- A load finds its purchase order by a pick (punch list #502, call 502-U2, 2026-12-11)
--
-- v2.9699 lands an arrived order's parts in Unsorted only where the number typed on the order log is the whole name
-- of exactly one Materials purchase order. The office types a supply house's own number there, which names no
-- purchase order, so such a load landed nothing. Now a line of the order log can carry the purchase order itself.
--
--   bid_procurement_items.purchase_order_id   the Materials purchase order picked on the line. Empty until picked,
--                                             and emptied if the order is deleted.
--   delivery_land_order(uuid)                 replaced. A picked order wins over a typed name (502-U2a). A load whose
--                                             lines carry two picked orders lands nothing, why `many` (502-U2b).
--                                             With no pick the typed number matches a name as before.
--
-- Lines group into a load as before, by typed number and day (502-U2c): delivery_loads_for_job is not touched.
-- The line's own row policies hold the pick, as they hold its number. No new table. Idempotent.
-- ===============================================================================================================

ALTER TABLE public.bid_procurement_items ADD COLUMN IF NOT EXISTS purchase_order_id uuid REFERENCES public.purchase_orders(id) ON DELETE SET NULL;
COMMENT ON COLUMN public.bid_procurement_items.purchase_order_id IS 'The Materials purchase order picked on this line of the order log (#502, call 502-U2). When the line''s load arrives whole, this order''s parts land in the job''s Unsorted place (delivery_land_order), whatever number is typed in po_ref. Empty until picked.';
CREATE INDEX IF NOT EXISTS bid_procurement_items_purchase_order_idx ON public.bid_procurement_items (purchase_order_id) WHERE purchase_order_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.delivery_land_order(p_arrival_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_uid uuid := auth.uid();
  v_a public.delivery_arrivals%ROWTYPE;
  v_numbers integer;
  v_unnumbered integer;
  v_po text;
  v_picks integer;
  v_pick uuid;
  v_matches integer;
  v_order_id uuid;
  v_order_name text;
  v_box uuid;
  v_lines integer;
BEGIN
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
    RETURN jsonb_build_object('landed', COALESCE(v_a.landed_lines, 0), 'order', v_a.landed_order, 'why', NULL);
  END IF;
  -- Only an order whose whole load is here lands. A wait names no order, and a short load is not all in.
  IF v_a.source <> 'order' OR v_a.answer <> 'all' THEN
    RETURN jsonb_build_object('landed', 0, 'order', NULL, 'why', 'no_number');
  END IF;

  -- A purchase order picked on the load's lines wins over any typed number. Two picked orders on one load land nothing.
  SELECT count(DISTINCT l.purchase_order_id), (array_agg(l.purchase_order_id) FILTER (WHERE l.purchase_order_id IS NOT NULL))[1]
  INTO v_picks, v_pick
  FROM public.bid_procurement_items l
  WHERE l.id = ANY (v_a.line_ids);
  IF v_picks > 1 THEN
    RETURN jsonb_build_object('landed', 0, 'order', NULL, 'why', 'many');
  END IF;

  IF v_picks = 1 THEN
    SELECT o.id, btrim(o.name, E' \t\n\r') INTO v_order_id, v_order_name
    FROM public.purchase_orders o
    WHERE o.id = v_pick;
  ELSE
    -- No pick: the load's one typed number, read as the loads are grouped (delivery_loads_for_job), is the name of
    -- exactly one purchase order.
    SELECT count(DISTINCT x.po), count(*) FILTER (WHERE x.po IS NULL), min(x.po)
    INTO v_numbers, v_unnumbered, v_po
    FROM (
      SELECT NULLIF(lower(btrim(l.po_ref, E' \t\n\r')), '') AS po
      FROM public.bid_procurement_items l
      WHERE l.id = ANY (v_a.line_ids)
    ) x;
    IF v_numbers <> 1 OR v_unnumbered > 0 THEN
      RETURN jsonb_build_object('landed', 0, 'order', NULL, 'why', 'no_number');
    END IF;

    SELECT count(*) INTO v_matches
    FROM public.purchase_orders o
    WHERE lower(btrim(o.name, E' \t\n\r')) = v_po;
    IF v_matches = 0 THEN
      RETURN jsonb_build_object('landed', 0, 'order', NULL, 'why', 'no_match');
    END IF;
    IF v_matches > 1 THEN
      RETURN jsonb_build_object('landed', 0, 'order', NULL, 'why', 'many');
    END IF;
    SELECT o.id, btrim(o.name, E' \t\n\r') INTO v_order_id, v_order_name
    FROM public.purchase_orders o
    WHERE lower(btrim(o.name, E' \t\n\r')) = v_po;
  END IF;

  -- The reference holds a picked order in place, so this is for a pick deleted under the read.
  IF v_order_id IS NULL THEN
    RETURN jsonb_build_object('landed', 0, 'order', NULL, 'why', 'no_match');
  END IF;

  -- A purchase order lands once on a job, whichever of its loads came first.
  IF EXISTS (
    SELECT 1 FROM public.delivery_arrivals b
    WHERE b.job_id = v_a.job_id AND b.landed_order_id = v_order_id AND b.id <> v_a.id
  ) THEN
    RETURN jsonb_build_object('landed', 0, 'order', v_order_name, 'why', 'already');
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.purchase_order_items i
    JOIN public.material_parts p ON p.id = i.part_id
    WHERE i.purchase_order_id = v_order_id AND btrim(COALESCE(p.name, '')) <> ''
  ) THEN
    RETURN jsonb_build_object('landed', 0, 'order', v_order_name, 'why', 'empty');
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
      RETURN jsonb_build_object('landed', 0, 'order', v_order_name, 'why', 'no_place');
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
         left(v_order_name, 120),
         v_uid,
         left(COALESCE(v_a.by_name, ''), 120),
         now()
  FROM public.purchase_order_items i
  JOIN public.material_parts p ON p.id = i.part_id
  WHERE i.purchase_order_id = v_order_id AND btrim(COALESCE(p.name, '')) <> ''
  ORDER BY i.sequence_order, i.id;
  GET DIAGNOSTICS v_lines = ROW_COUNT;

  UPDATE public.delivery_arrivals a
  SET landed_at = now(), landed_order_id = v_order_id, landed_order = left(v_order_name, 120), landed_lines = v_lines
  WHERE a.id = v_a.id;

  RETURN jsonb_build_object('landed', v_lines, 'order', v_order_name, 'why', NULL);
END
$fn$;
COMMENT ON FUNCTION public.delivery_land_order(uuid) IS 'Deliveries by day (#502): lands an arrived order''s parts in the job''s Unsorted place as Delivered rows, from the purchase order picked on the load''s lines (bid_procurement_items.purchase_order_id), else where the load''s one typed order number names exactly one Materials purchase order. By the person who pressed All of it is here, once an arrival and once a purchase order a job. Answers { landed, order, why }: why is no_number, no_match, many (two orders of the name, or two picked orders on the load), empty, already or no_place when nothing landed.';
REVOKE EXECUTE ON FUNCTION public.delivery_land_order(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delivery_land_order(uuid) TO authenticated;
