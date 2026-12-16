SET lock_timeout = '3s';

-- Punch list #457 (secrecy as three papers), call A, Taunya's pick of 2026-12-01: one tick on a sub's People file,
-- Individual contractor, off by default. Ticked, they are asked the base and the read-in like our own people.
--
-- What was there: nothing kept whether a sub is one person working for themselves or a worker of a sub that is a
-- company. A site's ask skips every login whose role is subcontractor and every People file whose kind is sub, so an
-- individual contractor is never asked for a secrecy paper, where settled call 2 has them sign the base and the
-- read-in.
--
-- What this adds: one column on the People file, false on every row.
--   * Nothing reads it yet. The tick on a sub's People file is the page's PR, after this push.
--   * The gate functions (site_paper_covers_user, job_papers_for_person, job_papers_roster_now, site_secrecy_preview)
--     are not touched: who is asked for a paper is as it was. Reading the column there is step 3's own migration.
--
-- Additive and idempotent: ADD COLUMN IF NOT EXISTS with a constant default, so a catalog change with no rewrite of
-- the table. No table is made, so no fence call. No policy changes: the column is read and written under the table's
-- own row security and its own grants, as license_asked is. Nothing is backfilled: no row kept the fact.
-- Doc: docs/migrations/20261204140600_people_individual_contractor.md.

ALTER TABLE public.people
  ADD COLUMN IF NOT EXISTS individual_contractor boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.people.individual_contractor IS
  'Punch list #457, call A: true on a sub''s People file when the sub is one person working for themselves, not a worker of a sub that is a company. Off by default. Nothing reads it yet: the secrecy gate reads it in a later migration, where a ticked person is asked the base and the read-in like our own people.';
