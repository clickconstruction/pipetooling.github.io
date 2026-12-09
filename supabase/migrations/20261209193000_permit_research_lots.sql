SET lock_timeout = '3s';

-- Permits: the lots read ahead at the county (punch list #464, step 4; to-dos/prospects-fit-bands/README.md).
--
-- Each morning, before it writes its notes, the permit-research function asks the county for the lots nobody
-- has opened, We want it first, each lot once, so many a run. It keeps each answer where the card's press keeps
-- it, in permit_lookups, which needs no change: looked_up_by is already nullable, and a row a robot asked
-- carries no person.
--
-- What the run's log does not hold yet is what the run did at the county. Three counts on permit_research_runs:
--   lots_asked    how many lots the run asked the county for
--   lots_found    how many of them the county held
--   lots_waiting  how many lots still wait for a later run: past the cap, past the run's time, or failed
--
-- Additive, and safe to run twice. A row kept before this migration reads 0, 0 and 0, which the screen says
-- nothing about. No new table, so no fence call.

ALTER TABLE public.permit_research_runs
  ADD COLUMN IF NOT EXISTS lots_asked integer NOT NULL DEFAULT 0 CHECK (lots_asked >= 0),
  ADD COLUMN IF NOT EXISTS lots_found integer NOT NULL DEFAULT 0 CHECK (lots_found >= 0),
  ADD COLUMN IF NOT EXISTS lots_waiting integer NOT NULL DEFAULT 0 CHECK (lots_waiting >= 0);

COMMENT ON COLUMN public.permit_research_runs.lots_asked IS 'Permits (punch list #464): how many lots this run asked the county for before it wrote its notes.';
COMMENT ON COLUMN public.permit_research_runs.lots_found IS 'Permits (punch list #464): how many of the lots this run asked for the county held.';
COMMENT ON COLUMN public.permit_research_runs.lots_waiting IS 'Permits (punch list #464): how many lots nobody has opened still wait for a later run.';
