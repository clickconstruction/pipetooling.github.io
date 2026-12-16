-- The site's second public door (punch list #499, PR 2, migration *_site_vendor_door): site_vendor_land writes all of
-- a vendor's application or none, for the server's own key alone; a company already on record gets no second company
-- and its link goes only to an address on record; a link the office turned off stays off; the two doors count apart;
-- a developer reads each door's count. Fixtures are written as postgres; each call runs as its caller; everything
-- rolls back. Raises on the first failed assertion; ends with "site_vendor PASSED". See scripts/pgtest-site-vendor.sh.
-- Never against prod. Every name and number is made up.
\set ON_ERROR_STOP 1
BEGIN;

-- A dev, and the owner's account a visitor's ask lands on (section 7 sends one ask through the first door).
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000004992d1', 'dev@vendor.test'),
  ('00000000-0000-0000-0000-0000004992d2', 'owner@vendor.test');
INSERT INTO public.users (id, email, name, role, read_only, is_sample) VALUES
  ('00000000-0000-0000-0000-0000004992d1', 'dev@vendor.test', 'Vendor Dev', 'dev', false, false),
  ('00000000-0000-0000-0000-0000004992d2', 'owner@vendor.test', 'The Owner', 'master_technician', false, false)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_sample = EXCLUDED.is_sample;

