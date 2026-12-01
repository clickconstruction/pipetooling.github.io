# 20261201231000_pay_counting_start.sql (2026-12-01, punch list #467 step 1)

**What it does**: one `app_settings` row for the day the firm began counting pay, so Settle up (People → Offsets) and the Payroll ledger can stop counting hours from before it as money owed.

- `app_settings.pay_counting_start`: `value_text` is the day as `YYYY-MM-DD`. `NULL` or empty means count everything, which is how the app reads today. The row is inserted empty and never overwritten by a re-run (`ON CONFLICT DO NOTHING`), so nothing changes until a person sets the day on the page.
- Policy `dev_or_controller_update_pay_counting_start`: a dev or the controller (`is_dev() OR is_controller()`) updates this one key. The table's existing SELECT lets every signed-in role read it. An UPDATE and no INSERT, because the row exists from this migration.

**Tables**: none created, so no fence is owed. **RLS**: one key-scoped UPDATE policy added, dropped and re-created on a re-run.

**Why a settings row and not a column**: the day is one fact about the firm's books, read by two screens and one printed paper. It sets aside hours only. A charge or a payment dated before it still counts.

**Apply**: `supabase db push` from a clean checkout of `main` after this merges, and before the client of step 2 merges. No client reads the row yet, so the order against the Pages deploy does not matter for this file.

**Check**: `select key, value_text from app_settings where key = 'pay_counting_start'` reads one row with an empty value; `select polname from pg_policies where tablename = 'app_settings' and polname = 'dev_or_controller_update_pay_counting_start'` reads one row.

**Applied** to prod 2026-12-01 with `bash scripts/db-push.sh` from a throwaway checkout of `main`: this file alone was pending and was applied, and the drift check read 1544 local files against 1544 remote versions. The row was read back the same day, present and empty.
