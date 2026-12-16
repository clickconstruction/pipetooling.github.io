SET lock_timeout = '3s';

-- The day the firm began counting pay (punch list #467, step 1): one app_settings row.
--
-- Settle up (People → Offsets) and the Payroll ledger count approved hours that sit on no pay report as
-- money still owed, for all time. The firm began counting on one day, so hours before it are not owed and
-- were paid outside the app. Until this row the app could not be told that day, and a person with hours
-- before it read thousands too high.
--
--   app_settings.pay_counting_start: value_text is the day as YYYY-MM-DD, or NULL / empty for "count
--   everything", which is how the app reads today. The row is inserted empty: nothing changes until a
--   person sets the day on the page. The day sets aside hours only, never a charge or a payment.
--
-- Read by every signed-in role through the table's existing SELECT. Written by a dev (who already manages
-- every app_settings row) and by the controller through this key-scoped UPDATE policy, the way the bill
-- day's cut-off is (20261012140000). An UPDATE and no INSERT: the row exists from this migration.
--
-- Additive, idempotent. No table is created, so no fence is owed.
-- docs/migrations/20261201231000_pay_counting_start.md.

INSERT INTO public.app_settings (key, value_text)
VALUES ('pay_counting_start', NULL)
ON CONFLICT (key) DO NOTHING;

DROP POLICY IF EXISTS "dev_or_controller_update_pay_counting_start" ON public.app_settings;
CREATE POLICY "dev_or_controller_update_pay_counting_start"
  ON public.app_settings
  FOR UPDATE
  TO authenticated
  USING (key = 'pay_counting_start' AND (public.is_dev() OR public.is_controller()))
  WITH CHECK (key = 'pay_counting_start' AND (public.is_dev() OR public.is_controller()));
