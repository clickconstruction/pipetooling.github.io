-- v2.9442 — Permits: the research note (punch list #464, step 4). Two tables and a timer.
-- `permit_research_notes` holds one row a permit a robot has read: what the app already holds about
-- the name on it, each fact with its source, and what it could not find. `permit_research_runs` is
-- the log of each run: how many each band held and how many were read. Both are written by the
-- `permit-research` function as the service role, each morning after the pull, and read by the
-- people who research. The function reads the database and nothing outside it.
SET lock_timeout = '3s';

CREATE TABLE IF NOT EXISTS public.permit_research_notes (
  -- One note a permit: a later run replaces it.
  permit_id uuid PRIMARY KEY REFERENCES public.permits(id) ON DELETE CASCADE,
  -- The name the note is about, so a company's profile can read the newest note of any of its permits.
  builder_key text,
  -- The band the permit sat in when it was read. The last band is never read.
  band text NOT NULL CHECK (band IN ('want', 'acceptable')),
  -- [{ key, words, source }]: a fact, its words with each value marked, and where it came from.
  facts jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(facts) = 'array'),
  -- What the run looked for and the app does not hold, as short sentences.
  could_not_find jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(could_not_find) = 'array'),
  -- The one line a band's card says.
  line text NOT NULL DEFAULT '',
  read_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.permit_research_notes IS 'Permits (punch list #464, step 4): the research note a robot writes for a permit in the first two bands, one row a permit, replaced each morning by permit-research.';
CREATE INDEX IF NOT EXISTS permit_research_notes_builder_idx ON public.permit_research_notes (builder_key, read_at DESC) WHERE builder_key IS NOT NULL;

ALTER TABLE public.permit_research_notes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS permit_research_notes_select ON public.permit_research_notes;
CREATE POLICY permit_research_notes_select ON public.permit_research_notes
  FOR SELECT TO authenticated
  USING ((SELECT public.user_can_research_permits()));
REVOKE ALL ON TABLE public.permit_research_notes FROM anon;
REVOKE ALL ON TABLE public.permit_research_notes FROM authenticated;
GRANT SELECT ON TABLE public.permit_research_notes TO authenticated;
GRANT ALL ON TABLE public.permit_research_notes TO service_role;

CREATE TABLE IF NOT EXISTS public.permit_research_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ran_at timestamptz NOT NULL DEFAULT now(),
  -- How many permits each band held when the run read the skim, and how many of them it wrote a note for.
  want integer NOT NULL DEFAULT 0 CHECK (want >= 0),
  want_read integer NOT NULL DEFAULT 0 CHECK (want_read >= 0),
  acceptable integer NOT NULL DEFAULT 0 CHECK (acceptable >= 0),
  acceptable_read integer NOT NULL DEFAULT 0 CHECK (acceptable_read >= 0),
  -- The last band's count. None of it is read.
  not_fit integer NOT NULL DEFAULT 0 CHECK (not_fit >= 0),
  ms integer NOT NULL DEFAULT 0 CHECK (ms >= 0),
  -- Why the run did not finish. Null for a run that did.
  error text
);
COMMENT ON TABLE public.permit_research_runs IS 'Permits (punch list #464, step 4): the log of each run of permit-research, error and all.';
CREATE INDEX IF NOT EXISTS permit_research_runs_ran_at_idx ON public.permit_research_runs (ran_at DESC);

ALTER TABLE public.permit_research_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS permit_research_runs_select ON public.permit_research_runs;
CREATE POLICY permit_research_runs_select ON public.permit_research_runs
  FOR SELECT TO authenticated
  USING ((SELECT public.user_can_research_permits()));
REVOKE ALL ON TABLE public.permit_research_runs FROM anon;
REVOKE ALL ON TABLE public.permit_research_runs FROM authenticated;
GRANT SELECT ON TABLE public.permit_research_runs TO authenticated;
GRANT ALL ON TABLE public.permit_research_runs TO service_role;

-- The function reads the skim's own reads as the service role. Two of them and the history read
-- name only `authenticated` in their grants, so the service role is named here and rides no default.
GRANT EXECUTE ON FUNCTION public.research_permits(text, date, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.research_permits_v2(text, date, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.research_contact_history(text[]) TO service_role;

-- The timer: 11:45 UTC, a quarter hour after the morning pull (`permit-pull`, 11:30 UTC).
-- To switch it off: SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'permit-research';
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'permit-research';
SELECT cron.schedule('permit-research', '45 11 * * *', $$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'PROJECT_URL') || '/functions/v1/permit-research',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'X-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'CRON_SECRET')),
    body := '{}'::jsonb) AS request_id;
$$);

-- The four fences every CREATE TABLE migration closes with (CLAUDE.md → DB migrations).
SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
