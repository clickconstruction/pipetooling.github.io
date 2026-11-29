# 20261128213100_gc_companies_no_direct_delete.sql (2026-11-28, v2.8792)

Trade partners' table takes no direct delete. Punch list #449. The person's answer of 2026-11-28, asked whether to *build card #449's migration, unarmed*: **Picks stand**, and the pick was yes. The answer covers the build. The push took its own yes, the person's typed line of 2026-11-29.

**Applied** to prod on 2026-11-29 at 04:35 UTC with `bash scripts/db-push.sh`, a minute after #10151 merged, after a dry run that named this file alone. A later-stamped migration was already on prod, so the plain push asked for `--include-all` and the script's retry applied it. The drift check then read 1,517 versions applied of 1,517. The four reads below answered as expected before the push and after it.

## Why

**Remove from the bench…** is the one press that takes a company off Trade partners. Its function, `gc_remove_bench_company` ([`20261109004500`](./20261109004500_gc_remove_bench_company.md), its words mended by `20261124153500`), refuses a company with history, by the owner's rule of 2026-11-08, and only then deletes the row.

Under it the table still carried what it was made with:

- **The policy** `gc_companies_team` (`20261009040000`): `FOR ALL` to the office team, DELETE among its verbs.
- **The privilege.** The signed-in role held DELETE and TRUNCATE on the table. `20261008020000` took both away for the call log, the quotes and a promise's earlier days, and never for this table.

So a delete written by hand and sent straight at the table passed the policy and skipped the press's rule. Eleven tables hang off a company by `ON DELETE CASCADE`: its people, its form, its asks and their quotes, its call log, its promises, its portal links, the emails sent to it and four more. A company whose history was asks, calls, promises and emails alone would go, and that history with it. Only a company with a work order, a paper or another of the fifteen `RESTRICT` records was held, by its foreign key.

No screen sends such a delete. The rule was held by a function and by nothing under it.

## What it changes

Two things on one table, and the table's comment.

1. `REVOKE DELETE, TRUNCATE ON TABLE public.gc_companies FROM authenticated`. With no privilege the statement is refused with `42501 permission denied for table gc_companies` before any policy or foreign key is asked. The words are the same for every company, whatever it holds.
2. `gc_companies_team` is dropped and three policies stand in its place, each for the office team on the same test as before, `(SELECT public.gc_office_team())`:

| Policy | Verb | `USING` | `WITH CHECK` |
|---|---|---|---|
| `gc_companies_team_select` | SELECT | the office team | |
| `gc_companies_team_insert` | INSERT | | the office team |
| `gc_companies_team_update` | UPDATE | the office team | the office team |

No permissive policy names DELETE. So a privilege given back by mistake still deletes no row: the statement runs and touches none.

The swap is one `DO` statement, so no reader meets the table with no policy between the drop and the create.

## What stays

- **Who reads, adds and changes a company.** The office team (dev, master_technician, assistant, controller, estimator), as before. The screens read the table, `gc_add_company` adds as the caller, and two saves update a row: a company's address and its language.
- **`gc_remove_bench_company`.** It is a definer's function owned by the table's owner, so it deletes without the caller's privilege and past the caller's policies. This file does not touch it. [`20261127165916`](./20261127165916_gc_bench_one_hold.md), which restates it, and this file do not meet: either may be pushed first.
- **A row that goes with its parent by cascade.** A cascade runs as the owner of the table it reaches.
- **The service role**, which keeps every privilege, and **`anon`**, which `20261008020000` left with none.
- **The restrictive policies** on the table: the three read-only blocks, the three twin fences and the archived seal. They have their own names and are not touched.
- **The other nine Board tables** under the same `FOR ALL` policy (`gc_company_people`, `gc_company_vetting_forms`, `gc_invites`, `gc_quotes`, `gc_company_contacts`, `gc_trade_promises`, `gc_trade_promise_moves`, `gc_bid_tabs`, `gc_bid_tab_views`). Whether each needs a direct delete is a read of the client of its own.
- **The client, the generated types and every edge function.** A privilege and a policy are in none of them, so no types PR and no deploy follow the push.

## What the push leaves on prod

One privilege list shorter by two, one policy dropped, three made, one table comment. No table, column, row, function or trigger is made or changed. `DROP POLICY` and `CREATE POLICY` take the table's exclusive lock for an instant; `SET lock_timeout = '3s'` opens the file, so a push that cannot get it fails fast and is tried again. No table is created, so the four closing calls do not apply. Safe to run twice: a second run revokes nothing more and leaves the same three policies.

## Order

