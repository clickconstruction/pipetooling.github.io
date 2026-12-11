-- The site's public door (punch list #499, PR 1, migration *_site_asks): site_ask_land writes all of a visitor's ask
-- or none, for the server's own key alone; the table it counts is closed to everyone signed in and signed out;
-- contact_for_prospect answers the server's key and still refuses everyone it refused before, in the same words; a
-- developer reads the count and nobody else does. Fixtures are written as postgres; each call runs as its caller;
-- everything rolls back. Raises on the first failed assertion; ends with "site_asks PASSED". See
-- scripts/pgtest-site-asks.sh. Never against prod. Every name and number is made up.
\set ON_ERROR_STOP 1
BEGIN;

-- A dev; four accounts of the owner's role: a sample account (the oldest), one in training, then the one the ask must
-- land on, then a newer one; and a superintendent, outside the office.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000499d1', 'dev@site.test'),
  ('00000000-0000-0000-0000-0000000499d2', 'training-owner@site.test'),
  ('00000000-0000-0000-0000-0000000499d3', 'owner@site.test'),
  ('00000000-0000-0000-0000-0000000499d4', 'newer-owner@site.test'),
  ('00000000-0000-0000-0000-0000000499d5', 'super@site.test'),
  ('00000000-0000-0000-0000-0000000499d6', 'sample-owner@site.test');
INSERT INTO public.users (id, email, name, role, read_only, is_sample) VALUES
  ('00000000-0000-0000-0000-0000000499d1', 'dev@site.test', 'Site Dev', 'dev', false, false),
  ('00000000-0000-0000-0000-0000000499d2', 'training-owner@site.test', 'Training Owner', 'master_technician', true, false),
  ('00000000-0000-0000-0000-0000000499d3', 'owner@site.test', 'The Owner', 'master_technician', false, false),
  ('00000000-0000-0000-0000-0000000499d4', 'newer-owner@site.test', 'Newer Owner', 'master_technician', false, false),
  ('00000000-0000-0000-0000-0000000499d5', 'super@site.test', 'Site Super', 'superintendent', false, false),
  ('00000000-0000-0000-0000-0000000499d6', 'sample-owner@site.test', 'Sample Owner', 'master_technician', false, true)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_sample = EXCLUDED.is_sample;
-- Every other owner's account in the bed is newer than these four.
UPDATE public.users SET created_at = '1998-01-01' WHERE id = '00000000-0000-0000-0000-0000000499d6';
UPDATE public.users SET created_at = '1999-01-01' WHERE id = '00000000-0000-0000-0000-0000000499d2';
UPDATE public.users SET created_at = '2000-01-01' WHERE id = '00000000-0000-0000-0000-0000000499d3';
UPDATE public.users SET created_at = '2001-01-01' WHERE id = '00000000-0000-0000-0000-0000000499d4';

