# 20261213012632_delivery_order_pick.sql (2026-12-13, v2.9724)

A line of the order log can carry its Materials purchase order, and the landing reads it first ([v2.9724](../recent-features/v2.9724.md), punch list #502, call 502-U2).

**Applied 2026-12-13 at about 02:00 UTC** by card #507's `bash scripts/db-push.sh`, which pushed `20261213012423` and this file in stamp order under the hand-off's push slot. The ledger then read 1607 local files and 1607 remote versions, with no row apart.

## Why

[`20261210223800_delivery_land_order`](20261210223800_delivery_land_order.md) lands an arrived order's parts only where the number typed on the line is the whole name of exactly one Materials purchase order. The office types a supply house's own number there, so most loads landed nothing. Call 502-U2 lets the office pick the purchase order on the line.

## What it adds

- **`bid_procurement_items.purchase_order_id`**, a nullable reference to `purchase_orders`, set to null if the order is deleted. A partial index on it where it is set.
- **`delivery_land_order(p_arrival_id uuid)` replaced**, with the same argument, answer and grant.
  - A purchase order picked on the load's lines wins over any typed number.
  - Two different picked orders on one load land nothing, and `why` is `many`.
  - With no pick the load's one typed number must be the name of exactly one order, as before.
  - The rest is unchanged: who may land, the Delivered rows in Unsorted, once an arrival and once a purchase order a job.

## Notes

- `delivery_loads_for_job` is not touched. Lines still group into a load by typed number and day.
- No new table, so no fence calls. The line's four policies hold the new column as they hold `po_ref`.
- Additive and safe before or after the client: nothing live reads the column, and the function keeps its shape.
- The bed `supabase/tests/delivery_arrivals/20_scenario.sql` holds it at the foot of section 5b, and `scripts/pgtest-delivery-arrivals.sh` re-applies this file.

## Rollback

Put back `delivery_land_order` from `20261210223800_delivery_land_order.sql`, then `ALTER TABLE public.bid_procurement_items DROP COLUMN purchase_order_id;`. Rows already landed stay on the ledger as ordinary Delivered rows.
