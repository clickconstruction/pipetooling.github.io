-- The door a candidate's card opens their Messages thread through (punch list #450, PR 9, migration
-- *_contact_for_team_prospect): contact_for_team_prospect finds the candidate's own contact, or makes it with the number
-- and the address their card keeps, once, however often it is pressed; only the office opens it, and only someone who
-- may work the card, each in words; a training account and a digital twin find one and never make one; a column share
-- opens its own column's cards and no other; a contact a stranger's text made gains the card's number; a card deleted
-- leaves the thread as a number nobody has named that keeps the name. Fixtures are written as postgres; presses run as
-- each user; everything rolls back. Raises on the first failed assertion; ends with
-- "contact_for_team_prospect PASSED". See scripts/pgtest-contact-for-team-prospect.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

-- A dev; an assistant who holds the Hiring board; one with a share of the Plumber column alone; one with neither; a
-- superintendent, outside the office; a board holder in training mode; a board holder who is a digital twin.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000000c5d1', 'dev@hire.test'),
  ('00000000-0000-0000-0000-00000000c5d2', 'board@hire.test'),
  ('00000000-0000-0000-0000-00000000c5d3', 'share@hire.test'),
  ('00000000-0000-0000-0000-00000000c5d4', 'neither@hire.test'),
  ('00000000-0000-0000-0000-00000000c5d5', 'super@hire.test'),
  ('00000000-0000-0000-0000-00000000c5d6', 'training@hire.test'),
  ('00000000-0000-0000-0000-00000000c5d7', 'twin@hire.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin, team_prospects_access) VALUES
  ('00000000-0000-0000-0000-00000000c5d1', 'dev@hire.test', 'Hire Dev', 'dev', false, false, false),
  ('00000000-0000-0000-0000-00000000c5d2', 'board@hire.test', 'Rosa', 'assistant', false, false, true),
  ('00000000-0000-0000-0000-00000000c5d3', 'share@hire.test', 'Theo', 'assistant', false, false, false),
  ('00000000-0000-0000-0000-00000000c5d4', 'neither@hire.test', 'Imani', 'assistant', false, false, false),
  ('00000000-0000-0000-0000-00000000c5d5', 'super@hire.test', 'Hire Super', 'superintendent', false, false, false),
  ('00000000-0000-0000-0000-00000000c5d6', 'training@hire.test', 'Hire Training', 'assistant', true, false, true),
  ('00000000-0000-0000-0000-00000000c5d7', 'twin@hire.test', 'Hire Twin', 'assistant', false, true, true)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only,
    is_digital_twin = EXCLUDED.is_digital_twin, team_prospects_access = EXCLUDED.team_prospects_access;

-- Two columns. Ana Reyes under Plumber, with a number and an address as typed. Bo Lund under Helper, with nothing on
-- file. Cy Marsh under Plumber, whose text the office named a candidate on Messages: a contact with no channel yet.
INSERT INTO public.team_prospect_roles (id, master_user_id, created_by, name, position) VALUES
  ('00000000-0000-0000-0000-00000000c5e1', '00000000-0000-0000-0000-00000000c5d1', '00000000-0000-0000-0000-00000000c5d1', 'Plumber', 0),
  ('00000000-0000-0000-0000-00000000c5e2', '00000000-0000-0000-0000-00000000c5d1', '00000000-0000-0000-0000-00000000c5d1', 'Helper', 1);
INSERT INTO public.team_prospect_role_shares (role_id, user_id, shared_by) VALUES
  ('00000000-0000-0000-0000-00000000c5e1', '00000000-0000-0000-0000-00000000c5d3', '00000000-0000-0000-0000-00000000c5d2');
INSERT INTO public.team_prospects (id, master_user_id, created_by, name, phone_number, email, role_id) VALUES
  ('00000000-0000-0000-0000-00000000c5c1', '00000000-0000-0000-0000-00000000c5d1', '00000000-0000-0000-0000-00000000c5d2', 'Ana Reyes',
   '+1 (512) 555-0147', ' Ana.Reyes@Example.com ', '00000000-0000-0000-0000-00000000c5e1'),
  ('00000000-0000-0000-0000-00000000c5c2', '00000000-0000-0000-0000-00000000c5d1', '00000000-0000-0000-0000-00000000c5d2', 'Bo Lund',
   NULL, NULL, '00000000-0000-0000-0000-00000000c5e2'),
  ('00000000-0000-0000-0000-00000000c5c3', '00000000-0000-0000-0000-00000000c5d1', '00000000-0000-0000-0000-00000000c5d2', 'Cy Marsh',
   '210-555-0163', NULL, '00000000-0000-0000-0000-00000000c5e1');
INSERT INTO public.contacts (id, kind, team_prospect_id, name) VALUES
  ('00000000-0000-0000-0000-00000000c5a3', 'candidate', '00000000-0000-0000-0000-00000000c5c3', 'Cy Marsh');

CREATE SCHEMA cft;
CREATE FUNCTION cft.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
-- A statement refused, its words holding `want`; its writes go with the refusal (a subtransaction).
CREATE FUNCTION cft.refused(label text, stmt text, want text) RETURNS void LANGUAGE plpgsql AS $$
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
CREATE FUNCTION cft.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
END $$;
CREATE FUNCTION cft.as_anon() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
END $$;
-- A contact as one line: its kind, which card, its name, and its channels' keys in order.
CREATE FUNCTION cft.contact(p_id uuid) RETURNS text LANGUAGE sql AS $$
  SELECT x.kind || ' ' || coalesce(right(x.team_prospect_id::text, 4), '-') || ' ' || coalesce(x.name, '-')
    || ' [' || coalesce((SELECT string_agg(ch.kind || ':' || ch.key, ', ' ORDER BY ch.kind) FROM public.contact_channels ch WHERE ch.contact_id = x.id), '') || ']'
  FROM public.contacts x WHERE x.id = p_id
$$;
CREATE TABLE cft.got (label text PRIMARY KEY, id uuid);
GRANT USAGE ON SCHEMA cft TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA cft TO anon, authenticated, service_role;
GRANT ALL ON cft.got TO authenticated;

-- 1 · Who may open the door: the office, and of the office only someone who may work the card. Nobody signed out.
SELECT cft.as_user('00000000-0000-0000-0000-00000000c5d5');
SET LOCAL ROLE authenticated;
SELECT cft.refused('a superintendent opens no candidate''s thread', $q$SELECT public.contact_for_team_prospect('00000000-0000-0000-0000-00000000c5c1')$q$,
  'Only the office can open a candidate''s thread.');
RESET ROLE;
SELECT cft.as_anon();
SET LOCAL ROLE anon;
SELECT cft.refused('nobody signed out opens it', $q$SELECT public.contact_for_team_prospect('00000000-0000-0000-0000-00000000c5c1')$q$, 'permission denied');
RESET ROLE;
SELECT cft.as_user('00000000-0000-0000-0000-00000000c5d4');
SET LOCAL ROLE authenticated;
SELECT cft.refused('the office without the board or a share opens none', $q$SELECT public.contact_for_team_prospect('00000000-0000-0000-0000-00000000c5c1')$q$,
  'Only the people who work this candidate''s card can open their thread.');
RESET ROLE;
SELECT cft.as_user('00000000-0000-0000-0000-00000000c5d2');
SET LOCAL ROLE authenticated;
SELECT cft.refused('a candidate not there', $q$SELECT public.contact_for_team_prospect('00000000-0000-0000-0000-00000000c5ff')$q$,
  'That candidate is not there.');
RESET ROLE;

-- 2 · Training mode and a twin make nothing, in words, and nothing is made.
SELECT cft.as_user('00000000-0000-0000-0000-00000000c5d6');
SET LOCAL ROLE authenticated;
SELECT cft.refused('a training account starts no thread', $q$SELECT public.contact_for_team_prospect('00000000-0000-0000-0000-00000000c5c1')$q$,
  'A training account cannot start a candidate''s thread.');
RESET ROLE;
SELECT cft.as_user('00000000-0000-0000-0000-00000000c5d7');
SET LOCAL ROLE authenticated;
SELECT cft.refused('a twin starts no thread', $q$SELECT public.contact_for_team_prospect('00000000-0000-0000-0000-00000000c5c1')$q$,
  'A digital twin cannot start a candidate''s thread.');
RESET ROLE;
SELECT cft.same('nothing was made for Ana', (
  SELECT count(*)::text FROM public.contacts WHERE team_prospect_id = '00000000-0000-0000-0000-00000000c5c1'), '0');

-- 3 · The board's holder makes Ana's own contact, a candidate, with her number and address as keys.
SELECT cft.as_user('00000000-0000-0000-0000-00000000c5d2');
SET LOCAL ROLE authenticated;
INSERT INTO cft.got VALUES ('ana', public.contact_for_team_prospect('00000000-0000-0000-0000-00000000c5c1'));
RESET ROLE;
SELECT cft.same('Ana''s own contact, her number and her address', cft.contact((SELECT id FROM cft.got WHERE label = 'ana')),
  'candidate c5c1 Ana Reyes [email:ana.reyes@example.com, phone:5125550147]');

-- 4 · Pressed again, by a dev, it is the same contact: one contact, two channels.
SELECT cft.as_user('00000000-0000-0000-0000-00000000c5d1');
SET LOCAL ROLE authenticated;
SELECT cft.same('a second press finds the same contact', public.contact_for_team_prospect('00000000-0000-0000-0000-00000000c5c1')::text,
  (SELECT id::text FROM cft.got WHERE label = 'ana'));
RESET ROLE;
SELECT cft.same('still one contact on Ana''s card and two channels', (
  SELECT count(*)::text || ' ' || (SELECT count(*) FROM public.contact_channels ch JOIN public.contacts x ON x.id = ch.contact_id WHERE x.team_prospect_id = '00000000-0000-0000-0000-00000000c5c1')::text
  FROM public.contacts WHERE team_prospect_id = '00000000-0000-0000-0000-00000000c5c1'), '1 2');

-- 5 · A column share opens the cards of its column, and no card of another.
SELECT cft.as_user('00000000-0000-0000-0000-00000000c5d3');
SET LOCAL ROLE authenticated;
SELECT cft.same('the Plumber column''s share finds Ana''s', public.contact_for_team_prospect('00000000-0000-0000-0000-00000000c5c1')::text,
  (SELECT id::text FROM cft.got WHERE label = 'ana'));
SELECT cft.refused('and opens no Helper card', $q$SELECT public.contact_for_team_prospect('00000000-0000-0000-0000-00000000c5c2')$q$,
  'Only the people who work this candidate''s card can open their thread.');
RESET ROLE;

-- 6 · Training mode and a twin find the contact once it is there: a find is a read.
SELECT cft.as_user('00000000-0000-0000-0000-00000000c5d6');
SET LOCAL ROLE authenticated;
SELECT cft.same('a training account finds Ana''s', public.contact_for_team_prospect('00000000-0000-0000-0000-00000000c5c1')::text,
  (SELECT id::text FROM cft.got WHERE label = 'ana'));
RESET ROLE;
SELECT cft.as_user('00000000-0000-0000-0000-00000000c5d7');
SET LOCAL ROLE authenticated;
SELECT cft.same('a twin finds Ana''s', public.contact_for_team_prospect('00000000-0000-0000-0000-00000000c5c1')::text,
  (SELECT id::text FROM cft.got WHERE label = 'ana'));
RESET ROLE;

-- 7 · Nothing on file makes a contact with no channel. A contact a stranger's text made gains the card's number.
SELECT cft.as_user('00000000-0000-0000-0000-00000000c5d2');
SET LOCAL ROLE authenticated;
INSERT INTO cft.got VALUES ('bo', public.contact_for_team_prospect('00000000-0000-0000-0000-00000000c5c2'));
SELECT cft.same('Cy''s contact is the one already there', public.contact_for_team_prospect('00000000-0000-0000-0000-00000000c5c3')::text,
  '00000000-0000-0000-0000-00000000c5a3');
RESET ROLE;
SELECT cft.same('Bo, with nothing on file', cft.contact((SELECT id FROM cft.got WHERE label = 'bo')), 'candidate c5c2 Bo Lund []');
SELECT cft.same('Cy''s gains the card''s number', cft.contact('00000000-0000-0000-0000-00000000c5a3'), 'candidate c5c3 Cy Marsh [phone:2105550163]');

-- 8 · A card deleted leaves the thread: Ana becomes a number nobody has named that keeps her name and her line.
INSERT INTO public.messages (contact_id, channel, direction, body)
SELECT id, 'text', 'in', 'I can start Monday.' FROM cft.got WHERE label = 'ana';
DELETE FROM public.team_prospects WHERE id = '00000000-0000-0000-0000-00000000c5c1';
SELECT cft.same('Ana is gone from the Hiring board', (SELECT count(*)::text FROM public.team_prospects WHERE id = '00000000-0000-0000-0000-00000000c5c1'), '0');
SELECT cft.same('her contact keeps her name, her number and her line', cft.contact((SELECT id FROM cft.got WHERE label = 'ana'))
  || ' ' || (SELECT count(*)::text FROM public.messages m JOIN cft.got g ON g.id = m.contact_id WHERE g.label = 'ana'),
  'unknown - Ana Reyes [email:ana.reyes@example.com, phone:5125550147] 1');

DO $$ BEGIN RAISE NOTICE 'contact_for_team_prospect PASSED'; END $$;
ROLLBACK;
