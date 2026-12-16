SET lock_timeout = '3s';

-- v2.9261 — Builders: the dollars declared, and every city in one read (punch list #465, step 1, the
-- migration alone, before its client).
--
-- The owner's second purpose for the card: see who holds the work, ours or not. Builders reads one city at
-- a time and counts permits. A share of the dollars needs the dollars, and a company's whole book needs
-- every city at once.
--
-- research_builders_v2(p_cities text[]) is research_builders(p_city) as *_permit_building_plumbing_only
-- left it, with three changes and no other:
--   1. It takes the cities as a list, so one call reads one city or all of them. A name is one row over
--      every city asked for. The list is met with = ANY, so each city still reads on
--      permits_city_kind_filed_idx as the one city did.
--   2. `declared`, the sum of declared_value over the name's commercial building permits in the window,
--      and `declared_permits`, how many of them declare one. A blank and a zero are no number: null and 0
--      for a name whose permits declare nothing, so the client can say so in place of a share of zero.
--   3. `cities`, the cities the name's permits are in, in order.
--
-- A new name, not a replacement: a function's return cannot change in place, and the client on main calls
-- research_builders(text) until the next PR. The old function is left exactly as it is; a later migration
-- drops it once no client reads it. One city of the new read is the old read column for column, and the
-- bed holds the two together (supabase/tests/permit_skim).
--
-- SECURITY INVOKER as the old one, so the caller's own row policies decide what is counted. No table, no
-- column, no index, no policy. Idempotent.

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
  WITH mine AS (
    SELECT q.id, q.builder_key, q.contact, q.permit_number, q.address_key, q.city, COALESCE(q.issued_on, q.submitted_on) AS filed_on,
           COALESCE(q.submitted_on, q.issued_on) - 30 AS plumbing_from,
           q.declared_value
    FROM public.permits q
    WHERE q.city = ANY (p_cities) AND q.kind = 'building' AND NOT q.residential AND q.builder_key IS NOT NULL
      AND COALESCE(q.issued_on, q.submitted_on) >= public.app_today() - 365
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
           -- The dollars the filers declared. A blank and a zero are no number: such a permit counts and adds nothing.
           sum(m.declared_value) FILTER (WHERE m.declared_value > 0) AS declared,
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
  'Permits, Builders (punch list #465): every name on the commercial building permits of twelve months in the cities asked for, one row a name over all of them, with what research_builders gives a name in one city (its permits, the ones with no plumbing permit yet, the plumber it uses most, the office''s mark, our bids with it) and three more: declared, the dollars declared on those permits (null when none declares any), declared_permits, how many declare some, and cities, where they are. One city asked for is research_builders of that city, column for column.';
-- A function made new takes the default grants, anon's among them.
REVOKE ALL ON FUNCTION public.research_builders_v2(text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.research_builders_v2(text[]) TO authenticated, service_role;
