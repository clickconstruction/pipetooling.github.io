-- The bids of the day, the ground (punch list #445, migration *_bid_day_ground): the beat by bid, the list a person
-- keeps and the read of a person's own day. An estimator's beats land in five-minute buckets and stop at the cap;
-- a person in training mode, a twin and nobody write none; no client writes the beat's table; the beat is read by
-- the person, the owner, a dev and an app activity viewer and by nobody else; the day's read holds the person's own
-- changes and not another's, counts the app's own writes apart and leaves yesterday out; the list is kept, changed
-- and read back, is refused for an old day, and is read by whoever reads the person's clock sessions and by whoever
-- can read the row's bid (punch list #469, migration *_bid_day_read_by_bid); a bid added by hand keeps the time the
-- person said for it, and a bid the app saw keeps none (punch list #475, migration *_bid_day_said_seconds).
-- A person says where a quiet stretch of their day went: to a bid, to no bid, or back to the app's guess; the day's
-- rows never overlap; the say is refused for an old day, a bid they cannot open, training mode, a twin and nobody; it
-- is read by the person, the office and a dev (punch list #475, migration *_bid_day_said_stretches).
-- The takeoff tool's beat counts for the person and the bid it names by its own ids, for the service role alone
-- (punch list #475, migration *_takeoff_tool_beat).
-- Everything rolls back. Raises on the first failed assertion; ends with "bid_day PASSED". See scripts/pgtest-bid-day.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

-- Wendi and Kim (estimators), Rosa (assistant), Marcus (helper), Mo (the master), Dee (dev), Tess (an estimator in
-- training mode), Robo (a twin with the estimator role), Pat (a primary who manages the second bid and no other).
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000bda01', 'wendi@bidday.test'),
  ('00000000-0000-0000-0000-0000000bda02', 'kim@bidday.test'),
  ('00000000-0000-0000-0000-0000000bda03', 'rosa@bidday.test'),
  ('00000000-0000-0000-0000-0000000bda04', 'marcus@bidday.test'),
  ('00000000-0000-0000-0000-0000000bda05', 'mo@bidday.test'),
  ('00000000-0000-0000-0000-0000000bda06', 'dee@bidday.test'),
  ('00000000-0000-0000-0000-0000000bda07', 'tess@bidday.test'),
  ('00000000-0000-0000-0000-0000000bda08', 'robo@bidday.test'),
  ('00000000-0000-0000-0000-0000000bda09', 'pat@bidday.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin) VALUES
  ('00000000-0000-0000-0000-0000000bda01', 'wendi@bidday.test', 'Bidday Wendi', 'estimator', false, false),
  ('00000000-0000-0000-0000-0000000bda02', 'kim@bidday.test', 'Bidday Kim', 'estimator', false, false),
  ('00000000-0000-0000-0000-0000000bda03', 'rosa@bidday.test', 'Bidday Rosa', 'assistant', false, false),
  ('00000000-0000-0000-0000-0000000bda04', 'marcus@bidday.test', 'Bidday Marcus', 'helpers', false, false),
  ('00000000-0000-0000-0000-0000000bda05', 'mo@bidday.test', 'Bidday Mo', 'master_technician', false, false),
  ('00000000-0000-0000-0000-0000000bda06', 'dee@bidday.test', 'Bidday Dee', 'dev', false, false),
  ('00000000-0000-0000-0000-0000000bda07', 'tess@bidday.test', 'Bidday Tess', 'estimator', true, false),
  ('00000000-0000-0000-0000-0000000bda08', 'robo@bidday.test', 'Bidday Robo', 'estimator', false, true),
  ('00000000-0000-0000-0000-0000000bda09', 'pat@bidday.test', 'Bidday Pat', 'primary', false, false)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;

INSERT INTO public.service_types (id, name) VALUES ('00000000-0000-0000-0000-0000000bdb01', 'Bidday Plumbing');
INSERT INTO public.customers (id, master_user_id, name) VALUES ('00000000-0000-0000-0000-0000000bdc01', '00000000-0000-0000-0000-0000000bda05', 'Ridgeway Builders');
INSERT INTO public.bids (id, created_by, estimator_id, account_manager_id, service_type_id, project_name, bid_number, customer_id) VALUES
  ('00000000-0000-0000-0000-0000000bdd01', '00000000-0000-0000-0000-0000000bda03', '00000000-0000-0000-0000-0000000bda01', NULL, '00000000-0000-0000-0000-0000000bdb01', 'Ridgeway Clinic', '412', '00000000-0000-0000-0000-0000000bdc01'),
  ('00000000-0000-0000-0000-0000000bdd02', '00000000-0000-0000-0000-0000000bda03', '00000000-0000-0000-0000-0000000bda02', '00000000-0000-0000-0000-0000000bda09', '00000000-0000-0000-0000-0000000bdb01', 'Harbor Lofts', '398', '00000000-0000-0000-0000-0000000bdc01');

-- The ledger, written here as the trigger would write it. The bids rows above made rows of their own (changed_by
-- null, since nobody is signed in yet), which belong to nobody's day.
--   Wendi changed B1 twice just now, and the app wrote B2 once in her name (the Labor tab's sync on open).
--   Wendi changed B2 two days ago. Kim changed B2 just now.
-- The old row goes in first: the ledger's id grows with time, and the day's read leans on that.
INSERT INTO public.bid_changes (bid_id, table_name, record_id, op, changed, changed_by, changed_at, by_app) VALUES
  ('00000000-0000-0000-0000-0000000bdd02', 'bids', '00000000-0000-0000-0000-0000000bdd02', 'update', '{notes}', '00000000-0000-0000-0000-0000000bda01', now() - interval '2 days', false);
INSERT INTO public.bid_changes (bid_id, table_name, record_id, op, changed, changed_by, changed_at, by_app) VALUES
  ('00000000-0000-0000-0000-0000000bdd01', 'bids_count_rows', gen_random_uuid(), 'update', '{count}', '00000000-0000-0000-0000-0000000bda01', now(), false),
  ('00000000-0000-0000-0000-0000000bdd01', 'bid_pricing_assignments', gen_random_uuid(), 'insert', '{price_book_entry_id}', '00000000-0000-0000-0000-0000000bda01', now(), NULL),
  ('00000000-0000-0000-0000-0000000bdd02', 'cost_estimate_labor_rows', gen_random_uuid(), 'update', '{rough_in_hrs_per_unit}', '00000000-0000-0000-0000-0000000bda01', now(), true),
  ('00000000-0000-0000-0000-0000000bdd02', 'bids', '00000000-0000-0000-0000-0000000bdd02', 'update', '{notes}', '00000000-0000-0000-0000-0000000bda02', now(), false);
-- Wendi clocked in an hour ago, and one session of hers was revoked.
INSERT INTO public.clock_sessions (user_id, clocked_in_at, work_date, notes) VALUES
  ('00000000-0000-0000-0000-0000000bda01', now() - interval '1 hour', public.app_today(), 'Bids');
INSERT INTO public.clock_sessions (user_id, clocked_in_at, clocked_out_at, work_date, notes, revoked_at) VALUES
  ('00000000-0000-0000-0000-0000000bda01', now() - interval '3 hours', now() - interval '2 hours', public.app_today(), 'Bids', now());

CREATE SCHEMA bdt;
CREATE FUNCTION bdt.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
-- The statement must fail, and its message must hold the given words.
CREATE FUNCTION bdt.refused(label text, stmt text, words text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
  EXCEPTION WHEN OTHERS THEN
    IF position(lower(words) IN lower(SQLERRM)) = 0 THEN RAISE EXCEPTION '% was refused for another reason: %', label, SQLERRM; END IF;
    RAISE NOTICE 'ok: %', label;
    RETURN;
  END;
  RAISE EXCEPTION '% went through', label;
END $$;
CREATE FUNCTION bdt.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', CASE WHEN p_user IS NULL THEN '{}' ELSE json_build_object('sub', p_user, 'role', 'authenticated')::text END, true);
  PERFORM set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
-- The beats the signed-in person can read: "B1 pricing 180; B2 counts 60", or "none".
CREATE FUNCTION bdt.beats() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce((
    SELECT string_agg('B' || right(a.bid_id::text, 1) || ' ' || a.tab || ' ' || a.active_seconds, '; ' ORDER BY a.bid_id, a.tab)
    FROM public.user_bid_activity a), 'none')
$$;
-- The kept lists the signed-in person can read: "wendi B1 kept app 180; wendi B2 off app -", or "none".
CREATE FUNCTION bdt.lists() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce((
    SELECT string_agg(split_part(u.email, '@', 1) || ' B' || right(k.bid_id::text, 1) || ' ' || k.state || ' ' || k.source || ' ' || coalesce(k.seen_seconds::text, '-'), '; ' ORDER BY u.email, k.bid_id)
    FROM public.bid_day_entries k JOIN public.users u ON u.id = k.user_id), 'none')
$$;
-- The signed-in person's day, as the read hands it over: each bid with its own changes, the app's and its tables.
CREATE FUNCTION bdt.day_changes() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce((
    SELECT string_agg('B' || right(c ->> 'bid_id', 1) || ' own ' || (c ->> 'own') || ' app ' || (c ->> 'app') || ' ' || (SELECT string_agg(t, ',') FROM jsonb_array_elements_text(c -> 'tables') AS t), '; ' ORDER BY c ->> 'bid_id')
    FROM jsonb_array_elements(public.get_my_bid_day() -> 'changes') AS c), 'none')
$$;
-- The first second of the company's day, as seconds since 1970: what a kept stretch's start is counted from.
CREATE FUNCTION bdt.day_epoch(p_back integer DEFAULT 0) RETURNS bigint LANGUAGE sql AS $$
  SELECT extract(epoch FROM ((public.app_today() - p_back)::timestamp AT TIME ZONE 'America/Chicago'))::bigint
$$;
-- The stretches one of the signed-in reader's rows keeps for today, each as seconds into the day and seconds seen.
CREATE FUNCTION bdt.seen_of(p_bid uuid) RETURNS text LANGUAGE sql AS $$
  SELECT CASE WHEN k.seen IS NULL THEN 'null'
              ELSE coalesce((SELECT string_agg(((p ->> 0)::bigint - bdt.day_epoch())::text || ':' || (p ->> 1), ' ' ORDER BY ord)
                             FROM jsonb_array_elements(k.seen) WITH ORDINALITY AS t(p, ord)), 'none') END
  FROM public.bid_day_entries k WHERE k.bid_id = p_bid AND k.work_date = public.app_today()
$$;
-- About how long the signed-in reader said one of today's rows took, in seconds, or "-" when the row holds none.
CREATE FUNCTION bdt.said_of(p_bid uuid) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(k.said_seconds::text, '-')
  FROM public.bid_day_entries k WHERE k.bid_id = p_bid AND k.work_date = public.app_today()
$$;
-- A time of today, as minutes into the company's day.
CREATE FUNCTION bdt.at_min(p_min integer) RETURNS timestamptz LANGUAGE sql AS $$
  SELECT to_timestamp(bdt.day_epoch() + p_min * 60)
$$;
-- The stretches of today the signed-in reader can read, as minutes into the day and the bid: "540-660 B1; 720-780 -",
-- or "none". A stretch on no bid shows a dash.
CREATE FUNCTION bdt.said_stretches() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce((
    SELECT string_agg(((extract(epoch FROM s.from_at)::bigint - bdt.day_epoch()) / 60)::text || '-' || ((extract(epoch FROM s.to_at)::bigint - bdt.day_epoch()) / 60)::text || ' ' || coalesce('B' || right(s.bid_id::text, 1), '-'), '; ' ORDER BY s.from_at)
    FROM public.bid_day_said_stretches s WHERE s.work_date = public.app_today()), 'none')
$$;
GRANT USAGE ON SCHEMA bdt TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA bdt TO anon, authenticated, service_role;

SET LOCAL ROLE authenticated;

-- 1) The beat
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda01');
SELECT public.bump_user_bid_activity('00000000-0000-0000-0000-0000000bdd01', 'pricing', 60);
SELECT public.bump_user_bid_activity('00000000-0000-0000-0000-0000000bdd01', 'pricing', 60);
SELECT public.bump_user_bid_activity('00000000-0000-0000-0000-0000000bdd01', 'Pricing!', 4000);
SELECT bdt.same('three beats on one bid and tab add up in one bucket, a long one cut to 60 seconds and its tab cleaned', bdt.beats(), 'B1 pricing 180');
SELECT public.bump_user_bid_activity('00000000-0000-0000-0000-0000000bdd01', 'pricing', 60);
SELECT public.bump_user_bid_activity('00000000-0000-0000-0000-0000000bdd01', 'pricing', 60);
SELECT public.bump_user_bid_activity('00000000-0000-0000-0000-0000000bdd01', 'pricing', 60);
SELECT bdt.same('a bucket stops at 300 seconds', bdt.beats(), 'B1 pricing 300');
SELECT public.bump_user_bid_activity('00000000-0000-0000-0000-0000000bdd02', NULL, 45);
SELECT public.bump_user_bid_activity('00000000-0000-0000-0000-0000000bdd02', 'counts', 0);
SELECT public.bump_user_bid_activity('00000000-0000-0000-0000-00000000dead', 'counts', 60);
SELECT public.bump_user_bid_activity(NULL, 'counts', 60);
SELECT bdt.same('a beat with no tab lands on the empty tab; no seconds, a bid that is not there and no bid write nothing and raise nothing', bdt.beats(), 'B1 pricing 300; B2  45');
SELECT bdt.refused('a client writing the beat table', $$INSERT INTO public.user_bid_activity (user_id, bid_id, tab, bucket_at, active_seconds) VALUES ('00000000-0000-0000-0000-0000000bda01', '00000000-0000-0000-0000-0000000bdd01', 'x', now(), 10)$$, 'permission denied');
SELECT bdt.refused('a client changing a beat', $$UPDATE public.user_bid_activity SET active_seconds = 1$$, 'permission denied');

SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda07');
SELECT public.bump_user_bid_activity('00000000-0000-0000-0000-0000000bdd01', 'pricing', 60);
SELECT bdt.same('a person in training mode writes no beat', bdt.beats(), 'none');
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda08');
SELECT public.bump_user_bid_activity('00000000-0000-0000-0000-0000000bdd01', 'pricing', 60);
SELECT bdt.same('a twin writes no beat', bdt.beats(), 'none');
SELECT bdt.as_user(NULL);
SELECT public.bump_user_bid_activity('00000000-0000-0000-0000-0000000bdd01', 'pricing', 60);

-- Who reads the beat: the Activity tab's rule.
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda02');
SELECT bdt.same('another estimator reads none of her beats', bdt.beats(), 'none');
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda03');
SELECT bdt.same('the office reads none with no grant', bdt.beats(), 'none');
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda05');
SELECT bdt.same('the owner reads them', bdt.beats(), 'B1 pricing 300; B2  45');
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda06');
SELECT bdt.same('a dev reads them', bdt.beats(), 'B1 pricing 300; B2  45');
RESET ROLE;
INSERT INTO public.user_app_activity_viewers (viewer_user_id, granted_by) VALUES ('00000000-0000-0000-0000-0000000bda03', '00000000-0000-0000-0000-0000000bda06');
SET LOCAL ROLE authenticated;
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda03');
SELECT bdt.same('the office reads them once put on the app activity viewers', bdt.beats(), 'B1 pricing 300; B2  45');

-- 1b) The takeoff tool's beat (punch list #475, migration *_takeoff_tool_beat). The takeoff tool is another app with
-- its own accounts. Its server says a person is at work in a project, by its own id for the person and the project's
-- view-link tokens, and the time lands in the bucket the Bids page fills, under the tab counttooling. Kim has an
-- account there, and so have Tess (training mode) and Robo (a twin). B2 holds a project's link as a count source, and
-- B1 holds another project's link the older way, on the bid itself.
RESET ROLE;
UPDATE public.users SET counttooling_user_id = '00000000-0000-0000-0000-0000000bce02' WHERE id = '00000000-0000-0000-0000-0000000bda02';
UPDATE public.users SET counttooling_user_id = '00000000-0000-0000-0000-0000000bce07' WHERE id = '00000000-0000-0000-0000-0000000bda07';
UPDATE public.users SET counttooling_user_id = '00000000-0000-0000-0000-0000000bce08' WHERE id = '00000000-0000-0000-0000-0000000bda08';
INSERT INTO public.bid_count_sources (bid_id, link, token, imported_by) VALUES
  ('00000000-0000-0000-0000-0000000bdd02', 'https://counttooling.com/app/?t=aaaaaaaa-0000-4000-8000-0000000000b2', 'aaaaaaaa-0000-4000-8000-0000000000b2', '00000000-0000-0000-0000-0000000bda02');
UPDATE public.bids SET count_tooling_plans_link = 'https://counttooling.com/?t=AAAAAAAA-0000-4000-8000-0000000000B1' WHERE id = '00000000-0000-0000-0000-0000000bdd01';
-- Kim's beats as the database holds them, whoever asks: "B2 counttooling 60", or "none".
CREATE FUNCTION bdt.kim_beats() RETURNS text LANGUAGE sql SECURITY DEFINER AS $$
  SELECT coalesce((
    SELECT string_agg('B' || right(a.bid_id::text, 1) || ' ' || a.tab || ' ' || a.active_seconds, '; ' ORDER BY a.bid_id, a.tab)
    FROM public.user_bid_activity a WHERE a.user_id = '00000000-0000-0000-0000-0000000bda02'), 'none')
$$;
GRANT EXECUTE ON FUNCTION bdt.kim_beats() TO anon, authenticated, service_role;

SET LOCAL ROLE service_role;
SELECT bdt.same('the takeoff tool''s beat counts for the bid that holds the project''s link, whatever case the token came in', public.bump_takeoff_tool_activity('00000000-0000-0000-0000-0000000bce02', ARRAY['AAAAAAAA-0000-4000-8000-0000000000B2'], 45), 'counted');
SELECT bdt.same('... a long beat is cut to 60 seconds, and the two add up in one bucket under the tab counttooling', public.bump_takeoff_tool_activity('00000000-0000-0000-0000-0000000bce02', ARRAY['aaaaaaaa-0000-4000-8000-0000000000b2'], 600) || ' / ' || bdt.kim_beats(), 'counted / B2 counttooling 105');
SELECT bdt.same('a link kept the older way, on the bid itself, is found too', public.bump_takeoff_tool_activity('00000000-0000-0000-0000-0000000bce02', ARRAY['not a token', 'aaaaaaaa-0000-4000-8000-0000000000b1']) || ' / ' || bdt.kim_beats(), 'counted / B1 counttooling 60; B2 counttooling 105');
SELECT bdt.same('a person''s seen time in one five minutes stops at five minutes over every bid: the last beat that fits is cut, and the next is not counted', public.bump_takeoff_tool_activity('00000000-0000-0000-0000-0000000bce02', ARRAY['aaaaaaaa-0000-4000-8000-0000000000b2']) || ' / ' || public.bump_takeoff_tool_activity('00000000-0000-0000-0000-0000000bce02', ARRAY['aaaaaaaa-0000-4000-8000-0000000000b1']) || ' / ' || public.bump_takeoff_tool_activity('00000000-0000-0000-0000-0000000bce02', ARRAY['aaaaaaaa-0000-4000-8000-0000000000b2']) || ' / ' || public.bump_takeoff_tool_activity('00000000-0000-0000-0000-0000000bce02', ARRAY['aaaaaaaa-0000-4000-8000-0000000000b1']) || ' / ' || bdt.kim_beats(), 'counted / counted / counted / these five minutes are full / B1 counttooling 120; B2 counttooling 180');
SELECT bdt.same('a project no bid holds is not counted, and says so', public.bump_takeoff_tool_activity('00000000-0000-0000-0000-0000000bce02', ARRAY['aaaaaaaa-0000-4000-8000-0000000000ff']), 'no bid holds this project');
SELECT bdt.same('... nor a project with no view link, or a token that is not one', public.bump_takeoff_tool_activity('00000000-0000-0000-0000-0000000bce02', ARRAY[]::text[]) || ' / ' || public.bump_takeoff_tool_activity('00000000-0000-0000-0000-0000000bce02', ARRAY['t=1', NULL]) || ' / ' || public.bump_takeoff_tool_activity('00000000-0000-0000-0000-0000000bce02', NULL), 'no bid holds this project / no bid holds this project / no bid holds this project');
SELECT bdt.same('an account nobody here is linked to is not counted', public.bump_takeoff_tool_activity('00000000-0000-0000-0000-0000000bceff', ARRAY['aaaaaaaa-0000-4000-8000-0000000000b2']) || ' / ' || public.bump_takeoff_tool_activity(NULL, ARRAY['aaaaaaaa-0000-4000-8000-0000000000b2']), 'no person linked / no person linked');
SELECT bdt.same('no seconds count nothing', public.bump_takeoff_tool_activity('00000000-0000-0000-0000-0000000bce02', ARRAY['aaaaaaaa-0000-4000-8000-0000000000b2'], 0) || ' / ' || public.bump_takeoff_tool_activity('00000000-0000-0000-0000-0000000bce02', ARRAY['aaaaaaaa-0000-4000-8000-0000000000b2'], -30), 'nothing to count / nothing to count');
SELECT bdt.same('a person in training mode and a twin are not counted', public.bump_takeoff_tool_activity('00000000-0000-0000-0000-0000000bce07', ARRAY['aaaaaaaa-0000-4000-8000-0000000000b2']) || ' / ' || public.bump_takeoff_tool_activity('00000000-0000-0000-0000-0000000bce08', ARRAY['aaaaaaaa-0000-4000-8000-0000000000b2']), 'this person is not counted / this person is not counted');
RESET ROLE;
-- Nobody is signed in for these two writes: archived_at is the archive flow's own column.
SELECT bdt.as_user(NULL);
UPDATE public.users SET archived_at = now() WHERE id = '00000000-0000-0000-0000-0000000bda02';
SET LOCAL ROLE service_role;
SELECT bdt.same('an archived person is not counted, and nothing more was written', public.bump_takeoff_tool_activity('00000000-0000-0000-0000-0000000bce02', ARRAY['aaaaaaaa-0000-4000-8000-0000000000b2']) || ' / ' || bdt.kim_beats(), 'this person is not counted / B1 counttooling 120; B2 counttooling 180');
RESET ROLE;
UPDATE public.users SET archived_at = NULL WHERE id = '00000000-0000-0000-0000-0000000bda02';

-- Only the service role calls it: no signed-in person writes time through it, their own or another's.
SET LOCAL ROLE authenticated;
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda02');
SELECT bdt.refused('a signed-in person calling the takeoff tool''s beat', $$SELECT public.bump_takeoff_tool_activity('00000000-0000-0000-0000-0000000bce02', ARRAY['aaaaaaaa-0000-4000-8000-0000000000b2'])$$, 'permission denied');
SELECT bdt.same('the person reads the time as her own beats', bdt.beats(), 'B1 counttooling 120; B2 counttooling 180');
SELECT bdt.same('... and her day holds it, so the clock-out list and the day''s window count it as seen', (SELECT string_agg('B' || right(b ->> 'bid_id', 1) || ' ' || (b ->> 'tab') || ' ' || (b ->> 'seconds'), '; ' ORDER BY b ->> 'bid_id') FROM jsonb_array_elements(public.get_my_bid_day() -> 'beats') b), 'B1 counttooling 120; B2 counttooling 180');
SELECT bdt.as_user(NULL);
SET LOCAL ROLE anon;
SELECT bdt.refused('nobody calling the takeoff tool''s beat', $$SELECT public.bump_takeoff_tool_activity('00000000-0000-0000-0000-0000000bce02', ARRAY['aaaaaaaa-0000-4000-8000-0000000000b2'])$$, 'permission denied');
-- The rest of the bed reads the day as it stood before this section.
RESET ROLE;
DELETE FROM public.user_bid_activity WHERE tab = 'counttooling';
DELETE FROM public.bid_count_sources WHERE bid_id = '00000000-0000-0000-0000-0000000bdd02';
UPDATE public.bids SET count_tooling_plans_link = NULL WHERE id = '00000000-0000-0000-0000-0000000bdd01';
UPDATE public.users SET counttooling_user_id = NULL WHERE counttooling_user_id IS NOT NULL;
SET LOCAL ROLE authenticated;

-- 2) The read of a day
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda01');
SELECT bdt.same('her day holds her own changes by bid, the app''s write counted apart, and not Kim''s or the day before yesterday''s', bdt.day_changes(),
  'B1 own 2 app 0 bid_pricing_assignments,bids_count_rows; B2 own 0 app 1 cost_estimate_labor_rows');
SELECT bdt.same('... her beats', (SELECT string_agg('B' || right(b ->> 'bid_id', 1) || ' ' || (b ->> 'tab') || ' ' || (b ->> 'seconds'), '; ' ORDER BY b ->> 'bid_id') FROM jsonb_array_elements(public.get_my_bid_day() -> 'beats') AS b), 'B1 pricing 300; B2  45');
SELECT bdt.same('... the names of the bids in it', (SELECT string_agg((b ->> 'bid_number') || ' ' || (b ->> 'project_name'), '; ' ORDER BY b ->> 'bid_number') FROM jsonb_array_elements(public.get_my_bid_day() -> 'bids') AS b), '398 Harbor Lofts; 412 Ridgeway Clinic');
SELECT bdt.same('... her open clock session and not the revoked one', (SELECT count(*)::text || ' ' || bool_and(s ->> 'out' IS NULL)::text FROM jsonb_array_elements(public.get_my_bid_day() -> 'sessions') AS s), '1 true');
SELECT bdt.same('... the company''s day', public.get_my_bid_day() ->> 'day', public.app_today()::text);
SELECT bdt.same('... and nothing kept yet', (public.get_my_bid_day() -> 'kept')::text, '[]');
SELECT bdt.same('the day before yesterday holds her one change of that day', (SELECT string_agg('B' || right(c ->> 'bid_id', 1) || ' own ' || (c ->> 'own'), '; ') FROM jsonb_array_elements(public.get_my_bid_day((public.app_today() - 2)) -> 'changes') AS c),
  'B2 own 1');
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda02');
SELECT bdt.same('Kim''s day holds her own change', bdt.day_changes(), 'B2 own 1 app 0 bids');
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda04');
SELECT bdt.same('a helper, who reads no bid, reads an empty day', bdt.day_changes(), 'none');
SELECT bdt.as_user(NULL);
SELECT bdt.same('nobody reads no day', coalesce(public.get_my_bid_day()::text, 'null'), 'null');

-- 3) The list
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda01');
SELECT bdt.same('she keeps a list of two, one kept and one taken off', public.save_my_bid_day(public.app_today(), '[
  {"bid_id": "00000000-0000-0000-0000-0000000bdd01", "state": "kept", "source": "app", "seen_seconds": 300, "tabs": ["pricing"], "changes": 2},
  {"bid_id": "00000000-0000-0000-0000-0000000bdd02", "state": "off", "source": "app"},
  {"bid_id": "not-a-bid"}, 7]'::jsonb)::text, '2');
SELECT bdt.same('... and reads it back', bdt.lists(), 'wendi B1 kept app 300; wendi B2 off app -');
SELECT bdt.same('... and the day''s read holds it', (SELECT string_agg('B' || right(k ->> 'bid_id', 1) || ' ' || (k ->> 'state'), '; ' ORDER BY k ->> 'bid_id') FROM jsonb_array_elements(public.get_my_bid_day() -> 'kept') AS k), 'B1 kept; B2 off');
SELECT bdt.same('she puts the second back as her own add, and a bid named twice keeps its last entry', public.save_my_bid_day(public.app_today(), '[
  {"bid_id": "00000000-0000-0000-0000-0000000bdd02", "state": "off", "source": "app"},
  {"bid_id": "00000000-0000-0000-0000-0000000bdd02", "state": "kept", "source": "person"}]'::jsonb)::text, '1');
SELECT bdt.same('... the first is untouched and the second is kept', bdt.lists(), 'wendi B1 kept app 300; wendi B2 kept person -');
SELECT bdt.same('yesterday''s list can be kept', public.save_my_bid_day(public.app_today() - 1, '[{"bid_id": "00000000-0000-0000-0000-0000000bdd01", "state": "kept", "source": "app"}]'::jsonb)::text, '1');

-- 3b) Where in the day each bid was seen, kept with the list (punch list #469)
SELECT bdt.same('a list that named no stretches reads as kept before them', bdt.seen_of('00000000-0000-0000-0000-0000000bdd01'), 'null');
SELECT bdt.same('she keeps the list again with its stretches', public.save_my_bid_day(public.app_today(), jsonb_build_array(jsonb_build_object(
  'bid_id', '00000000-0000-0000-0000-0000000bdd01', 'state', 'kept', 'source', 'app', 'seen_seconds', 420, 'tabs', jsonb_build_array('pricing'), 'changes', 2,
  'seen', jsonb_build_array(
    jsonb_build_array(bdt.day_epoch() + 3900, 120),
    jsonb_build_array(bdt.day_epoch() + 3600, 900),
    jsonb_build_array(bdt.day_epoch() - 300, 60),
    jsonb_build_array(bdt.day_epoch() + 90000, 60),
    jsonb_build_array(bdt.day_epoch() + 7200, 0),
    jsonb_build_array('ten', 60), jsonb_build_array(1e30, 60), jsonb_build_array(bdt.day_epoch() + 7500), 7, 'x', jsonb_build_object('at', 1)))))::text, '1');
SELECT bdt.same('... the ones inside the day are kept in order, none over five minutes, and the rest are left out', bdt.seen_of('00000000-0000-0000-0000-0000000bdd01'), '3600:300 3900:120');
SELECT bdt.same('a page that names no stretches keeps the list', public.save_my_bid_day(public.app_today(), '[{"bid_id": "00000000-0000-0000-0000-0000000bdd01", "state": "kept", "source": "app", "seen_seconds": 420, "tabs": ["pricing"], "changes": 3}]'::jsonb)::text, '1');
SELECT bdt.same('... and does not wipe the stretches already there', bdt.seen_of('00000000-0000-0000-0000-0000000bdd01'), '3600:300 3900:120');
SELECT bdt.same('a list that names none says the app saw nothing of the bid', public.save_my_bid_day(public.app_today(), '[{"bid_id": "00000000-0000-0000-0000-0000000bdd02", "state": "kept", "source": "person", "seen": []}]'::jsonb)::text, '1');
SELECT bdt.same('... as an empty list, not as a row from before', bdt.seen_of('00000000-0000-0000-0000-0000000bdd02'), 'none');
SELECT bdt.refused('a row whose stretches are not a list', $$UPDATE public.bid_day_entries SET seen = '{"at": 1}'::jsonb WHERE work_date = public.app_today()$$, 'bid_day_entries_seen_is_a_short_list');

-- 3c) About how long, said for a bid added by hand (punch list #475, migration *_bid_day_said_seconds)
SELECT bdt.same('a bid added by hand before the column holds no said time', bdt.said_of('00000000-0000-0000-0000-0000000bdd02'), '-');
SELECT bdt.same('she says the bid she added took half an hour', public.save_my_bid_day(public.app_today(), '[{"bid_id": "00000000-0000-0000-0000-0000000bdd02", "state": "kept", "source": "person", "seen": [], "said_seconds": 1800}]'::jsonb)::text, '1');
SELECT bdt.same('... and the row holds it', bdt.said_of('00000000-0000-0000-0000-0000000bdd02'), '1800');
SELECT bdt.same('... and the day''s read hands it back on that row and on no other', (SELECT string_agg('B' || right(k ->> 'bid_id', 1) || ' ' || coalesce(k ->> 'said_seconds', '-'), '; ' ORDER BY k ->> 'bid_id') FROM jsonb_array_elements(public.get_my_bid_day() -> 'kept') AS k), 'B1 -; B2 1800');
SELECT bdt.same('a page that names no said time keeps the list', public.save_my_bid_day(public.app_today(), '[{"bid_id": "00000000-0000-0000-0000-0000000bdd02", "state": "kept", "source": "person", "seen": []}]'::jsonb)::text, '1');
SELECT bdt.same('... and does not wipe the one already there', bdt.said_of('00000000-0000-0000-0000-0000000bdd02'), '1800');
SELECT bdt.same('a said time is held to a day', public.save_my_bid_day(public.app_today(), '[{"bid_id": "00000000-0000-0000-0000-0000000bdd02", "state": "kept", "source": "person", "seen": [], "said_seconds": 1e9}]'::jsonb)::text, '1');
SELECT bdt.same('... as 86400 seconds', bdt.said_of('00000000-0000-0000-0000-0000000bdd02'), '86400');
SELECT bdt.same('a said time that is not a number is left out', public.save_my_bid_day(public.app_today(), '[{"bid_id": "00000000-0000-0000-0000-0000000bdd02", "state": "kept", "source": "person", "seen": [], "said_seconds": "long"}]'::jsonb)::text, '1');
SELECT bdt.same('... and the row keeps what it held', bdt.said_of('00000000-0000-0000-0000-0000000bdd02'), '86400');
SELECT bdt.same('a said time on a bid the app saw is not kept', public.save_my_bid_day(public.app_today(), '[{"bid_id": "00000000-0000-0000-0000-0000000bdd01", "state": "kept", "source": "app", "seen_seconds": 420, "tabs": ["pricing"], "changes": 3, "said_seconds": 600}]'::jsonb)::text, '1');
SELECT bdt.same('... the row holds none', bdt.said_of('00000000-0000-0000-0000-0000000bdd01'), '-');
SELECT bdt.same('once the app has seen the added bid, its said time goes', public.save_my_bid_day(public.app_today(), '[{"bid_id": "00000000-0000-0000-0000-0000000bdd02", "state": "kept", "source": "app", "seen_seconds": 300, "changes": 0}]'::jsonb)::text, '1');
SELECT bdt.same('... the row holds none', bdt.said_of('00000000-0000-0000-0000-0000000bdd02'), '-');
SELECT bdt.same('she adds it by hand again, at the press''s 15 minutes', public.save_my_bid_day(public.app_today(), '[{"bid_id": "00000000-0000-0000-0000-0000000bdd02", "state": "kept", "source": "person", "seen": [], "said_seconds": 900}]'::jsonb)::text, '1');
SELECT bdt.same('... and the said time is on the added bid alone', bdt.said_of('00000000-0000-0000-0000-0000000bdd01') || ' ' || bdt.said_of('00000000-0000-0000-0000-0000000bdd02'), '- 900');
SELECT bdt.refused('a said time written onto a bid the app saw', $$UPDATE public.bid_day_entries SET said_seconds = 600 WHERE source = 'app' AND work_date = public.app_today()$$, 'bid_day_entries_said_by_the_person');
SELECT bdt.refused('a said time of no length', $$UPDATE public.bid_day_entries SET said_seconds = 0 WHERE source = 'person' AND work_date = public.app_today()$$, 'bid_day_entries_said_by_the_person');

SELECT bdt.refused('a list for the day before yesterday', $$SELECT public.save_my_bid_day(public.app_today() - 2, '[]'::jsonb)$$, 'today''s list and yesterday''s');
SELECT bdt.refused('a list for tomorrow', $$SELECT public.save_my_bid_day(public.app_today() + 1, '[]'::jsonb)$$, 'today''s list and yesterday''s');
SELECT bdt.refused('a list that is not a list', $$SELECT public.save_my_bid_day(public.app_today(), '{}'::jsonb)$$, 'did not arrive as a list');
SELECT bdt.refused('her writing a row in Kim''s name', $$INSERT INTO public.bid_day_entries (user_id, work_date, bid_id, state, source) VALUES ('00000000-0000-0000-0000-0000000bda02', public.app_today(), '00000000-0000-0000-0000-0000000bdd01', 'kept', 'person')$$, 'row-level security');
SELECT bdt.refused('her writing a row for last week', $$INSERT INTO public.bid_day_entries (user_id, work_date, bid_id, state, source) VALUES ('00000000-0000-0000-0000-0000000bda01', public.app_today() - 7, '00000000-0000-0000-0000-0000000bdd01', 'kept', 'person')$$, 'row-level security');
SELECT bdt.refused('her deleting a row of her list', $$DELETE FROM public.bid_day_entries$$, 'permission denied');

SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda04');
SELECT bdt.same('a helper, who reads no bid, keeps none of a list that names one', public.save_my_bid_day(public.app_today(), '[{"bid_id": "00000000-0000-0000-0000-0000000bdd01", "state": "kept", "source": "person"}]'::jsonb)::text, '0');
SELECT bdt.same('... and reads no list', bdt.lists(), 'none');
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda07');
SELECT bdt.refused('a person in training mode keeping a list', $$SELECT public.save_my_bid_day(public.app_today(), '[]'::jsonb)$$, 'cannot keep a list');
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda08');
SELECT bdt.refused('a twin keeping a list', $$SELECT public.save_my_bid_day(public.app_today(), '[]'::jsonb)$$, 'cannot keep a list');
SELECT bdt.as_user(NULL);
SELECT bdt.refused('nobody keeping a list', $$SELECT public.save_my_bid_day(public.app_today(), '[]'::jsonb)$$, 'Sign in');

-- Who reads a kept list: whoever reads the person's clock sessions, and whoever can read the row's bid (punch list
-- #469, step 5). Her list holds three rows: the first bid today and yesterday, the second bid today.
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda02');
SELECT bdt.same('another estimator, who reads every bid, reads her whole list', (SELECT count(*)::text FROM public.bid_day_entries), '3');
SELECT bdt.same('... with the times of day a bid was seen', bdt.seen_of('00000000-0000-0000-0000-0000000bdd01'), '3600:300 3900:120');
-- The write rules are as they were: her rows are not his to change, so the statement finds none.
UPDATE public.bid_day_entries SET state = 'off' WHERE user_id = '00000000-0000-0000-0000-0000000bda01';
SELECT bdt.same('... and changes none of it', (SELECT count(*)::text FROM public.bid_day_entries WHERE state = 'kept'), '3');
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda05');
SELECT bdt.same('the master reads it by its bids, with or without pay access', (SELECT count(*)::text FROM public.bid_day_entries), '3');
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda09');
SELECT bdt.same('a primary reads the rows of the bid they manage and no other', (SELECT coalesce(string_agg('B' || right(k.bid_id::text, 1), ',' ORDER BY k.bid_id), 'none') FROM public.bid_day_entries k), 'B2');
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda04');
SELECT bdt.same('a helper, who reads no bid, still reads none', (SELECT count(*)::text FROM public.bid_day_entries), '0');
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda03');
SELECT bdt.same('the office reads it', (SELECT count(*)::text FROM public.bid_day_entries), '3');
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda06');
SELECT bdt.same('a dev reads it', (SELECT count(*)::text FROM public.bid_day_entries), '3');

-- 6) What a person says of a quiet stretch (punch list #475, migration *_bid_day_said_stretches)
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda01');
SELECT bdt.same('she gives a quiet stretch to a bid', public.save_my_bid_day_stretch(public.app_today(), bdt.at_min(540), bdt.at_min(660), 'bid', '00000000-0000-0000-0000-0000000bdd01')::text, '1');
SELECT bdt.same('... and reads it back', bdt.said_stretches(), '540-660 B1');
SELECT bdt.same('she marks a later stretch as on no bid', public.save_my_bid_day_stretch(public.app_today(), bdt.at_min(720), bdt.at_min(780), 'none')::text, '2');
SELECT bdt.same('... beside the first', bdt.said_stretches(), '540-660 B1; 720-780 -');
SELECT bdt.same('a say inside an older one splits it in two', public.save_my_bid_day_stretch(public.app_today(), bdt.at_min(570), bdt.at_min(600), 'bid', '00000000-0000-0000-0000-0000000bdd02')::text, '4');
SELECT bdt.same('... with the older one on both sides', bdt.said_stretches(), '540-570 B1; 570-600 B2; 600-660 B1; 720-780 -');
SELECT bdt.same('a say that reaches into two rows shortens both', public.save_my_bid_day_stretch(public.app_today(), bdt.at_min(650), bdt.at_min(730), 'none')::text, '5');
SELECT bdt.same('... and none overlaps', bdt.said_stretches(), '540-570 B1; 570-600 B2; 600-650 B1; 650-730 -; 730-780 -');
SELECT bdt.same('a say over whole rows takes their place', public.save_my_bid_day_stretch(public.app_today(), bdt.at_min(560), bdt.at_min(655), 'bid', '00000000-0000-0000-0000-0000000bdd02')::text, '4');
SELECT bdt.same('... and cuts the rows at its two ends', bdt.said_stretches(), '540-560 B1; 560-655 B2; 655-730 -; 730-780 -');
SELECT bdt.same('the same stretch said again changes its bid and adds no row', public.save_my_bid_day_stretch(public.app_today(), bdt.at_min(560), bdt.at_min(655), 'bid', '00000000-0000-0000-0000-0000000bdd01')::text, '4');
SELECT bdt.same('... in place', bdt.said_stretches(), '540-560 B1; 560-655 B1; 655-730 -; 730-780 -');
SELECT bdt.same('the app''s guess takes a say back', public.save_my_bid_day_stretch(public.app_today(), bdt.at_min(560), bdt.at_min(655), 'guess')::text, '3');
SELECT bdt.same('... and leaves no row for the stretch', bdt.said_stretches(), '540-560 B1; 655-730 -; 730-780 -');
SELECT bdt.same('yesterday takes a say of its own', public.save_my_bid_day_stretch(public.app_today() - 1, bdt.at_min(-600), bdt.at_min(-540), 'none')::text, '1');
SELECT bdt.same('... and today is as it was', bdt.said_stretches(), '540-560 B1; 655-730 -; 730-780 -');

SELECT bdt.refused('a say that names no kind', $$SELECT public.save_my_bid_day_stretch(public.app_today(), bdt.at_min(60), bdt.at_min(120), 'maybe')$$, 'Say a bid, no bid');
SELECT bdt.refused('a bid with no bid named', $$SELECT public.save_my_bid_day_stretch(public.app_today(), bdt.at_min(60), bdt.at_min(120), 'bid')$$, 'not one you can open');
SELECT bdt.refused('a bid that is no bid', $$SELECT public.save_my_bid_day_stretch(public.app_today(), bdt.at_min(60), bdt.at_min(120), 'bid', '00000000-0000-0000-0000-0000000bdd99')$$, 'not one you can open');
SELECT bdt.refused('a stretch that ends before it starts', $$SELECT public.save_my_bid_day_stretch(public.app_today(), bdt.at_min(120), bdt.at_min(60), 'none')$$, 'a later end');
SELECT bdt.refused('a stretch of no length', $$SELECT public.save_my_bid_day_stretch(public.app_today(), bdt.at_min(60), bdt.at_min(60), 'none')$$, 'a later end');
SELECT bdt.refused('a stretch far from its day', $$SELECT public.save_my_bid_day_stretch(public.app_today(), bdt.at_min(-6000), bdt.at_min(-5940), 'none')$$, 'not on that day');
SELECT bdt.refused('a day more than a week back', $$SELECT public.save_my_bid_day_stretch(public.app_today() - 8, bdt.at_min(-11520), bdt.at_min(-11460), 'none')$$, 'last seven days');
SELECT bdt.refused('tomorrow', $$SELECT public.save_my_bid_day_stretch(public.app_today() + 1, bdt.at_min(1500), bdt.at_min(1560), 'none')$$, 'last seven days');
SELECT bdt.refused('her writing a stretch in Kim''s name', $$INSERT INTO public.bid_day_said_stretches (user_id, work_date, from_at, to_at) VALUES ('00000000-0000-0000-0000-0000000bda02', public.app_today(), bdt.at_min(60), bdt.at_min(120))$$, 'row-level security');
SELECT bdt.refused('her writing a stretch for a day more than a week back', $$INSERT INTO public.bid_day_said_stretches (user_id, work_date, from_at, to_at) VALUES ('00000000-0000-0000-0000-0000000bda01', public.app_today() - 8, bdt.at_min(60), bdt.at_min(120))$$, 'row-level security');
SELECT bdt.refused('a stretch written backwards', $$INSERT INTO public.bid_day_said_stretches (user_id, work_date, from_at, to_at) VALUES ('00000000-0000-0000-0000-0000000bda01', public.app_today(), bdt.at_min(120), bdt.at_min(60))$$, 'bid_day_said_stretches_runs_forward');

SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda04');
SELECT bdt.refused('a helper, who reads no bid, giving a stretch to one', $$SELECT public.save_my_bid_day_stretch(public.app_today(), bdt.at_min(60), bdt.at_min(120), 'bid', '00000000-0000-0000-0000-0000000bdd01')$$, 'not one you can open');
SELECT bdt.same('... and a helper reads none of hers', bdt.said_stretches(), 'none');
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda07');
SELECT bdt.refused('a person in training mode saying a stretch', $$SELECT public.save_my_bid_day_stretch(public.app_today(), bdt.at_min(60), bdt.at_min(120), 'none')$$, 'cannot say');
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda08');
SELECT bdt.refused('a twin saying a stretch', $$SELECT public.save_my_bid_day_stretch(public.app_today(), bdt.at_min(60), bdt.at_min(120), 'none')$$, 'cannot say');
SELECT bdt.as_user(NULL);
SELECT bdt.refused('nobody saying a stretch', $$SELECT public.save_my_bid_day_stretch(public.app_today(), bdt.at_min(60), bdt.at_min(120), 'none')$$, 'Sign in');

-- Who reads what she said: she, the office and a dev. It is narrower than the kept list, which a reader of the bid
-- also reads: a stretch on no bid has no bid to read by.
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda02');
SELECT bdt.same('another estimator reads none of what she said', bdt.said_stretches(), 'none');
-- Her rows are not his to change, so the statements find none.
UPDATE public.bid_day_said_stretches SET bid_id = NULL;
DELETE FROM public.bid_day_said_stretches;
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda03');
SELECT bdt.same('the office reads it, whole', bdt.said_stretches(), '540-560 B1; 655-730 -; 730-780 -');
SELECT bdt.as_user('00000000-0000-0000-0000-0000000bda06');
SELECT bdt.same('a dev reads it', bdt.said_stretches(), '540-560 B1; 655-730 -; 730-780 -');

RESET ROLE;
DO $$ BEGIN RAISE NOTICE 'bid_day PASSED'; END $$;
ROLLBACK;