Any order of the merge and the push is safe, and no deploy waits on either. The client calls nothing this file creates or replaces. Until the push, prod is as it was: the press's function holds the rule and the table would still take a hand-written delete.

Its stamp is the newest on `main` as written. If a later one is applied first, `bash scripts/db-push.sh` retries with `--include-all`, as the script is written to do.

## Read before the push

**The PR's thread did not read prod.** This file was written from the migrations and proved on a bed built from them. A hand change on prod would not show there. So read these four first, read-only:

```sql
SELECT grantee, string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privileges
  FROM information_schema.role_table_grants
 WHERE table_schema = 'public' AND table_name = 'gc_companies' GROUP BY grantee ORDER BY grantee;
SELECT policyname, permissive, cmd, roles, qual, with_check
  FROM pg_policies WHERE schemaname = 'public' AND tablename = 'gc_companies' ORDER BY policyname;
SELECT pg_get_userbyid(c.relowner) AS table_owner, c.relrowsecurity, c.relforcerowsecurity,
       pg_get_userbyid(p.proowner) AS function_owner, p.prosecdef
  FROM pg_class c, pg_proc p
 WHERE c.oid = 'public.gc_companies'::regclass AND p.oid = 'public.gc_remove_bench_company(uuid)'::regprocedure;
SELECT tgname, tgenabled FROM pg_trigger
 WHERE tgrelid = 'public.gc_companies'::regclass AND NOT tgisinternal ORDER BY tgname;
```

What the bed reads before this file, and so what prod is expected to read:

- **Privileges.** `authenticated` holds DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE and UPDATE. `postgres` and `service_role` hold the same seven. No row for `anon`.
- **Policies.** One permissive policy, `gc_companies_team`, `ALL`, to `authenticated`. Seven restrictive ones: `archived_fence`, `digital_twin_write_fence_delete`, `_insert` and `_update`, `read_only_users_cannot_delete`, `_insert` and `_update`.
- **Owners.** The table and the function have one owner, the function is a definer, row security is on and is not forced on the owner. **If the owners differ, or row security is forced, stop: the press's function would lose its delete.**
- **Triggers.** `gc_company_renamed_papers_on_write` and `read_only_block_stmt`.

A permissive policy on prod that the list above does not name is a surprise: stop and say so before the push.

## Verify after the push

Read-only, the same four reads. Expected: `authenticated` holds INSERT, REFERENCES, SELECT, TRIGGER and UPDATE; three permissive policies named as in the table above and no `gc_companies_team`; the seven restrictive ones, the owners and the triggers as before. Then `npm run check:migration-drift`, and a read of Trade partners as an office role that still answers its companies. **No press is made for the proof.** The three ZZ Test companies on prod are card #443's and are not touched.

## Roll back

A new migration: `GRANT DELETE, TRUNCATE ON TABLE public.gc_companies TO authenticated`, drop the three policies and create `gc_companies_team` again `FOR ALL` on the same test. The bed's last block does exactly this inside a savepoint.

## Test

`npm run test:pg:gc-companies-no-direct-delete`, new: `supabase/tests/gc_companies_no_direct_delete/20_scenario.sql`, listed in `scripts/sql-beds.txt`. The whole schema, one transaction that rolls back, the migration applied a second time first. Five made-up companies and three made-up people: a dev, an assistant and a helper.

- The privilege list and the three policies read as the file leaves them. The press's function is a definer owned by the table's owner, and row security is not forced.
- An assistant's hand-written delete is refused with `42501 permission denied for table gc_companies` for a company with no history, one with an ask alone and one with a work order, in the same words. So is a delete of every row, a truncate and a dev's delete. All stand, and the ask with them.
- The assistant still reads the bench, adds a company and changes its address.
- A helper reads none, adds none, changes none and deletes none.
- The function refuses the company with an ask in its own words, takes off a company with no history, and still refuses a helper.
- **A privilege given back by mistake.** With DELETE granted again and no policy for it, the assistant's delete runs and touches no row.
- **The mutant.** With the old policy and privilege put back inside a savepoint, the same delete takes the company with an ask, and its ask goes with it. Only the foreign key holds the company with a work order (`23503`). That is the gap this file closes.

It ran whole on 2026-11-28 on a local Docker, on the Supabase image with every migration applied, and passed: 30 assertions.

**The beds that already delete a company by hand** (`gc-papers`, `gc-back-charges`, `messages-spine`) each expect the foreign key's refusal and run that statement as the bed's owner, not as a signed-in role. They do not meet the revoke and pass unchanged, as does `gc-take-ask-back`, which plays the press's function.
