# 20261230164118_legal_desk_monitor.sql (2026-12-30, v2.9945)

Apply via linked db push on main. Deploy legal-mail-watch and dev-mcp. The existing cron secret and project URL are read from vault. Cron posts only when an approved watch is due. No customer jobs, source grants, watches or archive items are created by deploying this migration.
Five private RLS tables store watches, candidates, links, original manifests and working-list exclusions. No direct grants. legal_desk_operations rechecks caller, grants, owner, plan and state. legal_mail_worker only accepts service calls with the current lease. Source withdrawal stops scanning. Private search filters excluded items only for working-list queries and always returns filed exhibits. Pause watches or unschedule the cron on an operational issue. Roll forward without dropping history.
Test via scripts/tests/matterArchive/run.sh with synthetic fixtures.
