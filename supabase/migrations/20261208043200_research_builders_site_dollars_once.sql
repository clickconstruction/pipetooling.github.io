SET lock_timeout = '3s';

-- v2.9521: Builders: one job's dollars count once across a site's buildings and units (punch list #465, finding 1030,
-- the narrow fold, which the owner answered for on 2026-12-07).
--
-- Finding 896's own row still counted one value four times after *_research_builders_job_dollars_once: the city
-- filed the job at one street address and again at that address with a unit after it, three times over. The first
-- rule folds permits at one address_key, so each of the four addresses carried the value.
--
-- The rule now, in two steps. Step one is the first rule, unchanged: of the permits of one key, in one city, at one
-- address_key, that declare the same value, the newest by its day carries, and the lowest id breaks a tie
-- (`carries_at_address`). Step two is new: of those carriers, the ones filed on the same day at one street address,
-- whatever building or unit ends it, carry once, on the lowest id. The street address is the address_key with every
-- trailing ` unit X` and ` bldg X` taken off. Those are the two tails the feeds write today.
--
-- What does not fold, so the fold stays narrow:
--   * Another street number is another site. Tract homes and a job next door each count.
--   * Another day is another sum, unless the address is the very same (step one).
--   * A permit with no address_key stands alone, and a zero or a blank adds nothing, as before.
--   * A suite, a floor or any other tail is not taken off.
--
-- What does not change: the names, the arguments and the shapes of both functions (replaced in place, so the client
-- on main reads the new sums and the types need no regen), and permits, open, last_permit_on, the plumber, our bids,
-- the mark and declared_permits, column for column. No permit a step-one rule left out starts to carry.
--
-- research_builder_contacts takes the rule word for word, so the dollars sit on the line the carrying permit was
-- filed under and the lines of a key still add up to its row in research_builders_v2. The bed holds the two together
-- (supabase/tests/permit_skim).
--
-- Both stay SECURITY INVOKER with their grants, said again below so this file reads whole. No table, no column, no
-- index, no policy. Idempotent.

