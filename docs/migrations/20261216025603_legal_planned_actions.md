# Office follow-up on planned legal steps

**Applied**: the drift check CI ran on 2026-12-16 at 22:36 UTC found it in the ledger, with 1634 local files and 1634 remote versions.

Three nullable columns on legal_matter_entries keep owner, date kind and lead days outside shared meta. No backfill, new tables, external delivery or changes to the firm projection. The existing six-argument plan writes keep their signatures. legal_action_save validates an open matter and an eligible owner and writes the plan and its settings atomically. legal_action_feed defaults to a counts-only view of reminders for the caller and unassigned work. Full mode includes authorized open plans, even those outside Collections. Both functions restrict person matters to developers. A disabled owner falls back to unassigned.

The calendar uses app_today(). An open list refreshes when focused, after changes and every minute while visible. A missed refresh cannot permanently skip a reminder. The SQL test in supabase/tests/legal_actions/isolated.sql uses an empty throwaway PostgreSQL database, synthetic roles, real plan RPCs and a rollback. Run it only against an isolated empty cluster.
