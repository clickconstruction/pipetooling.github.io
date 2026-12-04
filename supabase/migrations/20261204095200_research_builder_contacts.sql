SET lock_timeout = '3s';

-- v2.9320 — Builders: the lines a company's permits were filed under (punch list #465, step 4, the
-- migration alone, before its client).
--
-- Step 4 is the People side of Builders: the same permits, counted by the person on the line and not by
-- the company. A city writes one line a permit, such as "Ada Brook, Brookline Build". research_builders_v2
-- keeps one sample of it a company and counts by permits.builder_key, so it cannot say who filed what.
--
-- The split of a line into its person and its company is contactParts in
-- supabase/functions/_shared/permitLookup.ts, and it has no twin in SQL. A second copy here would drift
-- from the one permit-pull keys the permits with. So this read does not split. It counts research_builders_v2's
-- own permits by the company's key and the line as the city wrote it, and the browser splits each line with
-- the one contactParts.
--
-- research_builder_contacts(p_cities text[]) is research_builders_v2's own count, cut finer:
--   * `mine`, `plumb_pairs` and `taken` are that function's, word for word: the commercial building permits
--     of twelve months that carry a key, and which of them a building's plumbing permit has closed.
--   * The group is the key and the line, where that function's is the key. So the lines of a key add up to
--     its row there: permits, open, declared and declared_permits, and the newest day is the newest of them.
--     The bed holds the two together (supabase/tests/permit_skim).
--
-- One jsonb value, as scoreboard_permits answers: {"lines": [{key, contact, permits, open, last_permit_on,
-- declared, declared_permits, cities}]}. Read on prod on 2026-12-04, the five cities hold 1,789 lines. The
-- API hands back 1,000 rows a request, and a function that returns rows runs whole for each page. One
-- value is one request and one run, and a later fact on a line needs no new name.
--
-- SECURITY INVOKER as research_builders_v2, so the caller's own row policies decide what is counted. No
-- table, no column, no index, no policy, and no function replaced. Idempotent.

CREATE OR REPLACE FUNCTION public.research_builder_contacts(p_cities text[])
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH mine AS (
    SELECT q.id, q.builder_key, NULLIF(btrim(q.contact), '') AS contact, q.permit_number, q.address_key, q.city,
           COALESCE(q.issued_on, q.submitted_on) AS filed_on,
           COALESCE(q.submitted_on, q.issued_on) - 30 AS plumbing_from,
           q.declared_value
    FROM public.permits q
    WHERE q.city = ANY (p_cities) AND q.kind = 'building' AND NOT q.residential AND q.builder_key IS NOT NULL
      AND COALESCE(q.issued_on, q.submitted_on) >= public.app_today() - 365
  ),
  -- The plumbing permits of each of those building permits' own jobs, as research_builders_v2 pairs them:
  -- on the number, or at the address when the two are one job, and no older than 30 days before it.
  plumb_pairs AS (
    SELECT m.id AS building_id
    FROM mine m
    JOIN public.permits pl
      ON pl.city = m.city AND pl.permit_number = m.permit_number AND pl.kind = 'plumbing' AND public.permit_is_building_plumbing(pl.permit_type)
     AND COALESCE(pl.issued_on, pl.submitted_on) >= m.plumbing_from
    UNION
    SELECT m.id
    FROM mine m
    JOIN public.permits pl
      ON pl.city = m.city AND pl.address_key = m.address_key AND pl.kind = 'plumbing' AND public.permit_is_building_plumbing(pl.permit_type)
     AND COALESCE(pl.issued_on, pl.submitted_on) >= m.plumbing_from
     AND public.permit_address_plumbing_counts(m.city, m.builder_key, pl.builder_key)
  ),
  per AS (
    SELECT m.builder_key, m.contact,
           count(*)::integer AS permits,
           count(*) FILTER (WHERE t.building_id IS NULL)::integer AS open,
           max(m.filed_on) AS last_permit_on,
           -- The dollars the filers declared. A blank and a zero are no number: such a permit counts and adds nothing.
           sum(m.declared_value) FILTER (WHERE m.declared_value > 0) AS declared,
           count(*) FILTER (WHERE m.declared_value > 0)::integer AS declared_permits,
           array_agg(DISTINCT m.city ORDER BY m.city) AS cities
    FROM mine m
    LEFT JOIN plumb_pairs t ON t.building_id = m.id
    GROUP BY m.builder_key, m.contact
  )
  SELECT jsonb_build_object('lines', COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
             'key', p.builder_key, 'contact', p.contact, 'permits', p.permits, 'open', p.open,
             'last_permit_on', p.last_permit_on, 'declared', p.declared, 'declared_permits', p.declared_permits,
             'cities', to_jsonb(p.cities))
           ORDER BY p.permits DESC, p.builder_key, p.contact)
    FROM per p), '[]'::jsonb));
$$;
COMMENT ON FUNCTION public.research_builder_contacts(text[]) IS
  'Permits, Builders, the People side (punch list #465): research_builders_v2''s own permits, the commercial building permits of twelve months in the cities asked for, counted by the company''s key and the line the city wrote, as one jsonb value {"lines": [{key, contact, permits, open, last_permit_on, declared, declared_permits, cities}]}. The lines of a key add up to its row in research_builders_v2. The line is not split here: the browser splits it into its person and its company with contactParts, the one copy of that rule. The caller''s own row policies decide what is counted.';
-- A function made new takes the default grants, anon's among them.
REVOKE ALL ON FUNCTION public.research_builder_contacts(text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.research_builder_contacts(text[]) TO authenticated, service_role;
