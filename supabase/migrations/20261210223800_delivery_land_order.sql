SET lock_timeout = '3s';

-- ===============================================================================================================
-- A delivery lands in Unsorted (punch list #502, the owner's call 502-U1, 2026-12-10)
--
-- When a person on site says All of it is here on an ordered load, the parts of its purchase order land on the
-- job's ledger as Delivered rows in the job's Unsorted place, so the crew puts them away from there and the office
-- types nothing. It lands only where the app can know what came: the load's lines carry one typed order number, and
-- that number is the name of exactly one Materials purchase order. Any other load lands nothing, and the office
-- lands it from the bill as before.
--
--   delivery_arrivals.landed_at          when the arrival's order landed. Empty until then.
--   delivery_arrivals.landed_order_id    the purchase order that landed
--   delivery_arrivals.landed_order       its name as it stood
--   delivery_arrivals.landed_lines       how many ledger rows it made
--   delivery_land_order(uuid)            the landing, by the person who pressed. Answers { landed, order, why }.
--   delivery_arrivals.office_told_at     when the office was pushed that a load came short (call 502-P4). Written by
--                                        the sender's function alone, which claims it so the office is told once.
--
-- It lands once: an arrival that has landed answers what it landed, and a purchase order lands once on a job,
-- so two loads under one number never double the count.
--
-- A definer runs as its owner, so the ledger's stamp trigger writes no name on these rows (it stamps a direct
-- caller alone). The function writes the person and their name itself, from the arrival.
--
-- No new table. Idempotent: IF NOT EXISTS, OR REPLACE.
-- ===============================================================================================================

ALTER TABLE public.delivery_arrivals ADD COLUMN IF NOT EXISTS landed_at timestamptz;
ALTER TABLE public.delivery_arrivals ADD COLUMN IF NOT EXISTS landed_order_id uuid REFERENCES public.purchase_orders(id) ON DELETE SET NULL;
ALTER TABLE public.delivery_arrivals ADD COLUMN IF NOT EXISTS landed_order text;
ALTER TABLE public.delivery_arrivals ADD COLUMN IF NOT EXISTS landed_lines integer;
ALTER TABLE public.delivery_arrivals ADD COLUMN IF NOT EXISTS office_told_at timestamptz;
COMMENT ON COLUMN public.delivery_arrivals.office_told_at IS 'When the office was pushed that this load came short (#502, call 502-P4). The sender claims it before the push, so a press sent twice tells the office once. Empty on All of it is here.';
COMMENT ON COLUMN public.delivery_arrivals.landed_at IS 'When the arrival''s purchase order landed in the job''s Unsorted place (delivery_land_order). Empty for an arrival that landed nothing.';
COMMENT ON COLUMN public.delivery_arrivals.landed_order_id IS 'The Materials purchase order whose parts landed. A purchase order lands once on a job.';
COMMENT ON COLUMN public.delivery_arrivals.landed_order IS 'The landed purchase order''s name as it stood.';
COMMENT ON COLUMN public.delivery_arrivals.landed_lines IS 'How many Delivered rows the landing wrote on the job''s ledger.';

CREATE INDEX IF NOT EXISTS delivery_arrivals_landed_order_idx ON public.delivery_arrivals (job_id, landed_order_id) WHERE landed_order_id IS NOT NULL;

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

  -- The load's one typed number, read as the loads are grouped (delivery_loads_for_job).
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
COMMENT ON FUNCTION public.delivery_land_order(uuid) IS 'Deliveries by day (#502): lands an arrived order''s parts in the job''s Unsorted place as Delivered rows, where the load''s one typed order number names exactly one Materials purchase order. By the person who pressed All of it is here, once an arrival and once a purchase order a job. Answers { landed, order, why }: why is no_number, no_match, many, empty, already or no_place when nothing landed.';
REVOKE EXECUTE ON FUNCTION public.delivery_land_order(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delivery_land_order(uuid) TO authenticated;