CREATE SCHEMA sa;
CREATE FUNCTION sa.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
-- A statement refused, its words holding `want`; its writes go with the refusal (a subtransaction).
CREATE FUNCTION sa.refused(label text, stmt text, want text) RETURNS void LANGUAGE plpgsql AS $$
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
CREATE FUNCTION sa.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
-- A request with a role and no person: anon, the server's own key, or a signed-in role with nobody in it. The bed's
-- auth.role() reads request.jwt.claim.role alone, so each helper sets it beside the claims.
CREATE FUNCTION sa.as_role(p_role text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('role', p_role)::text, true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', p_role, true);
END $$;
-- One ask through the door, with the kernel's limits unless the test hands others.
CREATE FUNCTION sa.land(p_hash text, p_email text, p_per_hour integer DEFAULT 5, p_per_day integer DEFAULT 20, p_door integer DEFAULT 60) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.site_ask_land(p_hash, p_per_hour, p_per_day, p_door, ' ZZ Test Visitor ', p_email, '+15125550142', 'Austin', 'Asked on the site',
    E'Asked on the site.\nCompany: ZZ Test Owner LLC', E'Asked on the site. City: Austin.\n\nOur plumber left.')
$$;
-- What the door has written, as one line: asks, asks tied to a prospect, prospects from the site, their contacts, their lines.
CREATE FUNCTION sa.written() RETURNS text LANGUAGE sql AS $$
  SELECT (SELECT count(*) FROM public.site_asks)::text || ' asks, '
    || (SELECT count(*) FROM public.site_asks WHERE prospect_id IS NOT NULL)::text || ' tied, '
    || (SELECT count(*) FROM public.prospects WHERE source = 'Asked on the site')::text || ' prospects, '
    || (SELECT count(*) FROM public.contacts x JOIN public.prospects p ON p.id = x.prospect_id WHERE p.source = 'Asked on the site')::text || ' contacts, '
    || (SELECT count(*) FROM public.messages m JOIN public.contacts x ON x.id = m.contact_id JOIN public.prospects p ON p.id = x.prospect_id WHERE p.source = 'Asked on the site')::text || ' lines'
$$;
CREATE TABLE sa.got (label text PRIMARY KEY, j jsonb);
GRANT USAGE ON SCHEMA sa TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA sa TO anon, authenticated, service_role;
GRANT ALL ON sa.got TO authenticated, service_role;

-- 1 · Who may land an ask: the server's own key, and nobody else. Nothing is written by a refusal.
SELECT sa.as_role('anon');
SET LOCAL ROLE anon;
SELECT sa.refused('nobody signed out lands an ask', $q$SELECT sa.land(repeat('a', 64), 'zz.test.visitor@example.com')$q$, 'permission denied');
SELECT sa.refused('nobody signed out reads the table', $q$SELECT count(*) FROM public.site_asks$q$, 'permission denied');
SELECT sa.refused('nobody signed out reads the count', $q$SELECT public.site_ask_counts()$q$, 'permission denied');
RESET ROLE;
SELECT sa.as_user('00000000-0000-0000-0000-0000000499d1');
SET LOCAL ROLE authenticated;
SELECT sa.refused('a developer signed in lands no ask', $q$SELECT sa.land(repeat('a', 64), 'zz.test.visitor@example.com')$q$, 'permission denied');
SELECT sa.refused('a developer signed in reads no row', $q$SELECT count(*) FROM public.site_asks$q$, 'permission denied');
SELECT sa.refused('a developer signed in writes no row', $q$INSERT INTO public.site_asks (address_hash) VALUES (repeat('a', 64))$q$, 'permission denied');
RESET ROLE;
SELECT sa.as_user('00000000-0000-0000-0000-0000000499d3');
SET LOCAL ROLE authenticated;
SELECT sa.refused('the owner signed in lands no ask', $q$SELECT sa.land(repeat('a', 64), 'zz.test.visitor@example.com')$q$, 'permission denied');
RESET ROLE;
SELECT sa.same('a refusal wrote nothing', sa.written(), '0 asks, 0 tied, 0 prospects, 0 contacts, 0 lines');

-- 2 · A kept ask: the asks row, a person's row on Prospects owned by the owner's account, its contact, one line.
SELECT sa.as_role('service_role');
SET LOCAL ROLE service_role;
INSERT INTO sa.got VALUES ('first', sa.land(repeat('a', 64), ' ZZ.Test.Visitor@Example.com '));
RESET ROLE;
SELECT sa.same('the first ask is kept', (SELECT (j ->> 'limited') FROM sa.got WHERE label = 'first'), 'false');
SELECT sa.same('all of it is written, once', sa.written(), '1 asks, 1 tied, 1 prospects, 1 contacts, 1 lines');
SELECT sa.same('the row is a person''s, under Jobs to build, owned by the oldest active owner who is not a sample and not in training',
  (SELECT p.kind || ' ' || p.is_person::text || ' ' || p.company_name || ' / ' || p.contact_name || ' ' || right(p.master_user_id::text, 4) || ' ' || right(p.created_by::text, 4)
     || ' ' || p.address || ' ' || p.contact_phone || ' ' || p.email
   FROM public.prospects p WHERE p.id = (SELECT (j ->> 'prospect_id')::uuid FROM sa.got WHERE label = 'first')),
  'gc_lead true ZZ Test Visitor / ZZ Test Visitor 99d3 99d3 Austin +15125550142 ZZ.Test.Visitor@Example.com');
SELECT sa.same('its contact is a lead on that row, named, with the phone and the email, waiting with nobody on it',
  (SELECT x.kind || ' ' || coalesce(x.name, '-') || ' ' || x.state || ' ' || coalesce(x.has_user_id::text, 'nobody')
     || ' [' || (SELECT string_agg(ch.kind || ':' || ch.key, ', ' ORDER BY ch.kind) FROM public.contact_channels ch WHERE ch.contact_id = x.id) || ']'
   FROM public.contacts x WHERE x.id = (SELECT (j ->> 'contact_id')::uuid FROM sa.got WHERE label = 'first')
     AND x.prospect_id = (SELECT (j ->> 'prospect_id')::uuid FROM sa.got WHERE label = 'first')),
  'lead ZZ Test Visitor waiting nobody [email:zz.test.visitor@example.com, phone:5125550142]');
SELECT sa.same('its line is theirs, on the portal channel, with their words',
  (SELECT m.channel || ' ' || m.direction || ' ' || m.body FROM public.messages m WHERE m.id = (SELECT (j ->> 'message_id')::uuid FROM sa.got WHERE label = 'first')
     AND m.contact_id = (SELECT (j ->> 'contact_id')::uuid FROM sa.got WHERE label = 'first')),
  E'portal in Asked on the site. City: Austin.\n\nOur plumber left.');

-- 3 · The limit, counted under the lock: past it nothing is written.
SELECT sa.as_role('service_role');
SET LOCAL ROLE service_role;
SELECT sa.same('the second to the fifth of an hour are kept',
  (SELECT string_agg(sa.land(repeat('a', 64), 'zz.test.visitor@example.com') ->> 'limited', ' ') FROM generate_series(2, 5)), 'false false false false');
SELECT sa.same('the sixth of an hour from one address is not', sa.land(repeat('a', 64), 'zz.test.visitor@example.com') ->> 'limited', 'true');
SELECT sa.same('nor one past the day''s count for the address', sa.land(repeat('a', 64), 'zz.test.visitor@example.com', 100, 5) ->> 'limited', 'true');
SELECT sa.same('nor one from a new address past the whole door''s day', sa.land(repeat('b', 64), 'zz.test.visitor@example.com', 5, 20, 5) ->> 'limited', 'true');
RESET ROLE;
SELECT sa.same('a limited ask wrote nothing', sa.written(), '5 asks, 5 tied, 5 prospects, 5 contacts, 5 lines');
SELECT sa.as_role('service_role');
SET LOCAL ROLE service_role;
SELECT sa.same('a new address under every limit is kept', sa.land(repeat('b', 64), 'zz.test.visitor@example.com') ->> 'limited', 'false');
SELECT sa.refused('an ask with neither a phone nor an email is refused whole',
  $q$SELECT public.site_ask_land(repeat('c', 64), 5, 20, 60, 'ZZ Test Visitor', '', ' ', 'Austin', 'Asked on the site', 'notes', 'words')$q$, 'An ask needs a name');
SELECT sa.refused('an address that is not a fingerprint is refused whole', $q$SELECT sa.land('203.0.113.7', 'zz.test.visitor@example.com')$q$, 'site_asks_address_hash_is_a_hash');
RESET ROLE;
SELECT sa.same('a refused ask wrote nothing', sa.written(), '6 asks, 6 tied, 6 prospects, 6 contacts, 6 lines');

-- 4 · A row past thirty days is dropped as the door works, and a deleted prospect leaves its ask to count.
INSERT INTO public.site_asks (address_hash, asked_at) VALUES (repeat('d', 64), clock_timestamp() - interval '40 days');
SELECT sa.as_role('service_role');
SET LOCAL ROLE service_role;
SELECT sa.same('an ask from a third address is kept', sa.land(repeat('e', 64), 'zz.test.visitor@example.com') ->> 'limited', 'false');
RESET ROLE;
SELECT sa.same('the old row is gone', (SELECT count(*)::text FROM public.site_asks WHERE address_hash = repeat('d', 64)), '0');

-- 5 · contact_for_prospect: the server's key is answered, and everyone refused before is refused still, in the same words.
SELECT sa.as_role('service_role');
SET LOCAL ROLE service_role;
SELECT sa.same('the server''s key finds the first ask''s contact',
  public.contact_for_prospect((SELECT (j ->> 'prospect_id')::uuid FROM sa.got WHERE label = 'first'))::text, (SELECT j ->> 'contact_id' FROM sa.got WHERE label = 'first'));
RESET ROLE;
SELECT sa.as_user('00000000-0000-0000-0000-0000000499d3');
SET LOCAL ROLE authenticated;
SELECT sa.same('the owner signed in finds it too, as before',
  public.contact_for_prospect((SELECT (j ->> 'prospect_id')::uuid FROM sa.got WHERE label = 'first'))::text, (SELECT j ->> 'contact_id' FROM sa.got WHERE label = 'first'));
RESET ROLE;
SELECT sa.as_user('00000000-0000-0000-0000-0000000499d5');
SET LOCAL ROLE authenticated;
SELECT sa.refused('a superintendent is refused as before', format('SELECT public.contact_for_prospect(%L)', (SELECT j ->> 'prospect_id' FROM sa.got WHERE label = 'first')),
  'Only the office texts a prospect.');
RESET ROLE;
SELECT sa.as_role('authenticated');
SET LOCAL ROLE authenticated;
SELECT sa.refused('a signed-in role with nobody in it is refused as before', format('SELECT public.contact_for_prospect(%L)', (SELECT j ->> 'prospect_id' FROM sa.got WHERE label = 'first')),
  'Sign in to text a prospect.');
RESET ROLE;
SELECT sa.as_role('anon');
SET LOCAL ROLE anon;
SELECT sa.refused('nobody signed out is answered', $q$SELECT public.contact_for_prospect('00000000-0000-0000-0000-0000000499ff')$q$, 'permission denied');
RESET ROLE;
-- The service role's name in a request that still carries a person is that person's call, never the key's.
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000499d5', 'role', 'service_role')::text, true);
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000499d5', true);
SELECT set_config('request.jwt.claim.role', 'service_role', true);
SET LOCAL ROLE authenticated;
SELECT sa.refused('a person is held to the person''s gates whatever role the request names', format('SELECT public.contact_for_prospect(%L)', (SELECT j ->> 'prospect_id' FROM sa.got WHERE label = 'first')),
  'Only the office texts a prospect.');
RESET ROLE;

-- 6 · The count: a developer reads it, and nobody else signed in.
SELECT sa.as_user('00000000-0000-0000-0000-0000000499d1');
SET LOCAL ROLE authenticated;
SELECT sa.same('a developer reads the count and no row', (SELECT (c ->> 'asks') || ' ' || (c ->> 'last_day') || ' ' || (c ->> 'last_hour') FROM public.site_ask_counts() AS c), '7 7 7');
RESET ROLE;
SELECT sa.as_user('00000000-0000-0000-0000-0000000499d3');
SET LOCAL ROLE authenticated;
SELECT sa.refused('the owner reads no count', $q$SELECT public.site_ask_counts()$q$, 'Only a developer reads the door''s count.');
RESET ROLE;

-- 7 · A prospect deleted leaves its ask to count, tied to nothing.
DELETE FROM public.messages WHERE contact_id = (SELECT (j ->> 'contact_id')::uuid FROM sa.got WHERE label = 'first');
DELETE FROM public.contacts WHERE id = (SELECT (j ->> 'contact_id')::uuid FROM sa.got WHERE label = 'first');
DELETE FROM public.prospects WHERE id = (SELECT (j ->> 'prospect_id')::uuid FROM sa.got WHERE label = 'first');
SELECT sa.same('the ask still counts, tied to nothing',
  (SELECT count(*)::text || ' ' || count(prospect_id)::text FROM public.site_asks WHERE id = (SELECT (j ->> 'ask_id')::uuid FROM sa.got WHERE label = 'first')), '1 0');

DO $$ BEGIN RAISE NOTICE 'site_asks PASSED'; END $$;
ROLLBACK;
