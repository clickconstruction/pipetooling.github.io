# 20261215115031_uploaded_photos_time_source.sql (2026-12-15, v2.9794)

[Documents → Photos](../recent-features/v2.9794.md) needs to filter by the origin of the time before limiting a page. This migration requires [20261211062600](20261211062600_photo_taken_at_from.md).

## What changes

Append `taken_at_from text` to the 30 columns of the 20261122063000 `uploaded_photos` view. Saved reports and added job photos pass through the stored value. Other sources return null. Only `upload` qualifies. A camera time (`file`) and unknown older values stay out.

`CREATE OR REPLACE VIEW` retains the existing grants. The view keeps `security_invoker = true`, all joins and row conditions. No table, policy or row changes. The bid photos SQL tests replay the upgrade and check reader visibility.

## Rollback

Revert the client filter and leave the additive column unused. PostgreSQL cannot shorten a view with CREATE OR REPLACE.