CREATE SCHEMA sv;
CREATE FUNCTION sv.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
-- A statement refused, its words holding `want`; its writes go with the refusal (a subtransaction).
CREATE FUNCTION sv.refused(label text, stmt text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
  EXCEPTION WHEN OTHERS THEN
    IF position(want IN SQLERRM) = 0 THEN RAISE EXCEPTION E'% was refused for another reason.\n--- got ---\n%\n--- want it to hold ---\n%', label, SQLERRM, want; END IF;
    RAISE NOTICE 'ok: % (%)', label, SQLERRM;
    RETURN;
  END;
  RAISE EXCEPTION '% was allowed', label;
END $$;
CREATE FUNCTION sv.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
-- A request with a role and no person: anon, or the server's own key.
CREATE FUNCTION sv.as_role(p_role text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('role', p_role)::text, true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', p_role, true);
END $$;
-- One application through the door, with the kernel's limits unless the test hands others.
CREATE FUNCTION sv.land(p_hash text, p_company text, p_email text, p_phone text DEFAULT '', p_per_hour integer DEFAULT 5, p_per_day integer DEFAULT 20,
  p_door integer DEFAULT 60, p_again integer DEFAULT 3) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.site_vendor_land(p_hash, p_per_hour, p_per_day, p_door, p_again, p_company, 'Concrete', ' ZZ Test Vendor ', p_email, p_phone)
$$;
-- What stands, as one line: the test's companies, those that applied from the site, their links, and the door's counted rows.
CREATE FUNCTION sv.written() RETURNS text LANGUAGE sql AS $$
  SELECT (SELECT count(*) FROM public.gc_companies WHERE name LIKE 'ZZ Test%')::text || ' companies, '
    || (SELECT count(*) FROM public.gc_companies WHERE applied_from_site_at IS NOT NULL)::text || ' applied, '
    || (SELECT count(*) FROM public.gc_trade_portal_links l JOIN public.gc_companies c ON c.id = l.company_id WHERE c.name LIKE 'ZZ Test%')::text || ' links, '
    || (SELECT count(*) FROM public.site_asks WHERE door = 'vendor')::text || ' counted'
$$;
CREATE TABLE sv.got (label text PRIMARY KEY, j jsonb);
GRANT USAGE ON SCHEMA sv TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA sv TO anon, authenticated, service_role;
GRANT ALL ON sv.got TO authenticated, service_role;

-- 1 · Who may land an application: the server's own key, and nobody else. Nothing is written by a refusal.
SELECT sv.same('the write is the server''s key''s alone',
  (SELECT has_function_privilege('anon', f, 'EXECUTE')::text || ' ' || has_function_privilege('authenticated', f, 'EXECUTE')::text || ' ' || has_function_privilege('service_role', f, 'EXECUTE')::text
   FROM (VALUES ('public.site_vendor_land(text, integer, integer, integer, integer, text, text, text, text, text)')) AS v(f)),
  'false false true');
SELECT sv.as_role('anon');
SET LOCAL ROLE anon;
SELECT sv.refused('nobody signed out lands an application', $q$SELECT sv.land(repeat('a', 64), 'ZZ Test Trade Co', 'zz.test.vendor@example.com')$q$, 'permission denied');
RESET ROLE;
SELECT sv.as_user('00000000-0000-0000-0000-0000004992d1');
SET LOCAL ROLE authenticated;
SELECT sv.refused('a developer signed in lands no application', $q$SELECT sv.land(repeat('a', 64), 'ZZ Test Trade Co', 'zz.test.vendor@example.com')$q$, 'permission denied');
RESET ROLE;
SELECT sv.same('a refusal wrote nothing', sv.written(), '0 companies, 0 applied, 0 links, 0 counted');

-- 2 · A kept application: one company, not vetted, with its contact and the moment it applied; its link; one counted row.
SELECT sv.as_role('service_role');
SET LOCAL ROLE service_role;
INSERT INTO sv.got VALUES ('first', sv.land(repeat('a', 64), ' ZZ Test Trade Co ', ' ZZ.Test.Vendor@Example.com ', '+15125550142'));
RESET ROLE;
SELECT sv.same('the first application is kept as a new company', (SELECT (j ->> 'limited') || ' ' || (j ->> 'existing') FROM sv.got WHERE label = 'first'), 'false false');
SELECT sv.same('all of it is written, once', sv.written(), '1 companies, 1 applied, 1 links, 1 counted');
SELECT sv.same('the company is not vetted, with one trade and its contact, made by nobody signed in',
  (SELECT c.name || ' ' || c.trades::text || ' ' || c.contact_name || ' ' || c.phone || ' ' || c.email || ' ' || coalesce(c.vetting_status, 'known')
     || ' ' || coalesce(c.created_by::text, 'nobody') || ' ' || (c.applied_from_site_at IS NOT NULL)::text
   FROM public.gc_companies c WHERE c.id = (SELECT (j ->> 'company_id')::uuid FROM sv.got WHERE label = 'first')),
  'ZZ Test Trade Co {Concrete} ZZ Test Vendor +15125550142 zz.test.vendor@example.com new nobody true');
SELECT sv.same('its link is on, 64 hex characters, kept with its hash, and it is the one handed back',
  (SELECT (l.token ~ '^[0-9a-f]{64}$')::text || ' ' || (l.token_hash = encode(sha256(convert_to(l.token, 'UTF8')), 'hex'))::text || ' ' || (l.revoked_at IS NULL)::text
     || ' ' || (l.token = (SELECT j ->> 'token' FROM sv.got WHERE label = 'first'))::text
   FROM public.gc_trade_portal_links l WHERE l.company_id = (SELECT (j ->> 'company_id')::uuid FROM sv.got WHERE label = 'first')),
  'true true true true');
SELECT sv.same('the mail goes to the address typed, greeted by the name typed',
  (SELECT (j ->> 'send_to') || ' / ' || (j ->> 'contact_name') || ' / ' || (j ->> 'company_name') FROM sv.got WHERE label = 'first'),
  'zz.test.vendor@example.com / ZZ Test Vendor / ZZ Test Trade Co');
SELECT sv.same('the counted row is the vendor door''s, about the company, with no prospect',
  (SELECT a.door || ' ' || (a.company_id = (SELECT (j ->> 'company_id')::uuid FROM sv.got WHERE label = 'first'))::text || ' ' || (a.prospect_id IS NULL)::text
   FROM public.site_asks a WHERE a.id = (SELECT (j ->> 'ask_id')::uuid FROM sv.got WHERE label = 'first')),
  'vendor true true');

-- 3 · The same address again: no second company, the same link, three mails a day at most.
SELECT sv.as_role('service_role');
SET LOCAL ROLE service_role;
INSERT INTO sv.got VALUES ('second', sv.land(repeat('a', 64), 'ZZ Test Trade Co Again', 'zz.test.vendor@example.com'));
INSERT INTO sv.got VALUES ('third', sv.land(repeat('a', 64), 'ZZ Test Trade Co Again', 'ZZ.TEST.VENDOR@example.com'));
INSERT INTO sv.got VALUES ('fourth', sv.land(repeat('a', 64), 'ZZ Test Trade Co Again', 'zz.test.vendor@example.com'));
RESET ROLE;
SELECT sv.same('the second and third are the company on record, mailed its own link again',
  (SELECT string_agg((j ->> 'existing') || ' ' || ((j ->> 'company_id') = (SELECT j ->> 'company_id' FROM sv.got WHERE label = 'first'))::text
     || ' ' || ((j ->> 'token') = (SELECT j ->> 'token' FROM sv.got WHERE label = 'first'))::text || ' ' || (j ->> 'send_to'), ' | ' ORDER BY label)
   FROM sv.got WHERE label IN ('second', 'third')),
  'true true true zz.test.vendor@example.com | true true true zz.test.vendor@example.com');
SELECT sv.same('the fourth of a day is handed no link and no address',
  (SELECT (j ->> 'existing') || ' ' || coalesce(j ->> 'token', 'none') || ' [' || (j ->> 'send_to') || ']' FROM sv.got WHERE label = 'fourth'), 'true none []');
SELECT sv.same('no second company and no second link; each post is counted', sv.written(), '1 companies, 1 applied, 1 links, 4 counted');

-- 4 · A company the office added, matched by its phone: the link goes to the address on record, never the one typed.
INSERT INTO public.gc_companies (id, name, trades, contact_name, phone, email, vetting_status, created_by) VALUES
  ('00000000-0000-0000-0000-0000004992c1', 'ZZ Test On Record', ARRAY['Electrical'], 'ZZ Test Keeper', '(512) 555-0199', 'Office@ZZ-Test-On-Record.example.com', NULL, NULL);
SELECT sv.as_role('service_role');
SET LOCAL ROLE service_role;
INSERT INTO sv.got VALUES ('stranger', sv.land(repeat('b', 64), 'ZZ Test Stranger Co', 'stranger@example.com', '512-555-0199'));
RESET ROLE;
SELECT sv.same('a stranger who types its phone makes no company, and the mail goes to the address on record',
  (SELECT (j ->> 'existing') || ' ' || (j ->> 'company_id') || ' ' || (j ->> 'send_to') || ' / ' || (j ->> 'contact_name') || ' / ' || (j ->> 'company_name') FROM sv.got WHERE label = 'stranger'),
  'true 00000000-0000-0000-0000-0000004992c1 Office@ZZ-Test-On-Record.example.com / ZZ Test Keeper / ZZ Test On Record');
SELECT sv.same('it never had a link, so one was made for it, and the record is otherwise as the office left it',
  (SELECT (SELECT count(*) FROM public.gc_trade_portal_links l WHERE l.company_id = c.id AND l.revoked_at IS NULL AND l.token = (SELECT j ->> 'token' FROM sv.got WHERE label = 'stranger'))::text
     || ' ' || coalesce(c.vetting_status, 'known') || ' ' || (c.applied_from_site_at IS NULL)::text || ' ' || c.trades::text
   FROM public.gc_companies c WHERE c.id = '00000000-0000-0000-0000-0000004992c1'),
  '1 known true {Electrical}');
SELECT sv.same('the stranger''s words are nowhere', (SELECT count(*)::text FROM public.gc_companies WHERE name = 'ZZ Test Stranger Co' OR email = 'stranger@example.com'), '0');

-- 5 · A person still on the company is the company; one taken off is not.
INSERT INTO public.gc_company_people (company_id, name, email, removed_at) VALUES
  ('00000000-0000-0000-0000-0000004992c1', 'ZZ Test Bookkeeper', 'books@zz-test-on-record.example.com', NULL),
  ('00000000-0000-0000-0000-0000004992c1', 'ZZ Test Gone', 'gone@zz-test-on-record.example.com', clock_timestamp());
SELECT sv.as_role('service_role');
SET LOCAL ROLE service_role;
INSERT INTO sv.got VALUES ('person', sv.land(repeat('b', 64), 'ZZ Test Books Co', ' Books@ZZ-Test-On-Record.example.com '));
INSERT INTO sv.got VALUES ('gone', sv.land(repeat('b', 64), 'ZZ Test Gone Co', 'gone@zz-test-on-record.example.com'));
RESET ROLE;
SELECT sv.same('a person on the company is mailed the company''s link at their own address, greeted by the company',
  (SELECT (j ->> 'existing') || ' ' || (j ->> 'company_id') || ' ' || (j ->> 'send_to') || ' [' || (j ->> 'contact_name') || '] '
     || ((j ->> 'token') = (SELECT j ->> 'token' FROM sv.got WHERE label = 'stranger'))::text FROM sv.got WHERE label = 'person'),
  'true 00000000-0000-0000-0000-0000004992c1 books@zz-test-on-record.example.com [] true');
SELECT sv.same('a person taken off is no match: theirs is a new company',
  (SELECT (j ->> 'existing') || ' ' || ((j ->> 'company_id') <> '00000000-0000-0000-0000-0000004992c1')::text || ' ' || (j ->> 'send_to') FROM sv.got WHERE label = 'gone'),
  'false true gone@zz-test-on-record.example.com');
SELECT sv.same('so far', sv.written(), '3 companies, 2 applied, 3 links, 7 counted');

-- 6 · A link the office turned off stays off: the open door makes no new one and mails nothing.
INSERT INTO public.gc_companies (id, name, trades, contact_name, email, vetting_status, created_by) VALUES
  ('00000000-0000-0000-0000-0000004992c2', 'ZZ Test Link Off', ARRAY['Roofing'], 'ZZ Test Off', 'off@zz-test-link-off.example.com', 'new', NULL);
INSERT INTO public.gc_trade_portal_links (company_id, token, token_hash, revoked_at) VALUES
  ('00000000-0000-0000-0000-0000004992c2', repeat('9', 64), encode(sha256(convert_to(repeat('9', 64), 'UTF8')), 'hex'), clock_timestamp());
SELECT sv.as_role('service_role');
SET LOCAL ROLE service_role;
INSERT INTO sv.got VALUES ('off', sv.land(repeat('f', 64), 'ZZ Test Link Off', 'off@zz-test-link-off.example.com'));
RESET ROLE;
SELECT sv.same('it is the company on record, handed no link and no address',
  (SELECT (j ->> 'existing') || ' ' || coalesce(j ->> 'token', 'none') || ' [' || (j ->> 'send_to') || ']' FROM sv.got WHERE label = 'off'), 'true none []');
SELECT sv.same('its one link is the one turned off',
  (SELECT count(*)::text || ' ' || count(*) FILTER (WHERE l.revoked_at IS NULL)::text FROM public.gc_trade_portal_links l WHERE l.company_id = '00000000-0000-0000-0000-0000004992c2'), '1 0');
SELECT sv.same('so far, with the post counted', sv.written(), '4 companies, 2 applied, 4 links, 8 counted');

-- 7 · The limit, counted under the lock over a vendor's rows alone; the two doors count apart.
SELECT sv.as_role('service_role');
SET LOCAL ROLE service_role;
SELECT sv.same('one from a new address is kept', sv.land(repeat('c', 64), 'ZZ Test Limit Co', 'limit@example.com', p_per_hour => 1) ->> 'limited', 'false');
SELECT sv.same('the next past the hour''s count for the address is not', sv.land(repeat('c', 64), 'ZZ Test Limit Co', 'limit@example.com', p_per_hour => 1) ->> 'limited', 'true');
SELECT sv.same('nor one past the day''s count for the address', sv.land(repeat('c', 64), 'ZZ Test Limit Co', 'limit@example.com', p_per_hour => 100, p_per_day => 1) ->> 'limited', 'true');
SELECT sv.same('nor one from a new address past the whole door''s day', sv.land(repeat('d', 64), 'ZZ Test Door Co', 'door@example.com', p_door => 9) ->> 'limited', 'true');
RESET ROLE;
SELECT sv.same('a limited post wrote nothing', sv.written(), '5 companies, 3 applied, 5 links, 9 counted');
-- Sixty asks of a visitor's, from one address: the vendor's door does not count them.
INSERT INTO public.site_asks (address_hash) SELECT repeat('e', 64) FROM generate_series(1, 60);
SELECT sv.as_role('service_role');
SET LOCAL ROLE service_role;
SELECT sv.same('a visitor''s asks use up none of a vendor''s limit', sv.land(repeat('e', 64), 'ZZ Test Apart Co', 'apart@example.com') ->> 'limited', 'false');
-- And the first door does not count a vendor's rows: ten stand, one of them from this address, and the ask is kept under a door of 61 and one an hour.
SELECT sv.same('a vendor''s applications use up none of a visitor''s limit',
  public.site_ask_land(repeat('f', 64), 1, 1, 61, 'ZZ Test Visitor', 'zz.test.visitor@example.com', '', 'Austin', 'Asked on the site', 'Asked on the site.', 'Asked on the site.') ->> 'limited', 'false');
SELECT sv.same('the first door still stops at its own count',
  public.site_ask_land(repeat('f', 64), 1, 1, 61, 'ZZ Test Visitor', 'zz.test.visitor@example.com', '', 'Austin', 'Asked on the site', 'Asked on the site.', 'Asked on the site.') ->> 'limited', 'true');
RESET ROLE;
SELECT sv.same('an ask is counted as an ask', (SELECT count(*)::text FROM public.site_asks WHERE door = 'ask' AND address_hash = repeat('f', 64)), '1');

-- 8 · A post the write refuses is refused whole.
SELECT sv.as_role('service_role');
SET LOCAL ROLE service_role;
SELECT sv.refused('an application with no email address is refused',
  $q$SELECT public.site_vendor_land(repeat('a', 64), 5, 20, 60, 3, 'ZZ Test No Mail Co', 'Concrete', 'ZZ Test Vendor', ' ', '+15125550177')$q$, 'An application needs a company');
SELECT sv.refused('an application with no trade is refused',
  $q$SELECT public.site_vendor_land(repeat('a', 64), 5, 20, 60, 3, 'ZZ Test No Trade Co', ' ', 'ZZ Test Vendor', 'notrade@example.com', '')$q$, 'An application needs a company');
SELECT sv.refused('an address that is not a fingerprint is refused, and its company goes with it', $q$SELECT sv.land('203.0.113.7', 'ZZ Test Bad Hash Co', 'badhash@example.com')$q$, 'site_asks_address_hash_is_a_hash');
RESET ROLE;
SELECT sv.same('a refused post wrote nothing', sv.written(), '6 companies, 4 applied, 6 links, 10 counted');
SELECT sv.refused('a counted row names one of the two doors', $q$INSERT INTO public.site_asks (address_hash, door) VALUES (repeat('a', 64), 'other')$q$, 'site_asks_door_known');
SELECT sv.same('a company removed leaves its counted row, about nothing',
  (SELECT confdeltype::text FROM pg_constraint WHERE conrelid = 'public.site_asks'::regclass AND confrelid = 'public.gc_companies'::regclass), 'n');

-- 9 · The count: a developer reads each door's apart, and nobody else signed in.
SELECT sv.as_user('00000000-0000-0000-0000-0000004992d1');
SET LOCAL ROLE authenticated;
SELECT sv.same('a developer reads each door''s count and no row',
  (SELECT (c ->> 'asks') || ' ' || (c ->> 'last_hour') || ' / ' || (c -> 'vendor' ->> 'applications') || ' ' || (c -> 'vendor' ->> 'last_day') || ' ' || (c -> 'vendor' ->> 'last_hour')
   FROM public.site_ask_counts() AS c), '61 61 / 10 10 10');
RESET ROLE;
SELECT sv.as_user('00000000-0000-0000-0000-0000004992d2');
SET LOCAL ROLE authenticated;
SELECT sv.refused('the owner reads no count', $q$SELECT public.site_ask_counts()$q$, 'Only a developer reads the door''s count.');
RESET ROLE;

DO $$ BEGIN RAISE NOTICE 'site_vendor PASSED'; END $$;
ROLLBACK;
