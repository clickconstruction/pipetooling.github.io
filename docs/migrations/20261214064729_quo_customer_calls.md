# Customer call review and history

**Applied**: the drift check CI ran on 2026-12-16 at 22:36 UTC found it in the ledger, with 1634 local files and 1634 remote versions.

This migration preserves the existing message and task tables. It changes log_call to keep promises without settling any task. Older deployments can still call call_tasks_close_by_call, which returns zero. Only a deliberate selection through call_task_done closes an existing task.

A trigger on incoming provider calls adds a callback on a new missed call or voicemail. Each contact, job and mailbox shares one open callback through the existing partial unique index. The trigger ignores historical imports and the transition from missed call to voicemail. There is no retrospective task backfill.

The owner and developers search retained call records through quo_call_log. It checks the current database role and runs under the user's row policies. The list orders by timestamp and ID, returns up to 51 rows and omits recordings, transcript, private notes and message body. Missing employee attribution stays unknown. The date range uses calendar boundaries supplied in company time.

quo_attention reads the office queue, recent failed deliveries and optional seven day activity. An identical later delivery on the same thread, number, mailbox and job removes a failure from the notice. The failed message stays in history. An automatic reply never settles a task.

quo_field_callback checks the signed-in technician's job assignment. The server obtains the customer from the job. The office sees the request in the team queue. A field user sees only the status. Training accounts, archived users and twins cannot request a callback.

Apply the migration after merge and before rolling out the app. Redeploy quo-webhook to remove its legacy close request. Regenerate both database type outputs from the migrated schema. Verify access with separate accounts, including sample, archived and twin users. For rollback, keep the compatibility function and the explicit task behavior. Removing the trigger stops new automatic tasks without erasing existing commitments.
