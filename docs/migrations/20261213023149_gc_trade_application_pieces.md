# 20261213023149_gc_trade_application_pieces.sql (2026-12-13, v2.9731)

Two public doors (punch list #499, `to-dos/public-doors/README.md`, PR 2b): *Your application* on the trade partner's portal, pick 499-M. The portal's form for a company new to us is drawn as three lines, and the company adds one at a time. This file is what the kind `vetting_form` of `submit-gc-trade-portal` stands on.

**Applied 2026-12-13, 03:40 UTC**, with `bash scripts/db-push.sh` right after its PR merged (1609 of 1609). The functions `submit-gc-trade-portal` and `gc-trade-portal` were deployed after it, then the nine that only bundle a shared file the PR touched.

## What it changes

Every statement is safe to run twice. It makes no table, so it calls no fence. It writes no row.

- **`gc_company_vetting_forms.reference_rows`**: the two references of an application, a jsonb array of two objects with a `name` and a `phone`, held to an array by the check `gc_company_vetting_forms_reference_rows`. Null on every form there today, whose references are words in `reference_list`.
- **`gc_trade_vetting_form(...)`** (first written in `20261010140000`): the six-value verb is dropped and a seven-value one made, the seventh `p_reference_rows jsonb DEFAULT NULL`. A call with the old six values still lands. It is still the service role's alone.

## The verb, a piece at a time

- A piece that is sent replaces that piece. A piece that is blank or null leaves what is there. So a license alone is kept, and the references sent later keep it.
- A send of nothing is refused as `formIncomplete`. Before this file that key meant a blank line: every line was needed.
- `p_reference_rows` is exactly two rows, each with a name and a phone that holds seven digits or more, else `refsNeeded`. A name or a phone over 200 characters is `tooLong`. The two are written to `reference_rows`, and to `reference_list` in words (*Name, phone*, one a line), so every reader of the words still reads them.
- References in words, as the page before sent them, replace the words and take the rows away, so the two never disagree.
- Years in business, past jobs and insurance in words are kept when sent and never required. Years below zero is `badRequest`, and over 200 is `tooLong` as before.
- `sent_on` is the day of the newest send. The verb still refuses once the office decides (`vetDecided`).

## Safe on either side

The client and the function that are live send six values and every line, which the new verb takes as it did. So the push is safe before the deploys. The new functions must wait for the push: `submit-gc-trade-portal` names the seventh value, and `gc-trade-portal` reads the new column.

## The bed

`npm run test:pg:gc-portal-p5b` (`supabase/tests/gc_portal_p5b/20_scenario.sql`, section 4). The bed applies this file again after the two P5b files, by the rule that a bed which re-applies an older migration re-applies the newest after it. It checks that one verb stands, every refusal with its words, a license alone, the two rows with their words, years and past jobs beside them, and the old six-value send.
