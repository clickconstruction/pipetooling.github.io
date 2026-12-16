# 20261215064336_lien_packet_review.sql (2026-12-15, v2.9776)

Push from main and deploy dev-mcp after the updated client is live.
The private lien_packet_reviews table retains the developer, evidence, change and approval inputs. It has no client grants.
The trigger protects notice-specific fields against stale saves and captures new approvals.
The dev_lien_packet_review RPC requires an active developer and a visible financial job. It locks the sources before recomputing the actor, request and state hash on apply.
Only an unsigned, unapproved draft with no proof can take a recipient change. The property path writes shared facts and leaves confirmation to the existing property guards.
No backfill, outbound calls, filing or changes to historical notices.
