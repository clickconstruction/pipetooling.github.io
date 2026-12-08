SET lock_timeout = '3s';

-- v2.9498 — Permits, Builders: a person's word that two names on permits are one company (punch list #465,
-- step 6, the owner's answer of 2026-12-07, the table alone).
--
-- A company's page stands on its key, `permits.builder_key`. Two spellings the key does not fold are two
-- pages, each with half the picture. The page lists the spellings it folded (v2.9483). This table holds what
-- a person says of a name the page missed, append-only, with who said it and when:
--   same        the other name is this company. Its permits belong on this company's page.
--   not_same    the other name is another company. It is never offered as a likely match again.
--   taken_back  an earlier same or not_same is undone. The two names stand apart, and the question may come back.
-- `builder_key` is the name of the page the answer was given on, and `other_key` the other name. The newest
-- row for a pair of names, whichever way round it was written, is the state. `src/lib/research/builderNames.ts`
-- folds them (the client that reads this table ships after the push).
-- A name is a builder's key, as `permits.builder_key` and `builders.key` hold it, so an answer stands in every
-- city the two names file in. No read on the database honours it: `research_builders_v2` and
-- `research_builder_contacts` still answer one row a key, and the browser adds the rows of one company up.
-- The tie of a name to a customer stays in `builder_customer_answers`. This table says nothing of it.

CREATE TABLE IF NOT EXISTS public.builder_name_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  builder_key text NOT NULL CHECK (length(btrim(builder_key)) > 0),
  other_key text NOT NULL CHECK (length(btrim(other_key)) > 0),
  answer text NOT NULL CHECK (answer IN ('same', 'not_same', 'taken_back')),
  -- The two names as the page drew them, for the screen.
  name text NOT NULL DEFAULT '',
  other_name text NOT NULL DEFAULT '',
  answered_by uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  answered_at timestamptz NOT NULL DEFAULT now(),
  -- Named apart from the checks Postgres names for a column by itself (<table>_<column>_check).
  CONSTRAINT builder_name_answers_two_names CHECK (builder_key <> other_key)
);
CREATE INDEX IF NOT EXISTS builder_name_answers_key_idx ON public.builder_name_answers (builder_key, answered_at);
CREATE INDEX IF NOT EXISTS builder_name_answers_other_idx ON public.builder_name_answers (other_key, answered_at);
COMMENT ON TABLE public.builder_name_answers IS 'Permits, Builders (punch list #465, step 6): what a person said of two names on permits — same (one company), not_same (two companies, never offered as a likely match again) or taken_back (an answer undone) — append-only, with who and when. builder_key is the name of the page it was given on and other_key the other name. The newest row for a pair of names, either way round, is the state. A name is a builder''s key (permits.builder_key). No database read honours it: the browser adds one company''s rows up.';

ALTER TABLE public.builder_name_answers ENABLE ROW LEVEL SECURITY;
-- The people who read permits (the office and every estimator) read and give answers, each as themself.
-- The rule sits in a scalar subquery so it is read once per statement, as 20261111013000 set the others.
-- No update and no delete: a wrong answer is taken back with one more row.
DROP POLICY IF EXISTS builder_name_answers_select ON public.builder_name_answers;
CREATE POLICY builder_name_answers_select ON public.builder_name_answers
  FOR SELECT TO authenticated
  USING ((SELECT public.user_can_research_permits()));
DROP POLICY IF EXISTS builder_name_answers_insert ON public.builder_name_answers;
CREATE POLICY builder_name_answers_insert ON public.builder_name_answers
  FOR INSERT TO authenticated
  WITH CHECK (answered_by = auth.uid() AND (SELECT public.user_can_research_permits()));
REVOKE ALL ON TABLE public.builder_name_answers FROM anon;
REVOKE ALL ON TABLE public.builder_name_answers FROM authenticated;
GRANT SELECT, INSERT ON TABLE public.builder_name_answers TO authenticated;
GRANT ALL ON TABLE public.builder_name_answers TO service_role;

SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
