SET lock_timeout = '3s';

-- v2.9309 — The Scoreboard: every plumbing permit of the cities asked for, in one read (punch list #466,
-- step 2, the migration alone, before its client).
--
-- The Scoreboard sets our permits beside every other plumber's. Its count is the plumbing permits themselves,
-- and a year of them is about 27,000 rows over the five cities, read on prod 2026-12-04. Read a page at a
-- time from the browser that is 27 requests. This is one request and one answer.
--
-- scoreboard_permits(p_cities text[], p_since date) answers one jsonb value with two lists:
--   permits  every permit of kind plumbing filed on or after p_since in the cities asked for, grouped so a
--            name with three permits of one type on one day is one entry with a count:
--            [city, contact, permit_type, filed_on, applicant, n]
--            `contact` is the name the city wrote, trimmed, or null. `applicant` is true when a building
--            permit on the same number carries the same name or the same company key: the city wrote the
--            building's applicant on the plumbing row and not a plumber, the rule research_permits has read
--            by since *_permit_plumbing_ties. `permit_type` is the city's own type, so the browser decides
--            what counts (irrigation, gas, sewer) and can say how many it left out.
--   jobs     every commercial building permit filed on or after p_since that names a plumber, exactly as
--            research_permits names him, so the Scoreboard's commercial count is the Market's:
--            [city, plumber, filed_on, builder_name, contact]
--            `builder_name` is the name the office gave the builder, or null. `contact` is the building
--            permit's own applicant.
--
-- An empty list of cities, a null list and a null day answer two empty lists. A city listed twice counts once.
--
-- SECURITY INVOKER, so the caller's own row policies decide what is counted: a role that reads no permit
-- gets two empty lists. No table, no column, no index, no policy, and no function replaced. Idempotent.

CREATE OR REPLACE FUNCTION public.scoreboard_permits(p_cities text[], p_since date)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH asked AS (
    SELECT DISTINCT c AS city FROM unnest(p_cities) AS c WHERE c IS NOT NULL
  ),
  -- Each city reads on permits_city_kind_filed_idx, as the Market's year of permits does.
  plumbing AS (
    SELECT q.city, q.permit_number, q.permit_type, NULLIF(btrim(q.contact), '') AS contact, q.builder_key,
           COALESCE(q.issued_on, q.submitted_on) AS filed_on
    FROM public.permits q
    WHERE q.city = ANY (p_cities)
      AND q.kind = 'plumbing'
      AND COALESCE(q.issued_on, q.submitted_on) >= p_since
  ),
  named AS (
    SELECT q.city, q.contact, q.permit_type, q.filed_on,
           -- The building permit on the row's own number, by the name or by the company: one lookup on
           -- permits_number_idx. The opposite of research_permits' names_someone_else.
           EXISTS (
             SELECT 1
             FROM public.permits b
             WHERE b.city = q.city
               AND b.permit_number = q.permit_number
               AND b.kind = 'building'
               AND (public.research_name_key(b.contact) IS NOT DISTINCT FROM public.research_name_key(q.contact)
                    OR (q.builder_key IS NOT NULL AND q.builder_key = b.builder_key))
           ) AS applicant
    FROM plumbing q
  ),
  grouped AS (
    SELECT city, contact, permit_type, filed_on, applicant, count(*)::integer AS n
    FROM named
    GROUP BY city, contact, permit_type, filed_on, applicant
  ),
  jobs AS (
    SELECT r.city, r.plumber, r.filed_on, NULLIF(btrim(bd.name), '') AS builder_name, r.contact
    FROM asked a
    CROSS JOIN LATERAL public.research_permits(a.city, p_since, false) r
    JOIN public.permits p ON p.id = r.id
    LEFT JOIN public.builders bd ON bd.key = p.builder_key
    WHERE r.plumber IS NOT NULL
  )
  SELECT jsonb_build_object(
    'permits', COALESCE((SELECT jsonb_agg(jsonb_build_array(g.city, g.contact, g.permit_type, g.filed_on, g.applicant, g.n)) FROM grouped g), '[]'::jsonb),
    'jobs', COALESCE((SELECT jsonb_agg(jsonb_build_array(j.city, j.plumber, j.filed_on, j.builder_name, j.contact)) FROM jobs j), '[]'::jsonb));
$$;
COMMENT ON FUNCTION public.scoreboard_permits(text[], date) IS
  'The Scoreboard (punch list #466): one jsonb value with two lists for the cities asked for, since a day. permits: every permit of kind plumbing, grouped, as [city, contact, permit_type, filed_on, applicant, n], where applicant is true when a building permit on the same number carries the same name or company, so the name is no plumber''s. jobs: every commercial building permit that names a plumber, as research_permits names him, as [city, plumber, filed_on, builder_name, contact]. The caller''s own row policies decide what is read.';
-- A function made new takes the default grants, anon's among them.
REVOKE ALL ON FUNCTION public.scoreboard_permits(text[], date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.scoreboard_permits(text[], date) TO authenticated, service_role;
