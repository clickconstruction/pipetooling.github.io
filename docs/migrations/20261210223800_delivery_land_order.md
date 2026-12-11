# 20261210223800_delivery_land_order.sql (2026-12-10, v2.9699)

An arrived order's parts land in the job's Unsorted place ([v2.9699](../recent-features/v2.9699.md), punch list #502, the owner's call 502-U1).

**Applied 2026-12-10 at 23:29 UTC** with `supabase db push` from the linked clone, under the hand-off's push lock. The ledger then read 1602 local files and 1602 remote versions, with no row apart.

## Why

**All of it is here** kept the hour and the place and marked the order's lines delivered. The parts themselves reached the job's ledger only when the office typed them in from the bill. The owner's call of 2026-12-10: land them at the press, but only where the app can know what came. That is a load whose lines carry one typed order number, where the number is the name of exactly one Materials purchase order. Any other load lands nothing, and the office lands it from the bill as before.

A helper reads neither the order log nor the purchase orders by their own row policies, so the landing is a function that runs as its owner, behind the same gate as the press.

## What it adds

- **Four columns on `delivery_arrivals`**, all empty until a landing: `landed_at`, `landed_order_id` (the purchase order, set to null if it is deleted), `landed_order` (its name as it stood) and `landed_lines` (how many ledger rows it wrote). An index on `(job_id, landed_order_id)` where an order landed.
- **`delivery_arrivals.office_told_at`**, for the card's other call (502-P4): when the office was pushed that a load came short. Nothing writes it yet. The sender will claim it before its push, so a press sent twice tells the office once.
- **`delivery_land_order(p_arrival_id uuid) RETURNS jsonb`**, granted to signed-in people. It answers `{ landed, order, why }`.
  - Who: the person who pressed, who must still pass `delivery_can_touch_job`. A training account, a digital twin and an archived account are refused in words, as on the press.
  - What lands: an arrival of source `order` with the answer `all`. Its lines' typed numbers are read as the loads are grouped (`lower(btrim(po_ref))`), and the one number must equal `lower(btrim(purchase_orders.name))` on exactly one order.
  - The rows: one `job_material_movements` row a part of the order, reason `delivered`, into the job's live `job_containers` row of kind `unsorted` (made on first use, as the app makes it), with the part, its name and maker from `material_parts`, the quantity rounded to a whole number from 1 to 100000, the order's name as `source`, and the person and their name from the arrival.
  - Once: an arrival that landed answers what it landed and writes nothing. A purchase order lands once on a job, so a second load under the same number answers `already`.
  - When nothing lands, `why` says it: `no_number` (no one typed number, or a wait, or **Some is missing**), `no_match`, `many`, `empty` (the order has no parts), `already`, or `no_place` (a box a person named Unsorted holds the name).

## Notes

- A definer runs as its owner, so the ledger's stamp trigger (`on_site_stamp_movement`) writes no name on these rows. The function writes `by_user_id` and `by_name` itself.
- No new table, so no fence calls. `delivery_arrivals` keeps its policies: nobody but a dev writes it directly, so the landed columns are written by the function alone.
- Since [v2.9700](../recent-features/v2.9700.md) the arrival sheet calls the function after **All of it is here** is kept on an order's load (`deliveryArrivalIo.land`).
- The bed `supabase/tests/delivery_arrivals/20_scenario.sql` holds it in section 5b, under a savepoint (`npm run test:pg:delivery-arrivals`).

## Rollback

`DROP FUNCTION public.delivery_land_order(uuid);` and drop the five columns and the index. Rows already landed stay on the ledger as ordinary Delivered rows.
