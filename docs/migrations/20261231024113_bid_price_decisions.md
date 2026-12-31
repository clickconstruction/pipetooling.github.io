# 20261231024113_bid_price_decisions.sql (2026-12-30, v2.9968)

Internal grid, target and strategy snapshots for a human price. Pricing roles can append entries for visible parent bids. The database sets the actor and time. The table has no client update or delete grant.
The same protections cover append-only private follow-up notes attached to an existing version submission or the recorded board amount and day.
Apply after merge. The client handles an unavailable strategy store independently of pricing and sending. No backfill or changes to prices, submissions or robot runs.
