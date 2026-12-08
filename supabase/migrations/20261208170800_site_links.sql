SET lock_timeout = '3s';

-- Punch list #439, the link (the owner's nine picks of 2026-12-07): a link to one site's papers that someone can
-- send. The link carries an id made by chance and never the site's address, so nothing can be worked back out of
-- it, and it opens only for a signed-in person who already reaches the same list by Find by site.
--
--   1. site_links: one row a site, made at the first Copy a link. The id, the site (an address by its cleaned key,
--      with the address as written and its development when it has one), who first made the link and when.
--      Opens are not kept. A link lasts as long as its row: nothing expires it.
--   2. No one reads or writes the table directly: a row holds an address, and a reader who still owes a secret
--      site's paper must be shown nothing of it. Two functions are the only doors.
--   3. site_link_make(address, key, development): the caller has the Agreements tab. Answers the site's id, making
--      the row when there is none. A person in training copies a link that exists and makes none: the blanket
--      statement trigger refuses their insert.
--   4. site_link_open(id): what the page may draw. To a caller without the tab, the same answer for every id, real
--      or not. To a caller with the tab: none when the id names no site, owes_paper with nothing of the site when
--      secrecy is on for it and the caller holds no signed copy of its paper, else the site.
--
-- Nothing here changes a row policy of any other table: the hold on a reader who owes a paper is this function's
-- answer and the screen's, as the job's own prompt is.

CREATE TABLE IF NOT EXISTS public.site_links (
  id text PRIMARY KEY,
  address_key text NOT NULL,
  address text NOT NULL,
  development_id uuid REFERENCES public.developments(id) ON DELETE SET NULL,
  made_by uuid DEFAULT auth.uid() REFERENCES public.users(id) ON DELETE SET NULL,
  made_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT site_links_id_shape CHECK (id ~ '^[a-z2-9]{12}$'),
  CONSTRAINT site_links_key_words CHECK (btrim(address_key) <> '' AND char_length(address_key) <= 300),
  CONSTRAINT site_links_address_words CHECK (btrim(address) <> '' AND char_length(address) <= 300)
);

CREATE UNIQUE INDEX IF NOT EXISTS site_links_address_key_key ON public.site_links (address_key);
CREATE INDEX IF NOT EXISTS site_links_development_id_idx ON public.site_links (development_id) WHERE development_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS site_links_made_by_idx ON public.site_links (made_by) WHERE made_by IS NOT NULL;

ALTER TABLE public.site_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.site_links FROM PUBLIC, anon, authenticated;

COMMENT ON TABLE public.site_links IS
  'Punch list #439: the id a link to one site''s papers carries, made by chance at the first Copy a link. One row a site by its cleaned address key. Read and written only through site_link_make and site_link_open: a row holds an address.';

-- Whether the caller has the Agreements tab, which is who reaches a site's list by Find by site today: the four
-- office roles and an estimator (canSeeAgreements, src/lib/documents/agreementsLedger.ts). Never a digital twin.
CREATE OR REPLACE FUNCTION public.site_link_caller_has_tab()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.id = (SELECT auth.uid())
      AND u.role::text IN ('dev', 'master_technician', 'assistant', 'controller', 'estimator')
      AND u.archived_at IS NULL
      AND NOT COALESCE(u.is_digital_twin, false)
  );
$$;

REVOKE ALL ON FUNCTION public.site_link_caller_has_tab() FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON FUNCTION public.site_link_caller_has_tab() IS
  'Punch list #439, internal: true when the signed-in account has the Agreements tab. Granted to nobody.';

-- Twelve characters made by chance, from 32 letters and digits: no i, l, 0 or 1, which read as each other. A byte is 256 values
-- and 256 divides by 32, so no character is likelier than another.
CREATE OR REPLACE FUNCTION public.site_link_new_id()
RETURNS text
LANGUAGE sql VOLATILE
SET search_path = public
AS $$
  SELECT string_agg(substr('abcdefghjkmnopqrstuvwxyz23456789', 1 + (get_byte(b.bytes, i) % 32), 1), '' ORDER BY i)
  FROM (SELECT extensions.gen_random_bytes(12) AS bytes) b, generate_series(0, 11) AS i;
$$;

REVOKE ALL ON FUNCTION public.site_link_new_id() FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON FUNCTION public.site_link_new_id() IS
  'Punch list #439, internal: a new id for a site''s link, twelve letters and digits made by chance. Granted to nobody.';

