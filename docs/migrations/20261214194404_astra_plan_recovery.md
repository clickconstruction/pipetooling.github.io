# One recovery attempt for automatic plan holds

**Applied**: the drift check CI ran on 2026-12-16 at 22:36 UTC found it in the ledger, with 1634 local files and 1634 remote versions.

Deploy the updated Mac checker from scripts/astra first, with both Poppler tools. Apply after merge. No signature, grant, table or Edge Function changes. Two existing internal functions recheck the same ready criteria under the run lock. Only a first automatic plan hold with no thread, result or answers becomes eligible after ten minutes. The previous attempt remains in the history. A second failure waits for a revision or a human request.

To pause recovery turn off Automatic Astra pickup. To remove the retry in a subsequent migration restore astra_ready_ids and astra_take_ready from the automatic pickup migration. Confirm both database scenarios using the disposable test scripts.
