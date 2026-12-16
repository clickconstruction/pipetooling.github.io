# 20261214040835_astra_request_rounds.sql (2026-12-13, v2.9742)

Request-only plumbing pilot. Adds the dedicated seat flag, private runs table and permission checks. The assigned estimator calls astra_bid on an eligible ZZ Test bid set Beside me. The service calls astra_round for a leased turn. Stop or revoke fences active saves.

Apply from main before 20261214051910_astra_fleet.sql. Follow [operator setup](../../scripts/astra/README.md). Keep the seat unprovisioned until twin-login, drive-intake, plan-fetch, twin-mcp and the client are deployed together. To stop, pause rounds, revoke the dedicated key and cancel outstanding requests. Keep the credential protections in place.
