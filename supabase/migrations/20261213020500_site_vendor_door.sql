SET lock_timeout = '3s';

-- Two public doors (punch list #499, to-dos/public-doors/README.md, PR 2): a vendor applies from the company's site.
--
-- The site's Vendors page asks for an email address and nothing in the app receives it. The edge function
-- `site-vendor` takes four boxes with no sign-in (the company, its trade, a name, an email address; a phone is extra)
-- and makes one company on Trade partners, not vetted yet, then mails that company's portal link, where the license,
-- the insurance certificate and the references go. This file is what the function stands on.
--
--   gc_companies.applied_from_site_at   the moment a company applied through the door. Null: the office added it.
--                        Nothing on a screen reads it yet: PR 3's *applied from the site* mark and its whole-only rule do.
--
--   site_asks.door       which of the two doors a counted row came through: `ask` (a visitor's ask, every row so far)
--                        or `vendor`. Each door counts its own rows alone, so an application never uses up a visitor's
--                        asks (pick 499-P). `site_asks.company_id` is the company a vendor's row is about.
--
--   site_vendor_land     the door's one write, all of it or none. It counts the limit again under a lock, then:
--                        a company already on record by the same email (its main contact's, or a person's still on it)
--                        or the same phone gets no second company (pick 499-O); else one company is made, not vetted,
--                        with its one trade, its contact and the moment it applied. It hands back the company's portal
--                        link and the address to mail it to: the typed address when that address is on record for the
--                        company, else the company's own address on record. A stranger who types a company's phone
--                        with their own address is handed nothing. A company whose every link the office turned off
--                        gets no new one, and a company on record is mailed three times a day at most. The server's
--                        own key only.
--
--   site_ask_land        as 20261210224500 wrote it, word for word, but for its count, which now reads the rows of
--                        its own door.
--
--   site_ask_counts      now says each door's count apart: `asks` and its three siblings read a visitor's asks, and
--                        `vendor` holds the same four for applications. A count and a time, never a row.
--
-- No table is created, so no fence is called. Order on prod: this file, then the functions `site-vendor` and
-- `site-ask`. Nothing on the live page reads or writes any of it, so the push changes nothing a person can see, and
-- the function `site-ask` already live keeps working on either side of it.

-- ---------- gc_companies: the moment it applied ----------

ALTER TABLE public.gc_companies ADD COLUMN IF NOT EXISTS applied_from_site_at timestamptz;

COMMENT ON COLUMN public.gc_companies.applied_from_site_at IS
  'Two public doors (punch list #499): the moment the company applied through the site''s public door (site_vendor_land). Null: the office added it. Set once, by the door, and never by a browser''s write.';

-- ---------- site_asks: which door, and the company a vendor's row is about ----------

ALTER TABLE public.site_asks ADD COLUMN IF NOT EXISTS door text NOT NULL DEFAULT 'ask';
ALTER TABLE public.site_asks ADD COLUMN IF NOT EXISTS company_id uuid REFERENCES public.gc_companies(id) ON DELETE SET NULL;

ALTER TABLE public.site_asks DROP CONSTRAINT IF EXISTS site_asks_door_known;
ALTER TABLE public.site_asks ADD CONSTRAINT site_asks_door_known CHECK (door IN ('ask', 'vendor'));

COMMENT ON COLUMN public.site_asks.door IS
  'Which public door the row came through: ask (a visitor''s ask, site_ask_land) or vendor (a vendor applies, site_vendor_land). Each door counts its own rows alone.';
COMMENT ON COLUMN public.site_asks.company_id IS
  'The Trade partners company a vendor''s row is about: the one it made, or the one already on record. Null on a visitor''s ask, and once that company is removed: the row still counts.';

CREATE INDEX IF NOT EXISTS site_asks_company ON public.site_asks (company_id, asked_at DESC) WHERE company_id IS NOT NULL;

COMMENT ON TABLE public.site_asks IS
  'Two public doors (punch list #499): one row a post the site''s public doors took, with when, which door (ask or vendor), a SHA-256 fingerprint of the address it came from, and the prospect an ask made or the company a vendor''s application is about. Each door counts its own rows for its limit per address and for the whole door. No name, number or words. Read and written by the service role only (site_ask_land, site_vendor_land); a developer reads a count through site_ask_counts.';

-- ---------- site_ask_land: its count reads its own door ----------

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

  -- A visitor's asks alone: a vendor's applications are counted apart (PR 2).
  SELECT count(*) FILTER (WHERE a.address_hash = p_address_hash AND a.asked_at > clock_timestamp() - interval '1 hour'),
         count(*) FILTER (WHERE a.address_hash = p_address_hash),
         count(*)
    INTO v_hour, v_day, v_door
  FROM public.site_asks a
  WHERE a.door = 'ask' AND a.asked_at > clock_timestamp() - interval '1 day';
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

  INSERT INTO public.site_asks (address_hash, door) VALUES (p_address_hash, 'ask') RETURNING id INTO v_ask;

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
  'Two public doors (punch list #499): the site''s public door lands one ask, all or nothing. Counts the limit under a lock (per address an hour and a day, and the whole door a day, over a visitor''s asks alone; the numbers are the caller''s, from _shared/siteAskGuard.ts) and past it writes nothing and answers limited. Else it writes the site_asks row, a Prospects row owned by the owner''s account read by role (kind gc_lead, a person), takes its contact with contact_for_prospect and writes one inbound portal line on its thread. SECURITY DEFINER, the service role only.';

REVOKE ALL ON FUNCTION public.site_ask_land(text, integer, integer, integer, text, text, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.site_ask_land(text, integer, integer, integer, text, text, text, text, text, text, text) TO service_role;

-- ---------- site_vendor_land: the vendor door's one write ----------

CREATE OR REPLACE FUNCTION public.site_vendor_land(
  p_address_hash text,
  p_per_hour integer,
  p_per_day integer,
  p_door_per_day integer,
  p_again_per_day integer,
  p_company text,
  p_trade text,
  p_name text,
  p_email text,
  p_phone text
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
  v_email_key text := public.contact_channel_key('email', p_email);
  v_phone_key text := public.contact_channel_key('phone', p_phone);
  v_company uuid;
  v_by_email boolean := false;
  v_existing boolean := false;
  v_row public.gc_companies%ROWTYPE;
  v_send_to text;
  v_again integer := 0;
  v_token text;
  v_raw text;
  v_ask uuid;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Only the site''s door lands an application.' USING ERRCODE = '42501';
  END IF;
  IF nullif(btrim(coalesce(p_company, '')), '') IS NULL
     OR nullif(btrim(coalesce(p_trade, '')), '') IS NULL
     OR nullif(btrim(coalesce(p_name, '')), '') IS NULL
     OR v_email_key = '' THEN
    RAISE EXCEPTION 'An application needs a company, its trade, a name and an email address.' USING ERRCODE = 'P0001';
  END IF;

  -- One application at a time through the door, so two posts at once cannot both pass on the same count, and two
  -- posts of one company cannot both make it.
  PERFORM pg_advisory_xact_lock(hashtextextended('site_vendor_land', 0));

  -- A vendor's applications alone: a visitor's asks are counted apart.
  SELECT count(*) FILTER (WHERE a.address_hash = p_address_hash AND a.asked_at > clock_timestamp() - interval '1 hour'),
         count(*) FILTER (WHERE a.address_hash = p_address_hash),
         count(*)
    INTO v_hour, v_day, v_door
  FROM public.site_asks a
  WHERE a.door = 'vendor' AND a.asked_at > clock_timestamp() - interval '1 day';
  IF v_hour >= p_per_hour OR v_day >= p_per_day OR v_door >= p_door_per_day THEN
    RETURN jsonb_build_object('limited', true);
  END IF;

  -- A company already on record (pick 499-O): by the same email, its main contact's or a person's still on it, or by
  -- the same phone. An email match comes first, then the oldest.
  SELECT c.id, m.by_email INTO v_company, v_by_email
  FROM public.gc_companies c
  CROSS JOIN LATERAL (
    SELECT (public.contact_channel_key('email', c.email) = v_email_key
            OR EXISTS (SELECT 1 FROM public.gc_company_people p
                       WHERE p.company_id = c.id AND p.removed_at IS NULL
                         AND public.contact_channel_key('email', p.email) = v_email_key)) AS by_email,
           (v_phone_key <> '' AND public.contact_channel_key('phone', c.phone) = v_phone_key) AS by_phone
  ) m
  WHERE m.by_email OR m.by_phone
  ORDER BY m.by_email DESC, c.created_at, c.id
  LIMIT 1;

  IF v_company IS NULL THEN
    -- A company new to us, as the office's Add company makes one it has not worked with: not vetted, one trade, its
    -- main contact. Nobody signed in made it, so created_by is empty.
    INSERT INTO public.gc_companies (name, trades, contact_name, phone, email, vetting_status, applied_from_site_at, created_by)
    VALUES (left(btrim(p_company), 200), ARRAY[left(btrim(p_trade), 120)], left(btrim(p_name), 200),
            btrim(coalesce(p_phone, '')), lower(btrim(p_email)), 'new', clock_timestamp(), NULL)
    RETURNING * INTO v_row;
    v_company := v_row.id;
    v_send_to := v_row.email;
  ELSE
    v_existing := true;
    SELECT * INTO v_row FROM public.gc_companies c WHERE c.id = v_company;
    -- Where its link may go: the typed address when that address is on record for this company, else the company's
    -- own address on record. A match by phone alone never sends a link to the address a stranger typed.
    v_send_to := CASE WHEN v_by_email THEN lower(btrim(p_email)) ELSE btrim(v_row.email) END;
    SELECT count(*) INTO v_again
    FROM public.site_asks a
    WHERE a.door = 'vendor' AND a.company_id = v_company AND a.asked_at > clock_timestamp() - interval '1 day';
  END IF;

  -- The company's link: the one that is on, else a new one when it never had one. A company whose every link the
  -- office turned off gets none from an open door, and one mailed enough today is mailed no more.
  IF public.contact_channel_key('email', v_send_to) <> '' AND v_again < p_again_per_day THEN
    SELECT l.token INTO v_token FROM public.gc_trade_portal_links l WHERE l.company_id = v_company AND l.revoked_at IS NULL;
    IF v_token IS NULL AND NOT EXISTS (SELECT 1 FROM public.gc_trade_portal_links l WHERE l.company_id = v_company) THEN
      v_raw := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
      INSERT INTO public.gc_trade_portal_links (company_id, token, token_hash, created_by)
      VALUES (v_company, v_raw, encode(sha256(convert_to(v_raw, 'UTF8')), 'hex'), NULL)
      ON CONFLICT (company_id) WHERE revoked_at IS NULL DO NOTHING;
      SELECT l.token INTO v_token FROM public.gc_trade_portal_links l WHERE l.company_id = v_company AND l.revoked_at IS NULL;
    END IF;
  END IF;

  INSERT INTO public.site_asks (address_hash, door, company_id) VALUES (p_address_hash, 'vendor', v_company) RETURNING id INTO v_ask;

  -- A row past thirty days counts for nothing.
  DELETE FROM public.site_asks WHERE asked_at < clock_timestamp() - interval '30 days';

  RETURN jsonb_build_object(
    'limited', false,
    'existing', v_existing,
    'ask_id', v_ask,
    'company_id', v_company,
    'token', v_token,
    'send_to', CASE WHEN v_token IS NULL THEN '' ELSE v_send_to END,
    'company_name', v_row.name,
    -- The greeting's name: the main contact's, when the mail goes to the main contact.
    'contact_name', CASE WHEN public.contact_channel_key('email', v_row.email) = public.contact_channel_key('email', v_send_to) THEN v_row.contact_name ELSE '' END);
END;
$$;

ALTER FUNCTION public.site_vendor_land(text, integer, integer, integer, integer, text, text, text, text, text) OWNER TO postgres;

COMMENT ON FUNCTION public.site_vendor_land(text, integer, integer, integer, integer, text, text, text, text, text) IS
  'Two public doors (punch list #499, PR 2): the site''s public door lands one vendor''s application, all or nothing. Counts the limit under a lock over a vendor''s rows alone (the numbers are the caller''s, from _shared/siteVendorGuard.ts) and past it writes nothing and answers limited. A company already on record by the same email or phone gets no second company; else one gc_companies row is made, not vetted, with one trade, its contact and applied_from_site_at. Hands back the company''s portal link (the one on, else a new one when it never had one; none when the office turned every link off or it was mailed p_again_per_day times today) and the address to mail it to, which is the typed one only when that address is on record for the company. SECURITY DEFINER, the service role only.';

REVOKE ALL ON FUNCTION public.site_vendor_land(text, integer, integer, integer, integer, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.site_vendor_land(text, integer, integer, integer, integer, text, text, text, text, text) TO service_role;

-- ---------- site_ask_counts: each door's count apart ----------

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
      'asks', count(*) FILTER (WHERE a.door = 'ask'),
      'last_day', count(*) FILTER (WHERE a.door = 'ask' AND a.asked_at > clock_timestamp() - interval '1 day'),
      'last_hour', count(*) FILTER (WHERE a.door = 'ask' AND a.asked_at > clock_timestamp() - interval '1 hour'),
      'newest_at', max(a.asked_at) FILTER (WHERE a.door = 'ask'),
      'vendor', jsonb_build_object(
        'applications', count(*) FILTER (WHERE a.door = 'vendor'),
        'last_day', count(*) FILTER (WHERE a.door = 'vendor' AND a.asked_at > clock_timestamp() - interval '1 day'),
        'last_hour', count(*) FILTER (WHERE a.door = 'vendor' AND a.asked_at > clock_timestamp() - interval '1 hour'),
        'newest_at', max(a.asked_at) FILTER (WHERE a.door = 'vendor')))
    FROM public.site_asks a);
END;
$$;

ALTER FUNCTION public.site_ask_counts() OWNER TO postgres;

COMMENT ON FUNCTION public.site_ask_counts() IS
  'Two public doors (punch list #499): how many posts the site''s public doors have kept, each door apart: a visitor''s asks in all, in the last day and in the last hour, and when the newest came; and under vendor the same four for a vendor''s applications. A count and a time, never a row. SECURITY DEFINER: a developer and the service role only, for the read after a deploy.';

REVOKE ALL ON FUNCTION public.site_ask_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.site_ask_counts() TO authenticated, service_role;
