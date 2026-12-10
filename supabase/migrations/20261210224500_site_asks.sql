SET lock_timeout = '3s';

-- Two public doors (punch list #499, to-dos/public-doors/README.md, PR 1): a visitor's ask from the company's site.
--
-- The site asks a visitor about their job and the answer reaches an inbox, never the app. The edge function `site-ask`
-- takes that form with no sign-in and lands it where the office already sorts what came in: a row on Prospects, its
-- contact, and one line on the contact's Messages thread, which the New list reads as *Who has it?*. This file is what
-- the function stands on.
--
--   site_asks            one row an ask the door took: when, a fingerprint of the address it came from, and the
--                        prospect it made. The door counts these rows for its limit (5 an hour and 20 a day from one
--                        address, 60 a day through the whole door; the numbers live in `_shared/siteAskGuard.ts`).
--                        It keeps no name, no number and no words: those are on the prospect and its thread. Rows
--                        older than thirty days are of no use to a count of a day, and the door drops them as it works.
--
--   site_ask_land        the door's one write, all of it or none: it counts the limit again under a lock (two posts
--                        at once cannot both pass on the same count), reads the owner's account by role (never a
--                        sample account, a training account or a twin), and writes
--                        the asks row, the prospect, its contact and the line. Past the limit it writes nothing and
--                        says so. The server's own key only.
--
--   contact_for_prospect (20261028220000) refused every caller with no sign-in, the server's own key among them, though
--                        the key held its grant. It now lets that key past its two sign-in gates, so the door takes a
--                        prospect's contact through the same function the office's press uses. The body is otherwise
--                        the same, word for word, and nobody signed in gains anything.
--
--   site_ask_counts      how many asks the table holds, for a developer's read after a deploy. A count and a time,
--                        never a row.
--
-- Who reads or writes the table: the server's own key, and nobody else. Row security is on with no policy, and every
-- grant to a browser's roles is taken away.
--
-- Order on prod: this file, then the function. Nothing on the live page reads or writes any of it, so the push
-- changes nothing a person can see.

-- ---------- site_asks ----------

CREATE TABLE IF NOT EXISTS public.site_asks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asked_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  -- SHA-256 of the address the post came from, in hex. A fingerprint to count by, not the address.
  address_hash text NOT NULL,
  -- The Prospects row the ask made. Null once that row is deleted: the ask still counts.
  prospect_id uuid REFERENCES public.prospects(id) ON DELETE SET NULL,
  CONSTRAINT site_asks_address_hash_is_a_hash CHECK (address_hash ~ '^[0-9a-f]{64}$')
);

COMMENT ON TABLE public.site_asks IS
  'Two public doors (punch list #499): one row an ask the site''s public door took, with when, a SHA-256 fingerprint of the address it came from and the prospect it made. The door counts these for its limit per address and for the whole door. No name, number or words: those are on the prospect and its Messages thread. Read and written by the service role only (site_ask_land); a developer reads a count through site_ask_counts.';

CREATE INDEX IF NOT EXISTS site_asks_by_address ON public.site_asks (address_hash, asked_at DESC);
CREATE INDEX IF NOT EXISTS site_asks_by_time ON public.site_asks (asked_at DESC);
CREATE INDEX IF NOT EXISTS site_asks_prospect ON public.site_asks (prospect_id) WHERE prospect_id IS NOT NULL;

ALTER TABLE public.site_asks ENABLE ROW LEVEL SECURITY;

-- No policy at all: a signed-in user and a visitor read and write no row. The door's function uses the service role.
REVOKE ALL ON TABLE public.site_asks FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.site_asks TO service_role;

-- ---------- contact_for_prospect: the server's own key passes the sign-in gates ----------

