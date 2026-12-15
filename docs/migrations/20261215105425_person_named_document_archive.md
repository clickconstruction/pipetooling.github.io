# 20261215105425_person_named_document_archive.sql (2026-12-15, v2.9793)

For #277, apply this migration before relying on read-only archives in the app. It changes the existing named document lookup in `dev_person_doc_write(jsonb, boolean)`. A real write locks the row for that person before comparing the exact version. A preview takes no write lock. A missing or ambiguous lookup in the function definition stops the migration for review. Existing dev permissions and the read-only block still apply. Archived callers and digital twins cannot change an existing named document through the function.

The trigger on `documents` also covers the writable `person_documents` view. A transition can update the archive stamp and attribution. Restore must precede any edit. Neither transition changes text, revisions, counsel status, the evidence link or Drive fields. The guard skips matter rows. Pinned documents use a separate table.

Run the person file numbers bed on a disposable database. For the concurrency check, hold an archive transaction open after the write and start an edit from the previous version in a second connection. Commit the first transaction. The edit must fail and the original content must remain archived. If a client rollback is needed, keep the data and guard in place.