-- The site's id, made when there is none. The address as written and the development are kept as first given.
CREATE OR REPLACE FUNCTION public.site_link_make(p_address text, p_address_key text, p_development_id uuid DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_key text := btrim(COALESCE(p_address_key, ''));
  v_address text := btrim(COALESCE(p_address, ''));
  v_id text;
BEGIN
  IF NOT public.site_link_caller_has_tab() THEN
    RAISE EXCEPTION 'Your login may not make a link to a site.' USING ERRCODE = '42501';
  END IF;
  IF v_key = '' OR v_address = '' OR char_length(v_key) > 300 OR char_length(v_address) > 300 THEN
    RAISE EXCEPTION 'A link needs the site''s address.' USING ERRCODE = '22023';
  END IF;
  SELECT l.id INTO v_id FROM public.site_links l WHERE l.address_key = v_key;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;
  -- A second press at the same moment loses the race and reads the winner's id. An id that is taken is drawn again.
  FOR i IN 1..5 LOOP
    BEGIN
      INSERT INTO public.site_links (id, address_key, address, development_id, made_by)
      VALUES (public.site_link_new_id(), v_key, v_address,
              (SELECT d.id FROM public.developments d WHERE d.id = p_development_id), (SELECT auth.uid()))
      ON CONFLICT (address_key) DO NOTHING
      RETURNING id INTO v_id;
      IF v_id IS NULL THEN SELECT l.id INTO v_id FROM public.site_links l WHERE l.address_key = v_key; END IF;
      RETURN v_id;
    EXCEPTION WHEN unique_violation THEN
      NULL;
    END;
  END LOOP;
  RAISE EXCEPTION 'The link could not be made. Press Copy a link again.' USING ERRCODE = '40001';
END $$;

REVOKE ALL ON FUNCTION public.site_link_make(text, text, uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.site_link_make(text, text, uuid) TO authenticated;

COMMENT ON FUNCTION public.site_link_make(text, text, uuid) IS
  'Punch list #439: the id of a site''s link, made by chance when the site has none. For the accounts with the Agreements tab. Keeps who first made it and when.';

-- What the page may draw for an id. The states: not_yours, none, owes_paper, open.
CREATE OR REPLACE FUNCTION public.site_link_open(p_id text)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_link public.site_links%ROWTYPE;
  v_keys text[];
  v_secret uuid[];
  v_owed uuid[];
  v_development jsonb;
BEGIN
  -- The same answer for every id, real or not: a caller without the tab learns nothing by trying ids.
  IF NOT public.site_link_caller_has_tab() THEN
    RETURN jsonb_build_object('state', 'not_yours');
  END IF;
  SELECT * INTO v_link FROM public.site_links l WHERE l.id = btrim(COALESCE(p_id, ''));
  IF NOT FOUND THEN
    RETURN jsonb_build_object('state', 'none');
  END IF;
  v_keys := public.site_secrecy_keys(v_link.address_key);
  -- Secrecy that is on for the site: on its development, or on any spelling that is one place with its address.
  SELECT COALESCE(array_agg(s.id), '{}'::uuid[]) INTO v_secret
  FROM public.site_secrecy s
  WHERE s.turned_off_at IS NULL
    AND ((v_link.development_id IS NOT NULL AND s.development_id = v_link.development_id) OR s.address_key = ANY (v_keys));
  SELECT COALESCE(array_agg(x), '{}'::uuid[]) INTO v_owed
  FROM unnest(v_secret) AS x
  WHERE NOT public.site_paper_covers_user(x, (SELECT auth.uid()));
  IF cardinality(v_owed) > 0 THEN
    -- Nothing of the site before the signature: no address, no name, no key.
    RETURN jsonb_build_object('state', 'owes_paper');
  END IF;
  SELECT jsonb_build_object('id', d.id, 'name', d.name) INTO v_development FROM public.developments d WHERE d.id = v_link.development_id;
  RETURN jsonb_build_object(
    'state', 'open',
    'address', v_link.address,
    'keys', to_jsonb(v_keys),
    'development', v_development,
    'secret', cardinality(v_secret) > 0
  );
END $$;

REVOKE ALL ON FUNCTION public.site_link_open(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.site_link_open(text) TO authenticated;

COMMENT ON FUNCTION public.site_link_open(text) IS
  'Punch list #439: what a link''s id opens for the caller. not_yours for every id to an account without the Agreements tab, none for an id that names no site, owes_paper with nothing of the site while the caller owes a secret site''s paper, else open with the site as Find by site picks it.';

SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
