SET lock_timeout = '3s';

-- State roll finds (punch list #454; to-dos/roll-finds/). A search of public, professional sources found an employer
-- or a company's phone for about half the people it tried on the State roll. The roll holds the state's columns only,
-- a note has no source and no check, and a Hiring card means we are recruiting the person. So a sourced find had no
-- home. This gives it one.
--
--   license_roll_finds          one fact about one license on the roll, with where it was read. One row a fact: the
--                               same fact for the same license is kept once (roll_id, kind, value_key). It is deleted
--                               with its roll row, so Leave off takes a person's finds with their rows.
--   license_roll_find_key()     a value folded for matching: ten digits for a phone, lower case for an email, letters
--                               and digits for a name or a place. The table works value_key out with it.
--   license_roll_no_contact     a person nobody here is to call. Kept beside the roll by license number and by
--                               name_key, as license_roll_left_off is: a mark on the roll row would be lost with the
--                               row, and a new rank is a new row with a new number. The person stays on the roll.
--   dev_roll_finds_load()       the dev seat's loader, a dry run then a write. It lands what is clean and counts what
--                               it holds: a match by name alone, a person marked do not contact, a license that is not
--                               on the roll, one of our own, a fact already there, and a row it refuses, with why.
--
-- What cannot be kept, by the table's own checks:
--   - a match by name alone (match_basis has no such value);
--   - a person's own cell (a phone or an email is own_company or employer, and nothing else);
--   - a fact with no source (source_url is a web address, or permit:<id> for a permit we already hold).
--
-- Who: the people who hold the Hiring switch read a find and check one, through user_can_read_license_roll(), as for
-- every roll table. Checking is the one write a signed-in person makes: verdict, right or wrong, and the database
-- stamps who and when. Nobody signed in inserts or deletes a find. A find marked wrong stays as a row, so the next
-- load does not bring it back as new. Any holder marks a person do not contact, with a note. Only a master or a dev
-- lifts the mark. Only a dev runs the loader.
--
-- Nothing reads or writes these until the screen and the dev seat's pair ship. Additive and idempotent.

-- ── The key ──────────────────────────────────────────────────────────────────────────────────────────────────────
-- Built-ins only and no SET clause, so it is immutable in fact and a generated column may use it.
CREATE OR REPLACE FUNCTION public.license_roll_find_key(p_kind text, p_value text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT CASE
    WHEN p_kind = 'phone' THEN
      CASE WHEN length(d.digits) >= 11 AND left(d.digits, 1) = '1' THEN substr(d.digits, 2, 10) ELSE left(d.digits, 10) END
    WHEN p_kind = 'email' THEN lower(btrim(coalesce(p_value, '')))
    ELSE btrim(regexp_replace(lower(coalesce(p_value, '')), '[^a-z0-9]+', ' ', 'g'))
  END
  FROM (SELECT regexp_replace(coalesce(p_value, ''), '[^0-9]', '', 'g') AS digits) d;
$$;
COMMENT ON FUNCTION public.license_roll_find_key(text, text) IS
  'State roll finds (punch list #454): a find''s value folded for matching. A phone is its ten digits, with a leading 1 dropped. An email is lower case. Anything else is lower case letters and digits with single spaces. src/lib/licenseRoll/finds.ts folds the same way.';
REVOKE EXECUTE ON FUNCTION public.license_roll_find_key(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.license_roll_find_key(text, text) TO authenticated, service_role;

-- ── The finds ────────────────────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.license_roll_finds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Leave off and the pull delete a roll row. Its finds go with it.
  roll_id uuid NOT NULL REFERENCES public.license_roll(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('employer', 'phone', 'email', 'place')),
  -- The fact as it was read: a company's name, a number, an address, a city.
  value text NOT NULL CHECK (length(btrim(value)) > 0 AND length(value) <= 300),
  value_key text GENERATED ALWAYS AS (public.license_roll_find_key(kind, value)) STORED,
  -- Whose line a phone or an email is. There is no value for a person's own, so a personal cell cannot be kept.
  owner_kind text CHECK (owner_kind IS NULL OR owner_kind IN ('own_company', 'employer')),
  -- A web page, or permit:<id> for a plumbing permit we already hold (a city feed's row in public.permits).
  source_url text NOT NULL CHECK ((source_url ~* '^https?://' OR source_url ~* '^permit:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') AND length(source_url) <= 2000),
  source_kind text NOT NULL CHECK (source_kind IN (
    'state_record', 'permit', 'company_site', 'trade_directory', 'profile', 'listing', 'review')),
  -- How the person was matched. A match by name alone is doubtful and is not a find, so it has no value here.
  match_basis text NOT NULL CHECK (match_basis IN ('license_number', 'same_person_across_classes', 'city_employer')),
  found_on date NOT NULL,
  -- The search that found it, in a few words.
  found_by text NOT NULL DEFAULT '' CHECK (length(found_by) <= 120),
  loaded_by uuid REFERENCES public.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  loaded_at timestamptz NOT NULL DEFAULT now(),
  -- Empty until a person here opens the source and checks it. Who and when are the server's (the trigger below).
  verdict text CHECK (verdict IS NULL OR verdict IN ('right', 'wrong')),
  checked_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  checked_by_name text NOT NULL DEFAULT '',
  checked_at timestamptz,
  CONSTRAINT license_roll_finds_owner_on_a_line CHECK ((kind IN ('phone', 'email')) = (owner_kind IS NOT NULL)),
  CONSTRAINT license_roll_finds_key_holds_something CHECK (length(value_key) > 0),
  CONSTRAINT license_roll_finds_checked_whole CHECK ((verdict IS NULL) = (checked_at IS NULL)),
  CONSTRAINT license_roll_finds_once UNIQUE (roll_id, kind, value_key)
);
COMMENT ON TABLE public.license_roll_finds IS
  'State roll finds (punch list #454): one fact a search of public, professional sources found about one license on the roll (an employer, a company''s phone or email, a business address or city), with the page it was read on, how the person was matched and whose line it is. Not a fact until a person here checks it: verdict is empty, then right or wrong. Deleted with its roll row. Read and checked by the Hiring switch holders; inserted only by dev_roll_finds_load().';

CREATE OR REPLACE FUNCTION public.license_roll_finds_check_stamp()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only a verdict that moved is stamped. Any other update (a user's delete setting checked_by to null) is left as it is.
  IF NEW.verdict IS DISTINCT FROM OLD.verdict THEN
    IF NEW.verdict IS NULL THEN
      NEW.checked_by := NULL;
      NEW.checked_by_name := '';
      NEW.checked_at := NULL;
    ELSE
      NEW.checked_by := auth.uid();
      NEW.checked_by_name := COALESCE((SELECT u.name FROM public.users u WHERE u.id = auth.uid()), '');
      NEW.checked_at := now();
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
COMMENT ON FUNCTION public.license_roll_finds_check_stamp() IS
  'State roll finds (punch list #454): stamps a find''s check with who and when as its verdict is set, and clears them as it is taken back, whatever the client sent.';
REVOKE EXECUTE ON FUNCTION public.license_roll_finds_check_stamp() FROM PUBLIC, anon;

DROP TRIGGER IF EXISTS license_roll_finds_check_stamp ON public.license_roll_finds;
CREATE TRIGGER license_roll_finds_check_stamp
  BEFORE UPDATE ON public.license_roll_finds
  FOR EACH ROW EXECUTE FUNCTION public.license_roll_finds_check_stamp();

ALTER TABLE public.license_roll_finds ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS license_roll_finds_select ON public.license_roll_finds;
CREATE POLICY license_roll_finds_select ON public.license_roll_finds
  FOR SELECT TO authenticated
  USING ((SELECT public.user_can_read_license_roll()));
DROP POLICY IF EXISTS license_roll_finds_update ON public.license_roll_finds;
CREATE POLICY license_roll_finds_update ON public.license_roll_finds
  FOR UPDATE TO authenticated
  USING ((SELECT public.user_can_read_license_roll()))
  WITH CHECK ((SELECT public.user_can_read_license_roll()));
REVOKE ALL ON TABLE public.license_roll_finds FROM anon;
REVOKE ALL ON TABLE public.license_roll_finds FROM authenticated;
GRANT SELECT ON TABLE public.license_roll_finds TO authenticated;
-- The verdict is the only column a signed-in person writes.
GRANT UPDATE (verdict) ON TABLE public.license_roll_finds TO authenticated;
GRANT ALL ON TABLE public.license_roll_finds TO service_role;

-- ── Do not contact ───────────────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.license_roll_no_contact (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL CHECK (source IN ('tsbpe', 'tdlr')),
  license_class text NOT NULL CHECK (length(btrim(license_class)) > 0),
  license_number text NOT NULL CHECK (length(btrim(license_number)) > 0),
  -- The roll row's name_key when the mark was set, so a new rank's new number keeps the mark.
  name_key text NOT NULL DEFAULT '',
  -- The name and license as the sheet showed them.
  shown_as text NOT NULL DEFAULT '',
  -- Why: how they asked, or who said so.
  note text NOT NULL CHECK (length(btrim(note)) > 0 AND length(note) <= 500),
  -- Who and when are the server's, whatever the client sent (license_roll_no_contact_stamp).
  noted_by uuid REFERENCES public.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  noted_by_name text NOT NULL DEFAULT '',
  noted_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT license_roll_no_contact_once UNIQUE (source, license_number)
);
CREATE INDEX IF NOT EXISTS license_roll_no_contact_name_idx ON public.license_roll_no_contact (name_key) WHERE name_key <> '';
COMMENT ON TABLE public.license_roll_no_contact IS
  'State roll finds (punch list #454): a person on the state''s roll whom nobody here is to call, with why, who marked it and when. Kept by license number and by name_key, not on the roll row, so it outlives the row and follows a new rank. The person stays on the roll; their finds are not drawn and the loader holds new ones. Set by a Hiring switch holder; lifted by a master or a dev alone.';

CREATE OR REPLACE FUNCTION public.license_roll_no_contact_stamp()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.noted_by := auth.uid();
  NEW.noted_at := now();
  NEW.noted_by_name := COALESCE((SELECT u.name FROM public.users u WHERE u.id = auth.uid()), '');
  NEW.note := btrim(NEW.note);
  RETURN NEW;
END;
$$;
COMMENT ON FUNCTION public.license_roll_no_contact_stamp() IS
  'State roll finds (punch list #454): stamps a do not contact mark with who set it, their name and the time, whatever the client sent.';
REVOKE EXECUTE ON FUNCTION public.license_roll_no_contact_stamp() FROM PUBLIC, anon;

DROP TRIGGER IF EXISTS license_roll_no_contact_stamp ON public.license_roll_no_contact;
CREATE TRIGGER license_roll_no_contact_stamp
  BEFORE INSERT ON public.license_roll_no_contact
  FOR EACH ROW EXECUTE FUNCTION public.license_roll_no_contact_stamp();

ALTER TABLE public.license_roll_no_contact ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS license_roll_no_contact_select ON public.license_roll_no_contact;
CREATE POLICY license_roll_no_contact_select ON public.license_roll_no_contact
  FOR SELECT TO authenticated
  USING ((SELECT public.user_can_read_license_roll()));
DROP POLICY IF EXISTS license_roll_no_contact_insert ON public.license_roll_no_contact;
CREATE POLICY license_roll_no_contact_insert ON public.license_roll_no_contact
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.user_can_read_license_roll()));
-- Lifting a mark is narrower than setting one: one person's slip must not undo another's promise.
DROP POLICY IF EXISTS license_roll_no_contact_delete ON public.license_roll_no_contact;
CREATE POLICY license_roll_no_contact_delete ON public.license_roll_no_contact
  FOR DELETE TO authenticated
  USING ((SELECT public.user_can_read_license_roll()) AND (SELECT public.is_master_or_dev()));
REVOKE ALL ON TABLE public.license_roll_no_contact FROM anon;
REVOKE ALL ON TABLE public.license_roll_no_contact FROM authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.license_roll_no_contact TO authenticated;
GRANT ALL ON TABLE public.license_roll_no_contact TO service_role;

-- ── The loader ───────────────────────────────────────────────────────────────────────────────────────────────────
-- One call takes p, an object whose rows is a JSON list of up to 500 finds. Each row names its license (roll_id, or license_class and
-- license_number with source, tsbpe when left out) and carries kind, value, owner_kind, source_url, source_kind,
-- match_basis, found_on and found_by. A dry run writes nothing and answers the same counts the write would land, so
-- the dev seat can hash one and hold the other to it. The answer names no person: a refusal is a row's place in the
-- list and a reason.
CREATE OR REPLACE FUNCTION public.dev_roll_finds_load(p jsonb, p_dry_run boolean DEFAULT true)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  -- The dev seat posts { p, p_dry_run } and hashes p, so the list rides inside p as rows.
  p_rows jsonb := CASE WHEN jsonb_typeof(p) = 'object' THEN p -> 'rows' END;
  v_judged jsonb;
  v_out jsonb;
  v_landed integer := 0;
BEGIN
  IF NOT public.is_dev() THEN
    RAISE EXCEPTION 'Only a dev loads finds onto the state roll.' USING ERRCODE = '42501';
  END IF;
  -- A definer function runs past the row fences, so it holds them itself.
  IF public.is_read_only() THEN
    RAISE EXCEPTION 'A training account cannot load finds onto the state roll.' USING ERRCODE = '42501';
  END IF;
  IF public.is_digital_twin() THEN
    RAISE EXCEPTION 'A digital twin cannot load finds onto the state roll.' USING ERRCODE = '42501';
  END IF;
  IF public.caller_is_archived() THEN
    RAISE EXCEPTION 'An archived account cannot load finds onto the state roll.' USING ERRCODE = '42501';
  END IF;
  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' OR jsonb_array_length(p_rows) = 0 THEN
    RAISE EXCEPTION 'rows must be a list of finds, with at least one.' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_rows) > 500 THEN
    RAISE EXCEPTION 'At most 500 rows a call. Send the rest in the next.' USING ERRCODE = '22023';
  END IF;

  WITH raw AS (
    SELECT t.ord::int AS ord, CASE WHEN jsonb_typeof(t.e) = 'object' THEN t.e ELSE '{}'::jsonb END AS r
    FROM jsonb_array_elements(p_rows) WITH ORDINALITY AS t(e, ord)
  ), f AS (
    SELECT ord,
      NULLIF(btrim(COALESCE(r ->> 'roll_id', '')), '') AS roll_id_text,
      COALESCE(NULLIF(btrim(COALESCE(r ->> 'source', '')), ''), 'tsbpe') AS source,
      btrim(COALESCE(r ->> 'license_class', '')) AS license_class,
      btrim(COALESCE(r ->> 'license_number', '')) AS license_number,
      btrim(COALESCE(r ->> 'kind', '')) AS kind,
      btrim(COALESCE(r ->> 'value', '')) AS value,
      NULLIF(btrim(COALESCE(r ->> 'owner_kind', '')), '') AS owner_kind,
      btrim(COALESCE(r ->> 'source_url', '')) AS source_url,
      btrim(COALESCE(r ->> 'source_kind', '')) AS source_kind,
      btrim(COALESCE(r ->> 'match_basis', '')) AS match_basis,
      btrim(COALESCE(r ->> 'found_on', '')) AS found_on,
      left(btrim(COALESCE(r ->> 'found_by', '')), 120) AS found_by
    FROM raw
  ), keyed AS (
    SELECT f.*, public.license_roll_find_key(f.kind, f.value) AS key FROM f
  ), shaped AS (
    SELECT k.*,
      CASE
        WHEN k.kind NOT IN ('employer', 'phone', 'email', 'place') THEN 'kind is not employer, phone, email or place'
        WHEN k.value = '' THEN 'value is empty'
        WHEN length(k.value) > 300 THEN 'value is over 300 characters'
        WHEN k.key = '' THEN 'value holds nothing to match on'
        WHEN k.kind = 'phone' AND length(k.key) <> 10 THEN 'a phone needs ten digits'
        WHEN k.kind = 'email' AND k.value !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN 'an email needs an address'
        WHEN (k.source_url !~* '^https?://' AND k.source_url !~* '^permit:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') OR length(k.source_url) > 2000 THEN 'source_url is not a web address or permit:<id>'
        WHEN k.source_kind NOT IN ('state_record', 'permit', 'company_site', 'trade_directory', 'profile', 'listing', 'review') THEN 'source_kind is not one the table keeps'
        WHEN k.match_basis NOT IN ('license_number', 'same_person_across_classes', 'city_employer', 'name_only') THEN 'match_basis is not one the table keeps'
        WHEN k.kind IN ('phone', 'email') AND k.owner_kind IS NULL THEN 'a phone or an email says whose line it is: own_company or employer'
        WHEN k.kind IN ('phone', 'email') AND k.owner_kind NOT IN ('own_company', 'employer') THEN 'owner_kind is not own_company or employer'
        WHEN k.kind NOT IN ('phone', 'email') AND k.owner_kind IS NOT NULL THEN 'only a phone or an email carries owner_kind'
        WHEN k.found_on !~ '^[0-9]{4}-((0[13578]|1[02])-(0[1-9]|[12][0-9]|3[01])|(0[469]|11)-(0[1-9]|[12][0-9]|30)|02-(0[1-9]|[12][0-9]))$' THEN 'found_on is not a day, YYYY-MM-DD'
        WHEN substr(k.found_on, 6, 5) = '02-29' AND substr(k.found_on, 1, 4)::int % 4 <> 0 THEN 'found_on is not a day, YYYY-MM-DD'
        WHEN k.roll_id_text IS NOT NULL AND k.roll_id_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN 'roll_id is not an id'
        WHEN k.roll_id_text IS NULL AND (k.license_class = '' OR k.license_number = '') THEN 'the row names no license: roll_id, or license_class and license_number'
        ELSE NULL
      END AS shape_why
    FROM keyed k
  ), safe AS (
    -- A CASE is evaluated in order, so a value that failed its shape is never cast.
    SELECT s.*,
      CASE WHEN s.shape_why IS NULL AND s.roll_id_text IS NOT NULL THEN s.roll_id_text::uuid END AS roll_uuid,
      CASE WHEN s.shape_why IS NULL THEN s.found_on::date END AS found_day
    FROM shaped s
  ), met AS (
    SELECT s.*,
      COALESCE(r1.id, r2.id) AS rid,
      COALESCE(r1.ours, r2.ours, false) AS ours,
      COALESCE(r1.source, r2.source) AS r_source,
      COALESCE(r1.license_number, r2.license_number) AS r_number,
      COALESCE(r1.name_key, r2.name_key) AS r_name_key
    FROM safe s
    LEFT JOIN public.license_roll r1 ON s.roll_uuid IS NOT NULL AND r1.id = s.roll_uuid
    LEFT JOIN public.license_roll r2 ON s.roll_uuid IS NULL AND s.shape_why IS NULL
      AND r2.source = s.source AND r2.license_class = s.license_class AND r2.license_number = s.license_number
  ), staged AS (
    SELECT m.*,
      COALESCE(m.shape_why, CASE WHEN m.found_day > current_date THEN 'found_on is a day to come' END) AS why,
      CASE
        WHEN m.shape_why IS NOT NULL OR m.found_day > current_date THEN 'refused'
        WHEN m.match_basis = 'name_only' THEN 'doubtful'
        WHEN m.rid IS NULL THEN 'not_on_roll'
        WHEN m.ours THEN 'ours'
        WHEN EXISTS (
          SELECT 1 FROM public.license_roll_no_contact n
          WHERE (n.source = m.r_source AND n.license_number = m.r_number) OR (n.name_key <> '' AND n.name_key = m.r_name_key)
        ) THEN 'no_contact'
        ELSE 'candidate'
      END AS stage
    FROM met m
  ), ranked AS (
    -- One row a fact. Of two sources for one fact, the strongest is kept, then the first in the list.
    SELECT s.*,
      CASE WHEN s.stage = 'candidate' THEN row_number() OVER (
        PARTITION BY s.stage, s.rid, s.kind, s.key
        ORDER BY CASE s.source_kind
          WHEN 'state_record' THEN 1 WHEN 'permit' THEN 2 WHEN 'company_site' THEN 3 WHEN 'trade_directory' THEN 4
          WHEN 'profile' THEN 5 WHEN 'listing' THEN 6 ELSE 7 END, s.ord) END AS rn
    FROM staged s
  ), judged AS (
    SELECT r.*,
      CASE
        WHEN r.stage <> 'candidate' THEN r.stage
        WHEN EXISTS (SELECT 1 FROM public.license_roll_finds x WHERE x.roll_id = r.rid AND x.kind = r.kind AND x.value_key = r.key) THEN 'already_there'
        WHEN r.rn > 1 THEN 'second_source'
        ELSE 'ready'
      END AS outcome
    FROM ranked r
  )
  SELECT jsonb_agg(jsonb_build_object(
      'ord', j.ord, 'outcome', j.outcome, 'why', j.why, 'roll_id', j.rid, 'kind', j.kind, 'value', j.value,
      'owner_kind', j.owner_kind, 'source_url', j.source_url, 'source_kind', j.source_kind,
      'match_basis', j.match_basis, 'found_on', j.found_on, 'found_by', j.found_by) ORDER BY j.ord)
  INTO v_judged
  FROM judged j;

  SELECT jsonb_build_object(
    'read', count(*),
    'ready', count(*) FILTER (WHERE j ->> 'outcome' = 'ready'),
    'people', count(DISTINCT j ->> 'roll_id') FILTER (WHERE j ->> 'outcome' = 'ready'),
    'by_kind', jsonb_build_object(
      'employer', count(*) FILTER (WHERE j ->> 'outcome' = 'ready' AND j ->> 'kind' = 'employer'),
      'phone', count(*) FILTER (WHERE j ->> 'outcome' = 'ready' AND j ->> 'kind' = 'phone'),
      'email', count(*) FILTER (WHERE j ->> 'outcome' = 'ready' AND j ->> 'kind' = 'email'),
      'place', count(*) FILTER (WHERE j ->> 'outcome' = 'ready' AND j ->> 'kind' = 'place')),
    'held', jsonb_build_object(
      'already_there', count(*) FILTER (WHERE j ->> 'outcome' = 'already_there'),
      'second_source', count(*) FILTER (WHERE j ->> 'outcome' = 'second_source'),
      'doubtful', count(*) FILTER (WHERE j ->> 'outcome' = 'doubtful'),
      'no_contact', count(*) FILTER (WHERE j ->> 'outcome' = 'no_contact'),
      'not_on_roll', count(*) FILTER (WHERE j ->> 'outcome' = 'not_on_roll'),
      'ours', count(*) FILTER (WHERE j ->> 'outcome' = 'ours'),
      'refused', count(*) FILTER (WHERE j ->> 'outcome' = 'refused')),
    -- The rows held for a reason a person can act on, by their place in the list. At most 50 of each.
    'refusals', COALESCE((SELECT jsonb_agg(jsonb_build_object('row', (x ->> 'ord')::int, 'why', x ->> 'why') ORDER BY (x ->> 'ord')::int)
      FROM (SELECT y AS x FROM jsonb_array_elements(v_judged) y WHERE y ->> 'outcome' = 'refused' ORDER BY (y ->> 'ord')::int LIMIT 50) q), '[]'::jsonb),
    'not_on_roll_rows', COALESCE((SELECT jsonb_agg((x ->> 'ord')::int ORDER BY (x ->> 'ord')::int)
      FROM (SELECT y AS x FROM jsonb_array_elements(v_judged) y WHERE y ->> 'outcome' = 'not_on_roll' ORDER BY (y ->> 'ord')::int LIMIT 50) q), '[]'::jsonb))
  INTO v_out
  FROM jsonb_array_elements(v_judged) j;

  IF p_dry_run THEN
    RETURN v_out || jsonb_build_object('dry_run', true);
  END IF;

  INSERT INTO public.license_roll_finds (roll_id, kind, value, owner_kind, source_url, source_kind, match_basis, found_on, found_by, loaded_by)
  SELECT (j ->> 'roll_id')::uuid, j ->> 'kind', j ->> 'value', j ->> 'owner_kind', j ->> 'source_url', j ->> 'source_kind',
         j ->> 'match_basis', (j ->> 'found_on')::date, j ->> 'found_by', auth.uid()
  FROM jsonb_array_elements(v_judged) j
  WHERE j ->> 'outcome' = 'ready'
  ORDER BY (j ->> 'ord')::int
  ON CONFLICT (roll_id, kind, value_key) DO NOTHING;
  GET DIAGNOSTICS v_landed = ROW_COUNT;

  RETURN v_out || jsonb_build_object('dry_run', false, 'landed', v_landed);
END;
$$;
COMMENT ON FUNCTION public.dev_roll_finds_load(jsonb, boolean) IS
  'State roll finds (punch list #454): the dev seat''s loader, a dry run then a write, devs only, never a training account, a twin or an archived account. Takes p, an object whose rows is a JSON list of up to 500 finds, each naming its license by roll_id or by class and number. Lands the clean ones onto license_roll_finds and counts what it holds: a match by name alone, a person marked do not contact, a license not on the roll, one of our own, a fact already there, a second source for one fact, and a row it refuses with why. The answer names no person.';
REVOKE EXECUTE ON FUNCTION public.dev_roll_finds_load(jsonb, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dev_roll_finds_load(jsonb, boolean) TO authenticated, service_role;

SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
