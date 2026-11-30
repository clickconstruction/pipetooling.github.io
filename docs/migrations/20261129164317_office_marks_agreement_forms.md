# 20261129164317_office_marks_agreement_forms.sql (2026-11-29, v2.8930)

Punch list #453, PR 4. Seven policies and nothing else: three on `public.contract_form_templates` and four on `storage.objects` for the private bucket `contract-form-templates`. The person's pick of 2026-11-29: the office's four roles upload a document and mark it. Until this migration a form's row was written by a dev and the controller, and its file was stored by a dev alone.

**Applied** to prod on 2026-11-29 with `supabase db push`, in the ledger by the database lane's read of 20:32 UTC that day; `npm run check:migration-drift` read 1,537 versions applied against 1,537 files on `origin/main` at 03:10 UTC on 2026-11-30, this version among them (read in the docs pass after #10291).

## What was true before, read on prod at 15:50 UTC on 2026-11-29

`storage.objects` held one policy for the bucket, *Devs manage contract form templates*, `FOR ALL` with `is_dev()`, made out-of-band on 2026-09-04. The table let the controller insert, update and delete since `20261109005000`. So the controller saw the Contract library's Forms tab and was refused the upload and the open. This was the first unchecked line of card #452's *Left to do*.

## What it adds

On the table, for the owner and an assistant, with the controller answered by `is_assistant()` and a dev by `is_master_or_dev()`:

| Policy | For | Rule |
|---|---|---|
| *Office inserts agreement form templates* | INSERT | `doc_type = 'agreement'` |
| *Office updates agreement form templates* | UPDATE | `doc_type = 'agreement'`, before and after |
| *Office deletes draft agreement form templates* | DELETE | `doc_type = 'agreement'` and `status = 'draft'` |

On the bucket, for the same four roles:

| Policy | For | Rule |
|---|---|---|
| *Office reads contract form templates* | SELECT | every file in the bucket |
| *Office stores contract form templates* | INSERT | a new file, not in training mode |
| *Office replaces agreement form template files* | UPDATE | not in training mode, and not a file a form of another paperwork type stands on, unless a dev or the controller |
| *Office removes agreement form template files* | DELETE | the same |

**Why the paperwork type is the fence.** A W-9, an I-9, a workers' comp form and the lien waivers are `w9` or `other`, and a signed hours statement has its own type. An uploaded document and a form drawn from a paper's words are `agreement`. So the owner and an assistant write the forms they mark and none of the tax and statutory forms, which stay a dev's and the controller's as they were.

**Training mode.** The read-only sweep covers the public schema and not `storage.objects`, whose one restrictive fence is the archived caller's. So the three policies that write a file each carry `AND NOT (SELECT public.is_read_only())`, as the `person-photos` bucket's do: an office account in training mode reads the templates and stores, replaces and removes none. The table's own fences already refuse such an account's row. The database lane caught this on its read of the file before the merge, 2026-11-29.

**Why a file's policy does not ask for its row.** A file is stored before its row is written, and a deleted draft's row goes before its file. So the file's policy asks the other way round: is there a form of another paperwork type on this path.

The older policies stand beside these. Nothing is dropped but these seven names, each before it is made, so the file can be run twice. No table is created, so no fence call is owed.

## Order

Either way round. The client that widens the press to the four roles ships after this file. Before the push, a role that is let through by the client and refused by the bucket reads the refusal's reason and the app keeps nothing.

## Read back after the push

1. `select policyname, cmd from pg_policies where tablename = 'contract_form_templates' order by 1;` lists eighteen: the three new names beside the fifteen read there at 16:46 UTC on 2026-11-29, eight that let a role in and the seven fences.
2. `select policyname, cmd from pg_policies where schemaname = 'storage' and tablename = 'objects' and (qual ilike '%contract-form-templates%' or with_check ilike '%contract-form-templates%') order by 1;` lists five: the older one and the four new.
3. The seven policies' own text: `select policyname, cmd, qual, with_check from pg_policies where policyname like 'Office %form template%' order by 1;`, where the three that write a file each read `is_read_only`.
4. A role sweep, each inside `BEGIN; … ROLLBACK;` so nothing lands, as a user of each role by `SET LOCAL ROLE authenticated` and `request.jwt.claims`: an assistant's insert of a row with `doc_type = 'agreement'` is taken and one with `doc_type = 'w9'` is refused with `42501`; an estimator's insert of either is refused. The database lane runs one plain read at a time, so this sweep is for a sitting that can roll a statement back.
5. No types change: no column moved.
