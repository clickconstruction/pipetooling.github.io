# 20261230191428_legal_discovery_questions.sql (2026-12-30, v2.9951)

An office-only question belongs to a single account matter. The private table has RLS and denies direct client grants. The read RPC checks the planned-step roster. The office can ask, assign and record a response. Only the developer question writer sets AI origin. Writes require an active account and a writable login. Assignment and response compare revisions. No payment, event, firm portal, notice or packet changes.

Apply on main before deploying dev-mcp 0.153.0. Test in an empty local PostgreSQL database with `psql -X -v ON_ERROR_STOP=1 -f supabase/tests/legal_actions/isolated.sql`. Keep existing answers if rolling the client back.
