# 20261129061600_person_paper_form_sent_values.sql (2026-11-29, v2.8895)

Punch list #452. One nullable column, `person_contract_documents.form_sent_values jsonb`: what a form opened with when it was sent, a box's key to its value. Since v2.8887 **Send a paper** fills a form in ahead for an outside party by writing the unsent row's `form_values`, and `accept-contract` writes the signer's answers over them, so what was sent was lost at signing. The send now writes the same values here too, and no signing touches them, so the signed record can say beside an answer *as we sent it*, *they changed it* or *they typed it*.

**Applied** to prod on 2026-11-29 at 10:40 UTC with `bash scripts/db-push.sh`, after #10282 merged, as the database lane's record of that day has it; `npm run check:migration-drift` read 1,531 versions applied against 1,531 files on `origin/main` at 15:41 UTC that day, this version among them (read in the docs pass after #10223).

Null on a paper sent with nothing filled in ahead and on every paper before this. A sensitive box is never filled in ahead, so no sensitive answer lands here. No function reads or writes it. No new table, so no fence call.

**Order:** either way round. The client that ships with it (v2.8895) writes the column in a step of its own whose failure is swallowed, and reads it in a read of its own that answers nothing on a failure, so before the push a send fills the form in ahead as before and the record shows no marks. After the push, new sends keep what they sent. Regenerate `src/types/database.ts` after the push.
