# 20261216062415_delivery_inventory_privacy.sql (2026-12-15, v2.9788)

**Applied**: the drift check CI ran on 2026-12-16 at 22:36 UTC found it in the ledger, with 1634 local files and 1634 remote versions.

Receiving a delivery and reading the purchase order have separate permissions.
The existing public `delivery_land_order(uuid)` now runs as the caller.
It returns exactly `landed`, `order` and `why`.
It looks up the name through current `purchase_orders` policies on success, replay, an earlier posting, an empty order or a blocked destination.
A missing or unreadable row yields a null name.

The authenticated caller reaches the writer through the public function.
Keep `app_private` outside the API schemas.
The private writer retains the [original checks, matching and transaction locks](20261214090343_delivery_inventory_recovery.md).
Only the internal result uses an order ID for the lookup.
The public signature and table shapes are unchanged.

## Existing rows and release

After merge an authorized operator applies the migration through the normal database push.
The client alone cannot remove stored names.
Schedule the cleanup between inventory postings if possible.
A short lock on arrival writes protects the cleanup, with a three second lock timeout.
The old posting wrote the same transaction time, recipient and truncated name into the receipt and each Delivered movement.
Use that combination before clearing the receipt label, even if a container changed jobs.
A standalone invoice source or a movement without matching receipt evidence cannot be identified by label alone and is left alone.
The cleanup does not reconstruct names after removal.
Use a forward fix if needed and keep shared records free of order names.

A pending receipt keeps a nonempty `Delivery` marker and its fingerprint.
Completed receipts keep the order ID, time and count.
Shared movement sources say `Delivery`.
The matching helper remains closed to clients.
No linked schema generation or Edge deployment is required for a private function and unchanged public contract.

## Verification

Run `npm run test:pg:delivery-arrivals` on the disposable database.
The scenario creates rows using the prior migration, reapplies the cleanup twice and reads as an assigned master technician with zero readable orders.
It also checks office access, changes of ownership, retained eligibility and single posting across retries.
