# 20261213174049_gc_award_three_parts.sql (2026-12-13, v2.9734)

Two public doors (punch list #499, `to-dos/public-doors/README.md`, PR 3): whole, then seen. Since PR 2b a company new to us sends its application a piece at a time, so a row in `gc_company_vetting_forms` no longer means the form is in. The office's words now say *form in* only with all three parts, and `gc_award`'s refusal is the office's sentence word for word (`canAward`, `src/lib/gc/vetting.ts`).

**Applied 2026-12-13, 18:25 UTC**, with `bash scripts/db-push.sh` right after its PR merged (1610 of 1610). Four functions were deployed after it: `customer-portal`, `drive-link`, `gc-trade-portal` and `photo-save`.

## What it changes

It restates one function and nothing else. It makes no table and no column, so it calls no fence. It writes no row. It is safe to run twice.

- **`gc_award(p_invite_id, p_estimator)`** (first written in `20261009140000`, restated in `20261010025000`): restated whole from `20261010025000_gc_award_guard.sql`, by script, with two blocks changed.
  - The flag `form_in` (a form row exists) becomes the count `parts_in`, 0 to 3: a license on the form, references on the form, and a certificate of the company's that is `received`, or `signed` with its last day. The certificate is read through `gc_company_paper_states`, the office team's read the board uses.
  - The refusal for a company not vetted has three sentences where it had two: *Their form came in. Approve them on Trade partners first.* with all three, *Their form is 2 of 3 in.* with one or two, *They have not sent their form.* with none.
- Who may award, every other refusal, the award's write and the statement of work it drafts are as they were. The signature is the same, so the generated types do not move.

## Safe on either side

The refusal still stops every award to a company not vetted. Only its sentence changes, so the page live before the client deploys and the page after it both work against either body.

## Its bed

`supabase/tests/gc_award` gained two companies new to us: one with a license alone and one with all three parts. `scripts/pgtest-gc-award.sh` re-applies this file last, after the award's and the guard's, so the scenario runs this body. `src/lib/gc/awardSql.test.ts` holds `canAward` to the same sentences.
