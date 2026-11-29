SET lock_timeout = '3s';

-- Trade partners: the table takes no direct delete (punch list #449; v2.8792).
--
-- Remove from the bench… is the one press that takes a company off Trade partners, through
-- gc_remove_bench_company (20261109004500, restated by 20261124153500). It refuses a company with history, by the
-- owner's rule of 2026-11-08, and only then deletes the row. Under it the table still carried the policy it was made
-- with (20261009040000): gc_companies_team, FOR ALL to the office team, DELETE among its verbs. And the signed-in
-- role still held DELETE and TRUNCATE on the table, which 20261008020000 took away for the call log, the quotes and
-- a promise's earlier days and never for this one. So a delete written by hand and sent straight at the table passed
-- the policy, skipped the press's rule, and took the company's asks, call log, promises and emails with it by
-- cascade. No screen sends one. The rule was held by a function and by nothing under it.
--
--   1) DELETE and TRUNCATE on gc_companies are revoked from the signed-in role. With no privilege the statement is
--      refused (42501) before any policy or foreign key is asked, in the same words for every company.
--   2) gc_companies_team is replaced by three policies for the office team, one each for SELECT, INSERT and UPDATE,
--      on the same test as before: gc_office_team(), asked once a statement. No permissive policy names DELETE, so a
--      privilege given back by mistake still deletes no row.
--
-- What does not change:
--   * Who reads, adds and changes a company. The office team, as before. The screens read the table, gc_add_company
--     adds as the caller, and two saves update a row (a company's address and its language).
--   * gc_remove_bench_company. It is a definer's function owned by the table's owner, so it deletes without the
--     caller's privilege and past the caller's policies. Read before the push: the function and the table have one
--     owner, and the table does not force row security on its owner. This file changes neither.
--   * A row that goes with its parent by cascade. A cascade runs as the owner of the table it reaches.
--   * The service role, and anon, which 20261008020000 already left with nothing.
--   * The read-only blocks, the twin fence and the archived seal on the table. Those are restrictive policies of
--     their own names and are not touched.
--   * The other nine Board tables under the same FOR ALL policy. Each is a read of the client of its own.
--
-- The swap is one statement, so no reader meets the table with no policy between the drop and the create, however
-- the push wraps the file. No table is made, so no fence call. Idempotent: a second run revokes nothing more and
-- leaves the same three policies.

REVOKE DELETE, TRUNCATE ON TABLE public.gc_companies FROM authenticated;

DO $$
BEGIN
  DROP POLICY IF EXISTS gc_companies_team ON public.gc_companies;
  DROP POLICY IF EXISTS gc_companies_team_select ON public.gc_companies;
  DROP POLICY IF EXISTS gc_companies_team_insert ON public.gc_companies;
  DROP POLICY IF EXISTS gc_companies_team_update ON public.gc_companies;
  CREATE POLICY gc_companies_team_select ON public.gc_companies FOR SELECT TO authenticated
    USING ((SELECT public.gc_office_team()));
  CREATE POLICY gc_companies_team_insert ON public.gc_companies FOR INSERT TO authenticated
    WITH CHECK ((SELECT public.gc_office_team()));
  CREATE POLICY gc_companies_team_update ON public.gc_companies FOR UPDATE TO authenticated
    USING ((SELECT public.gc_office_team())) WITH CHECK ((SELECT public.gc_office_team()));
END $$;

COMMENT ON TABLE public.gc_companies IS
  'GC mode (v2.4833): a trade partner company, the record every GC lane reads (the prototype''s Partner). The main contact on the row, its trades, where it drives from and how far, its language, its vetting. The office team (gc_office_team()) reads, adds and changes a row, under three policies. No signed-in caller deletes or truncates: the privilege is revoked and no policy names DELETE (20261128213100, punch list #449). A company leaves the bench through gc_remove_bench_company alone, which refuses one with history.';