CREATE OR REPLACE FUNCTION public.contact_for_prospect(p_prospect_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_contact uuid;
  v_row public.prospects%ROWTYPE;
  v_missing boolean;
  -- The server's own key: no person is signed in and the request's role is the service role (punch list #499).
  v_server boolean := auth.uid() IS NULL AND coalesce(auth.role(), '') = 'service_role';
BEGIN
  IF NOT v_server THEN
    IF auth.uid() IS NULL THEN
      RAISE EXCEPTION 'Sign in to text a prospect.' USING ERRCODE = 'P0001';
    END IF;
    IF NOT public.gc_office_team() OR NOT public.user_has_prospects_staff_access() THEN
      RAISE EXCEPTION 'Only the office texts a prospect.' USING ERRCODE = '42501';
    END IF;
  END IF;
  SELECT * INTO v_row FROM public.prospects p WHERE p.id = p_prospect_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That prospect is not there.' USING ERRCODE = 'P0001';
  END IF;

  -- The contact on their row, and whether the card holds a number or an address the thread does not.
  SELECT x.id INTO v_contact FROM public.contacts x WHERE x.prospect_id = p_prospect_id;
  v_missing := EXISTS (
    SELECT 1
    FROM (VALUES ('phone', v_row.contact_phone), ('phone', v_row.phone_number), ('email', v_row.email)) AS v(kind, value)
    WHERE public.contact_channel_key(v.kind, v.value) <> ''
      AND NOT EXISTS (
        SELECT 1 FROM public.contact_channels ch
        WHERE ch.contact_id = v_contact AND ch.kind = v.kind AND ch.key = public.contact_channel_key(v.kind, v.value)));
  IF v_contact IS NOT NULL AND NOT v_missing THEN
    RETURN v_contact;
  END IF;

  -- A definer passes the read-only blocks and the twin fence, so each is said here before the first write.
  IF public.is_read_only() THEN
    RAISE EXCEPTION 'A training account cannot start a prospect''s thread.' USING ERRCODE = '42501';
  END IF;
  IF public.is_digital_twin() THEN
    RAISE EXCEPTION 'A digital twin cannot start a prospect''s thread.' USING ERRCODE = '42501';
  END IF;

  IF v_contact IS NULL THEN
    -- Two presses at once make one contact: the second meets contacts_prospect_once and reads the first's.
    INSERT INTO public.contacts (kind, prospect_id, name)
    VALUES ('lead', p_prospect_id,
            coalesce(nullif(left(btrim(coalesce(v_row.contact_name, '')), 200), ''), nullif(left(btrim(coalesce(v_row.company_name, '')), 200), '')))
    ON CONFLICT (prospect_id) WHERE prospect_id IS NOT NULL DO NOTHING
    RETURNING id INTO v_contact;
    IF v_contact IS NULL THEN
      SELECT x.id INTO v_contact FROM public.contacts x WHERE x.prospect_id = p_prospect_id;
    END IF;
  END IF;

  -- The card's numbers and address onto the thread, once each, where missing (contact_channels_once).
  INSERT INTO public.contact_channels (contact_id, kind, value)
  SELECT DISTINCT ON (v.kind, public.contact_channel_key(v.kind, v.value)) v_contact, v.kind, btrim(v.value)
  FROM (VALUES (1, 'phone', v_row.contact_phone), (2, 'phone', v_row.phone_number), (3, 'email', v_row.email)) AS v(ord, kind, value)
  WHERE public.contact_channel_key(v.kind, v.value) <> ''
  ORDER BY v.kind, public.contact_channel_key(v.kind, v.value), v.ord
  ON CONFLICT DO NOTHING;
  RETURN v_contact;
END;
$$;

COMMENT ON FUNCTION public.contact_for_prospect(uuid) IS
  'Subs (v2.6032, punch list #153): the contact on a Prospects row (kind lead), made when there is none and named after the card, with the card''s numbers and address added as channels where missing. SECURITY DEFINER: the office team on the prospects staff only, said in words; a training account and a digital twin may find one and never make or add. Since punch list #499 the server''s own key passes the sign-in gates, for the site''s public door (site_ask_land).';

REVOKE ALL ON FUNCTION public.contact_for_prospect(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contact_for_prospect(uuid) TO authenticated, service_role;

-- ---------- site_ask_land: the door's one write ----------

CREATE OR REPLACE FUNCTION public.site_ask_land(
  p_address_hash text,
  p_per_hour integer,
  p_per_day integer,
  p_door_per_day integer,
  p_name text,
  p_email text,
  p_phone text,
  p_city text,
  p_source text,
  p_notes text,
  p_line text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_hour integer;
  v_day integer;
  v_door integer;
  v_owner uuid;
  v_ask uuid;
  v_prospect uuid;
  v_contact uuid;
  v_message uuid;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Only the site''s door lands an ask.' USING ERRCODE = '42501';
  END IF;
  IF nullif(btrim(coalesce(p_name, '')), '') IS NULL
     OR (nullif(btrim(coalesce(p_email, '')), '') IS NULL AND nullif(btrim(coalesce(p_phone, '')), '') IS NULL)
     OR nullif(btrim(coalesce(p_line, '')), '') IS NULL THEN
    RAISE EXCEPTION 'An ask needs a name, a phone number or an email address, and its words.' USING ERRCODE = 'P0001';
  END IF;

  -- One ask at a time through the door, so two posts at once cannot both pass on the same count. Asks are rare and
  -- the lock is held for the few writes below.
  PERFORM pg_advisory_xact_lock(hashtextextended('site_ask_land', 0));

  SELECT count(*) FILTER (WHERE a.address_hash = p_address_hash AND a.asked_at > clock_timestamp() - interval '1 hour'),
         count(*) FILTER (WHERE a.address_hash = p_address_hash),
         count(*)
    INTO v_hour, v_day, v_door
  FROM public.site_asks a
  WHERE a.asked_at > clock_timestamp() - interval '1 day';
  IF v_hour >= p_per_hour OR v_day >= p_per_day OR v_door >= p_door_per_day THEN
    RETURN jsonb_build_object('limited', true);
  END IF;

  -- The owner's account, by role: the oldest one that is active and is not a sample account, a training account or
  -- a digital twin. Nothing in the post chooses it.
  SELECT u.id INTO v_owner
  FROM public.users u
  WHERE u.role = 'master_technician' AND u.archived_at IS NULL
    AND NOT coalesce(u.read_only, false) AND NOT coalesce(u.is_sample, false) AND NOT coalesce(u.is_digital_twin, false)
  ORDER BY u.created_at, u.id
  LIMIT 1;
  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'No owner account to hold the ask.' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.site_asks (address_hash) VALUES (p_address_hash) RETURNING id INTO v_ask;

  -- A person's row (is_person, v2.5600): the person is the record and company_name holds their name. The company and
  -- the role they gave are in the notes, as the card's pick 499-E keeps them.
  INSERT INTO public.prospects (master_user_id, created_by, kind, is_person, company_name, contact_name, contact_phone, email, address, source, notes)
  VALUES (v_owner, v_owner, 'gc_lead', true,
          left(btrim(p_name), 200),
          left(btrim(p_name), 200),
          nullif(btrim(coalesce(p_phone, '')), ''),
          nullif(btrim(coalesce(p_email, '')), ''),
          nullif(btrim(coalesce(p_city, '')), ''),
          nullif(btrim(coalesce(p_source, '')), ''),
          nullif(btrim(coalesce(p_notes, '')), ''))
  RETURNING id INTO v_prospect;

  UPDATE public.site_asks SET prospect_id = v_prospect WHERE id = v_ask;

  v_contact := public.contact_for_prospect(v_prospect);

  -- Their own line, as a word from a customer's page is: the thread goes to waiting (messages_move_state), and with
  -- nobody on the conversation the New list reads it as Who has it?.
  INSERT INTO public.messages (contact_id, channel, direction, body)
  VALUES (v_contact, 'portal', 'in', btrim(p_line))
  RETURNING id INTO v_message;

  -- A row past thirty days counts for nothing.
  DELETE FROM public.site_asks WHERE asked_at < clock_timestamp() - interval '30 days';

  RETURN jsonb_build_object('limited', false, 'ask_id', v_ask, 'prospect_id', v_prospect, 'contact_id', v_contact, 'message_id', v_message);
END;
$$;

ALTER FUNCTION public.site_ask_land(text, integer, integer, integer, text, text, text, text, text, text, text) OWNER TO postgres;

COMMENT ON FUNCTION public.site_ask_land(text, integer, integer, integer, text, text, text, text, text, text, text) IS
  'Two public doors (punch list #499): the site''s public door lands one ask, all or nothing. Counts the limit under a lock (per address an hour and a day, and the whole door a day; the numbers are the caller''s, from _shared/siteAskGuard.ts) and past it writes nothing and answers limited. Else it writes the site_asks row, a Prospects row owned by the owner''s account read by role (kind gc_lead, a person), takes its contact with contact_for_prospect and writes one inbound portal line on its thread. SECURITY DEFINER, the service role only.';

REVOKE ALL ON FUNCTION public.site_ask_land(text, integer, integer, integer, text, text, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.site_ask_land(text, integer, integer, integer, text, text, text, text, text, text, text) TO service_role;

-- ---------- site_ask_counts: a developer's read ----------

CREATE OR REPLACE FUNCTION public.site_ask_counts()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_dev() AND coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Only a developer reads the door''s count.' USING ERRCODE = '42501';
  END IF;
  RETURN (
    SELECT jsonb_build_object(
      'asks', count(*),
      'last_day', count(*) FILTER (WHERE a.asked_at > clock_timestamp() - interval '1 day'),
      'last_hour', count(*) FILTER (WHERE a.asked_at > clock_timestamp() - interval '1 hour'),
      'newest_at', max(a.asked_at))
    FROM public.site_asks a);
END;
$$;

ALTER FUNCTION public.site_ask_counts() OWNER TO postgres;

COMMENT ON FUNCTION public.site_ask_counts() IS
  'Two public doors (punch list #499): how many asks the site''s public door has kept, in all, in the last day and in the last hour, and when the newest came. A count and a time, never a row. SECURITY DEFINER: a developer and the service role only, for the read after a deploy.';

REVOKE ALL ON FUNCTION public.site_ask_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.site_ask_counts() TO authenticated, service_role;

-- The fences every new table takes: training mode, a twin's own bids, and a teammate who left.
SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
