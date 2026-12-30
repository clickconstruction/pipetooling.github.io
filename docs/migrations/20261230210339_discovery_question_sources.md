# 20261230210339_discovery_question_sources.sql (2026-12-30, v2.9953)

This migration adds source_refs to private discovery questions with an empty array for existing rows. Office users can call legal_discovery_cite to ask with sources or append references to an open question at the expected revision. Developer batches use dev_legal_question_write with a preview and hash. All writes check the active account and validate each reference. Reads through legal_discovery_questions replace private references with current labels or a restricted marker. Mail requires the same owner, scope and source permissions as the archive. A voided document loses its label. No copied content or signed URLs are stored in the question.

Apply on main before deploying dev-mcp 0.154.0. Run the rollback-only suite with `psql -X -v ON_ERROR_STOP=1 -f supabase/tests/legal_actions/isolated.sql` in an empty local database. If rolling the client back, keep the restricted read function and source column in place.
