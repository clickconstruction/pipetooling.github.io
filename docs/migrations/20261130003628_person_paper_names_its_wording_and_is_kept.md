# 20261130003628_person_paper_names_its_wording_and_is_kept.sql (2026-11-29, v2.8981)

A copy of a paper names the wording it carries, and a copy that was out and is removed leaves a kept record (the contract editor's keeping design, pieces B and C). One nullable column, one table, two functions, two triggers, three indexes. Additive.

**Applied** to prod on 2026-11-30 at 01:41 UTC with `supabase db push`, after #10395 merged, as the database lane's record of that day has it; `npm run check:migration-drift` read 1,537 versions applied against 1,537 files on `origin/main` at 03:10 UTC on 2026-11-30, this version among them (read in the docs pass after #10291).

## What was true before

A copy sent to a person is a row of `person_contract_documents`. It holds its words (`signing_body_html`) and the library paper it came from (`applied_contract_template_document_id`). Nothing said which wording of that paper it carries, so a copy sent before an edit and one sent after it read alike.

**Take back** deletes a sent copy, and **Delete** on People → Contracts deletes a sent or a signed one. The row was all there was: its words, who it went to and its days went with it.

## What it does, in order

1. **`person_contract_documents.applied_text_version_id`**, nullable, a pointer to `contract_text_versions` (`ON DELETE SET NULL`), with a partial index.
2. **`person_paper_names_its_wording()`** and its trigger, `BEFORE INSERT OR UPDATE OF signing_body_html, signing_body_format, applied_contract_template_document_id`. It sets the pointer to the newest kept wording of the copy's library paper whose words equal the copy's (trimmed, same format). It sets null when the words are no kept wording of that paper, when the copy has no words, and when it has no library paper. One case keeps what was there: a copy whose paper pointer is cleared with its words untouched, which is what unassigning a packet does on People → Contracts. No client names the column.
3. **`person_contract_documents_removed`**, made from the copies' table with no rows so each kept column has its type there. It keeps the copy's id, who it was for (the name and the plain ids of the person, company, partnership, party and job), the paper's name and kind, the status, the days it was made, sent and signed, the signer's name, title and email, the words and their format, the link, the clause versions, the library paper and the wording it named, the lineage, the pointers to its files, the site, and `removed_at` and `removed_by`.
4. **`person_paper_kept_when_removed()`** and its trigger, `AFTER DELETE`, for a row whose status is `sent`, `signed` or `received`, or that has a sent or signed day. A copy put back under its id and removed again is written over.
5. The four fence calls for the new table.

## What it does not keep

A form's typed values (`form_values`, `form_sent_values`, `office_values`), which can hold a tax number. The signer's network address and browser. The signing link's hash. The copy's note. The files themselves: the record keeps their paths, and whether a file outlives its row was not read here.

## What is not backfilled

`applied_text_version_id` is null on every row older than the push until its words are next written, or until `20261130022358_person_paper_wording_backfill` fills it. This page first said an `UPDATE` of every copy would fire the table's other write triggers. That was wrong: every row trigger on the table is `UPDATE OF` named columns, none of them this one. A reader matches a copy with no pointer to its wording by its words.

Copies deleted before the push left nothing and are not recoverable.

## Who reads it

`person_contract_documents_removed`: **SELECT** dev · master · assistant-like (which covers the controller), the owner's pick 7. That is narrower than the copies' own read: `person_contract_documents` is also read through `has_payroll_access()` and, for an outside company's paper, by an estimator, and neither reads a removed copy. No write policy: the trigger writes as its owner. `anon` has no grant.

`contract_text_versions` is unchanged. Its policy already lets the controller read, through `is_assistant()`.

Nothing reads either until the client that follows: the paper's own page (the design's change 5).

## Every road that deletes a copy

The trigger is on the table, so it covers **Take back**, People → Contracts' **Delete**, a job's delete that takes its work orders' papers with it, and a ZZ Test row's clean-up. A walk that sends a paper to a ZZ Test person and takes it back leaves a kept record. The page that reads the table says how it treats those.

## Proof

`scripts/pgtest-person-paper-kept.sh` (`npm run test:pg:person-paper-kept`), in `scripts/sql-beds.txt`. It applies the migration a second time, then, in one transaction that rolls back: a copy names its wording; an old copy keeps naming the old wording after an edit; changed words, another format, no library paper and no words name none; a deleted unsent copy leaves no record; a sent and a signed one leave theirs; a copy removed twice is kept once; the kept table has row security and one SELECT policy; a signed-in session with no user reads none; and two mutants, each trigger dropped inside a savepoint.

## House rules

Opens with `SET lock_timeout = '3s'`. Ends with the four fence calls. `ADD COLUMN` with a foreign key and the two `CREATE OR REPLACE TRIGGER` take a short `SHARE ROW EXCLUSIVE` lock on `person_contract_documents`; the column is nullable with no default, so nothing is rewritten and the key's check reads only nulls. On a busy moment the push fails fast and is retried. Idempotent: a second run changes nothing.