CREATE OR REPLACE FUNCTION public.research_builders_v2(p_cities text[])
RETURNS TABLE (
  key text,
  name text,
  sample_contact text,
  kind text,
  mark text,
  mark_reason text,
  mark_by_name text,
  mark_at timestamptz,
  permits integer,
  open integer,
  last_permit_on date,
  plumber text,
  plumber_jobs integer,
  bids integer,
  won integer,
  last_bid_on date,
  declared numeric,
  declared_permits integer,
  cities text[]
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH filed AS (
    SELECT q.id, q.builder_key, q.contact, q.permit_number, q.address_key, q.city, COALESCE(q.issued_on, q.submitted_on) AS filed_on,
           COALESCE(q.submitted_on, q.issued_on) - 30 AS plumbing_from,
           q.declared_value,
           -- One job's dollars count once (finding 896): of a name's permits at one address that declare the same
           -- value, the newest carries it. A permit with no address stands alone.
           (COALESCE(q.declared_value > 0, false)
            AND row_number() OVER (PARTITION BY q.builder_key, q.city, COALESCE(q.address_key, q.id::text), q.declared_value
                                   ORDER BY COALESCE(q.issued_on, q.submitted_on) DESC NULLS LAST, q.id) = 1) AS carries_at_address
    FROM public.permits q
    WHERE q.city = ANY (p_cities) AND q.kind = 'building' AND NOT q.residential AND q.builder_key IS NOT NULL
      AND COALESCE(q.issued_on, q.submitted_on) >= public.app_today() - 365
  ),
  mine AS (
    SELECT f.id, f.builder_key, f.contact, f.permit_number, f.address_key, f.city, f.filed_on, f.plumbing_from, f.declared_value,
           -- And once across a site's buildings and units (finding 1030): of those carriers, the ones filed on one day
           -- at one street address, whatever ` unit X` or ` bldg X` ends it, carry once, on the lowest id.
           (f.carries_at_address
            AND row_number() OVER (PARTITION BY f.builder_key, f.city,
                                                COALESCE(regexp_replace(f.address_key, '(\s+(unit|bldg)\s+\S+)+$', ''), f.id::text),
                                                f.declared_value, f.filed_on, f.carries_at_address
                                   ORDER BY f.id) = 1) AS carries
    FROM filed f
  ),
  -- The plumbing permits of each of those building permits' own jobs, as research_permits pairs them:
  -- on the number, or at the address when the two are one job, and no older than 30 days before it.
  -- Two joins, each on an index; UNION keeps a permit found both ways once.
  plumb_pairs AS (
    SELECT m.id AS building_id, pl.id AS plumbing_id
    FROM mine m
    JOIN public.permits pl
      ON pl.city = m.city AND pl.permit_number = m.permit_number AND pl.kind = 'plumbing' AND public.permit_is_building_plumbing(pl.permit_type)
     AND COALESCE(pl.issued_on, pl.submitted_on) >= m.plumbing_from
    UNION
    SELECT m.id, pl.id
    FROM mine m
    JOIN public.permits pl
      ON pl.city = m.city AND pl.address_key = m.address_key AND pl.kind = 'plumbing' AND public.permit_is_building_plumbing(pl.permit_type)
     AND COALESCE(pl.issued_on, pl.submitted_on) >= m.plumbing_from
     AND public.permit_address_plumbing_counts(m.city, m.builder_key, pl.builder_key)
  ),
  plumb AS (
    SELECT m.id, m.builder_key, pl.contact AS plumber,
           (pl.contact IS NOT NULL
            AND public.research_name_key(pl.contact) IS DISTINCT FROM public.research_name_key(m.contact)
            AND (pl.builder_key IS NULL OR pl.builder_key IS DISTINCT FROM m.builder_key)) AS named
    FROM plumb_pairs pp
    JOIN mine m ON m.id = pp.building_id
    JOIN public.permits pl ON pl.id = pp.plumbing_id
  ),
  taken AS (
    SELECT DISTINCT id FROM plumb
  ),
  per AS (
    SELECT m.builder_key,
           count(*)::integer AS permits,
           count(*) FILTER (WHERE t.id IS NULL)::integer AS open,
           max(m.filed_on) AS last_permit_on,
           (array_agg(m.contact ORDER BY m.filed_on DESC NULLS LAST))[1] AS sample_contact,
           -- The dollars the filers declared, a job's value once. A blank and a zero are no number: such a permit
           -- counts and adds nothing. declared_permits still counts every permit that declares some.
           sum(m.declared_value) FILTER (WHERE m.carries) AS declared,
           count(*) FILTER (WHERE m.declared_value > 0)::integer AS declared_permits,
           array_agg(DISTINCT m.city ORDER BY m.city) AS cities
    FROM mine m
    LEFT JOIN taken t ON t.id = m.id
    GROUP BY m.builder_key
  ),
  used AS (
    SELECT builder_key, plumber, count(DISTINCT id)::integer AS jobs,
           row_number() OVER (PARTITION BY builder_key ORDER BY count(DISTINCT id) DESC, plumber) AS rn
    FROM plumb
    WHERE named
    GROUP BY builder_key, plumber
  ),
  -- Our bids that count (public.research_bid_counts), each under the names it counts under
  -- (public.research_bid_party_key). The day is the company calendar's, as the window's is.
  named_bids AS (
    SELECT b.id, b.outcome, (b.created_at AT TIME ZONE 'America/Chicago')::date AS bid_on,
           public.research_bid_party_key(c.name) AS customer_key,
           public.research_bid_party_key(g.name) AS gc_key
    FROM public.bids b
    LEFT JOIN public.customers c ON c.id = b.customer_id
    LEFT JOIN public.bids_gc_builders g ON g.id = b.gc_builder_id
    WHERE public.research_bid_counts(b.project_name, b.created_at)
  ),
  -- Our bids with each name, by the customer's name or the legacy builder's: two equal joins the
  -- planner can hash, in place of one on an OR that compared every builder with every bid.
  our_bids AS (
    SELECT p.builder_key, nb.id, nb.outcome, nb.bid_on
    FROM per p
    JOIN named_bids nb ON nb.customer_key = p.builder_key
    UNION
    SELECT p.builder_key, nb.id, nb.outcome, nb.bid_on
    FROM per p
    JOIN named_bids nb ON nb.gc_key = p.builder_key
  ),
  ours AS (
    SELECT ob.builder_key,
           count(DISTINCT ob.id)::integer AS bids,
           count(DISTINCT ob.id) FILTER (WHERE ob.outcome IN ('won', 'started_or_complete'))::integer AS won,
           max(ob.bid_on) AS last_bid_on
    FROM our_bids ob
    GROUP BY ob.builder_key
  ),
  marks AS (
    SELECT DISTINCT ON (m.builder_key) m.builder_key, m.mark, m.reason, m.marked_by, m.marked_at
    FROM public.builder_marks m
    ORDER BY m.builder_key, m.marked_at DESC
  )
  SELECT p.builder_key, bd.name, p.sample_contact, bd.kind,
         NULLIF(mk.mark, 'none'),
         CASE WHEN mk.mark IS NULL OR mk.mark = 'none' THEN NULL ELSE mk.reason END,
         CASE WHEN mk.mark IS NULL OR mk.mark = 'none' THEN NULL ELSE mu.name END,
         CASE WHEN mk.mark IS NULL OR mk.mark = 'none' THEN NULL ELSE mk.marked_at END,
         p.permits, p.open, p.last_permit_on,
         u.plumber, COALESCE(u.jobs, 0),
         COALESCE(o.bids, 0), COALESCE(o.won, 0), o.last_bid_on,
         p.declared, p.declared_permits, p.cities
  FROM per p
  LEFT JOIN public.builders bd ON bd.key = p.builder_key
  LEFT JOIN marks mk ON mk.builder_key = p.builder_key
  LEFT JOIN public.users mu ON mu.id = mk.marked_by
  LEFT JOIN used u ON u.builder_key = p.builder_key AND u.rn = 1
  LEFT JOIN ours o ON o.builder_key = p.builder_key
  ORDER BY p.permits DESC, p.last_permit_on DESC NULLS LAST, p.builder_key;
$$;
COMMENT ON FUNCTION public.research_builders_v2(text[]) IS
  'Permits, Builders (punch list #465): every name on the commercial building permits of twelve months in the cities asked for, one row a name over all of them, with what research_builders gives a name in one city (its permits, the ones with no plumbing permit yet, the plumber it uses most, the office''s mark, our bids with it) and three more: declared, the dollars declared on those permits with one job''s value counted once (of the permits of one name at one address that declare the same value, the newest carries it, and of those the ones filed on one day at one street address, whatever unit or building ends it, carry once; null when none declares any), declared_permits, how many declare some, and cities, where they are. One city asked for is research_builders of that city, column for column.';
REVOKE ALL ON FUNCTION public.research_builders_v2(text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.research_builders_v2(text[]) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.research_builder_contacts(p_cities text[])
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH filed AS (
    SELECT q.id, q.builder_key, NULLIF(btrim(q.contact), '') AS contact, q.permit_number, q.address_key, q.city,
           COALESCE(q.issued_on, q.submitted_on) AS filed_on,
           COALESCE(q.submitted_on, q.issued_on) - 30 AS plumbing_from,
           q.declared_value,
           -- research_builders_v2's own rule, word for word: the newest of a name's permits at one address with one
           -- value carries the dollars, so the line that permit is filed under holds them and the lines still add up.
           (COALESCE(q.declared_value > 0, false)
            AND row_number() OVER (PARTITION BY q.builder_key, q.city, COALESCE(q.address_key, q.id::text), q.declared_value
                                   ORDER BY COALESCE(q.issued_on, q.submitted_on) DESC NULLS LAST, q.id) = 1) AS carries_at_address
    FROM public.permits q
    WHERE q.city = ANY (p_cities) AND q.kind = 'building' AND NOT q.residential AND q.builder_key IS NOT NULL
      AND COALESCE(q.issued_on, q.submitted_on) >= public.app_today() - 365
  ),
  mine AS (
    SELECT f.id, f.builder_key, f.contact, f.permit_number, f.address_key, f.city, f.filed_on, f.plumbing_from, f.declared_value,
           -- And its second step, word for word: of those carriers, the ones filed on one day at one street address,
           -- whatever ` unit X` or ` bldg X` ends it, carry once, on the lowest id.
           (f.carries_at_address
            AND row_number() OVER (PARTITION BY f.builder_key, f.city,
                                                COALESCE(regexp_replace(f.address_key, '(\s+(unit|bldg)\s+\S+)+$', ''), f.id::text),
                                                f.declared_value, f.filed_on, f.carries_at_address
                                   ORDER BY f.id) = 1) AS carries
    FROM filed f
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
           -- The dollars the filers declared, a job's value once, on the line its newest permit is filed under.
           sum(m.declared_value) FILTER (WHERE m.carries) AS declared,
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
  'Permits, Builders, the People side (punch list #465): research_builders_v2''s own permits, the commercial building permits of twelve months in the cities asked for, counted by the company''s key and the line the city wrote, as one jsonb value {"lines": [{key, contact, permits, open, last_permit_on, declared, declared_permits, cities}]}. The lines of a key add up to its row in research_builders_v2: one job''s dollars count once there, across a site''s buildings and units too, and here they sit on the line the carrying permit was filed under. The line is not split here: the browser splits it into its person and its company with contactParts, the one copy of that rule. The caller''s own row policies decide what is counted.';
REVOKE ALL ON FUNCTION public.research_builder_contacts(text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.research_builder_contacts(text[]) TO authenticated, service_role;
