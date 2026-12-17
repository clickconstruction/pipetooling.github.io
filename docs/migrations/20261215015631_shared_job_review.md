# Shared job review

**Applied**: the drift check CI ran on 2026-12-16 at 22:36 UTC found it in the ledger, with 1634 local files and 1634 remote versions.

An office entry can include one reviewed source or withdraw an earlier source by ID.
The existing job and office policies still apply to the append-only history.
Only the service role can use job_review_memory.
Each checkpoint is scoped to the signed-in reader, job and operation.
Concurrent updates must match the original revision.
Search and comparison history expires after 180 days of inactivity.
An explicitly requested attachment text cache expires in seven days.
The reader ignores expired records immediately and an hourly task deletes them.
After merge, apply the migration before deploying dev-mcp and the client, then regenerate types and the MCP catalog.
Rolling back the client and server leaves the history intact.
