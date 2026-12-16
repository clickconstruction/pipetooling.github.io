-- Standalone, synthetic PostgreSQL bed for an EMPTY disposable database only.
-- Run from this directory with psql -X -v ON_ERROR_STOP=1 -f standalone.sql
-- against a throwaway cluster. No application data or Supabase stack is needed.
BEGIN;
CREATE SCHEMA auth;
CREATE ROLE authenticated;
CREATE ROLE anon;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT NULL::uuid$$;
CREATE TABLE public.bids(id uuid PRIMARY KEY, bid_date_sent date, note text);
CREATE TABLE public.bid_versions(
  id uuid PRIMARY KEY, bid_id uuid REFERENCES public.bids ON DELETE CASCADE,
  customer_id uuid, created_at timestamptz
);
CREATE TABLE public.bid_version_sends(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bid_id uuid REFERENCES public.bids ON DELETE CASCADE,
  bid_version_id uuid REFERENCES public.bid_versions ON DELETE CASCADE, sent_on date NOT NULL, created_by uuid
);
CREATE FUNCTION public.can_access_bid_for_pricing(uuid) RETURNS boolean LANGUAGE sql AS $$
  SELECT current_setting('test.denied', true) IS DISTINCT FROM 'yes'
$$;
GRANT USAGE ON SCHEMA auth TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
ALTER TABLE public.bid_version_sends ENABLE ROW LEVEL SECURITY;
CREATE POLICY packet ON public.bid_version_sends USING (public.can_access_bid_for_pricing(bid_id));

\ir ../../migrations/20260827211517_bid_date_sent_syncs_from_sends.sql

-- 1 is a hand stamp, 2 an older hand date plus a packet, 3 a rollup equal
-- to the first packet, 4 an empty two-version packet and 5 a versionless bid.
INSERT INTO bids SELECT md5(i::text)::uuid, NULL, 'untouched' FROM generate_series(1,7) i;
-- 6 and 7 have a missing or later mirror despite a real ledger.
INSERT INTO bid_versions
  SELECT md5('v'||i)::uuid, md5(i::text)::uuid, NULL, '2026-11-03 12:00:00+00' FROM generate_series(6,7) i;
INSERT INTO bid_version_sends(bid_id, bid_version_id, sent_on)
  SELECT bid_id,id,'2026-11-04' FROM bid_versions WHERE id IN (md5('v6')::uuid,md5('v7')::uuid);
UPDATE bids SET bid_date_sent = NULL WHERE id=md5('6')::uuid;
UPDATE bids SET bid_date_sent = '2026-11-12' WHERE id=md5('7')::uuid;
INSERT INTO bid_versions
  SELECT md5('v'||i)::uuid, md5(i::text)::uuid, NULL, '2026-11-05 12:00:00+00' FROM generate_series(1,4) i;
INSERT INTO bid_versions VALUES (md5('extra')::uuid, md5('4')::uuid, NULL, '2026-11-06 12:00:00+00');
INSERT INTO bid_versions VALUES (md5('historical')::uuid, md5('1')::uuid, md5('other')::uuid, '2026-10-01 12:00:00+00');
INSERT INTO bid_version_sends(bid_id, bid_version_id, sent_on)
  SELECT bid_id,id,'2026-11-04' FROM bid_versions WHERE id IN (md5('v2')::uuid,md5('v3')::uuid);
UPDATE bids SET bid_date_sent = '2026-11-01' WHERE id IN (md5('1')::uuid,md5('2')::uuid);
\ir ../../migrations/20261215175010_bid_original_sent_on.sql
\ir ../../migrations/20261215175010_bid_original_sent_on.sql

CREATE FUNCTION public.snapshot(b uuid) RETURNS jsonb LANGUAGE sql AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_array(id,bid_version_id,sent_on) ORDER BY id),'[]'::jsonb)
    FROM public.bid_version_sends WHERE bid_id=b
$$;
SET LOCAL ROLE authenticated;
DO $$
DECLARE
  a uuid := md5('1')::uuid;
  b uuid := md5('2')::uuid;
  c uuid := md5('3')::uuid;
  d uuid := md5('4')::uuid;
  e uuid := md5('5')::uuid;
  av uuid[] := ARRAY[md5('v1')::uuid];
  dv uuid[] := ARRAY[md5('extra')::uuid,md5('v4')::uuid];
  first_day date := '2026-11-01';
  late_day date := '2026-11-12';
  early_day date := '2026-10-30';
  prior jsonb;
BEGIN
  ASSERT (SELECT bid_original_sent_on FROM bids WHERE id=b) = first_day;
  ASSERT (SELECT bid_original_sent_on FROM bids WHERE id=c) IS NULL;
  ASSERT (SELECT count(*) FROM bid_version_sends) = 4;
  ASSERT (SELECT bid_date_sent FROM bids WHERE id=md5('6')::uuid) IS NULL;
  ASSERT (SELECT bid_date_sent FROM bids WHERE id=md5('7')::uuid) = late_day;
  ASSERT NOT EXISTS (SELECT 1 FROM bids WHERE id IN (md5('6')::uuid,md5('7')::uuid) AND bid_original_sent_on IS NOT NULL);
  UPDATE bids SET bid_date_sent = late_day WHERE id=md5('6')::uuid;
  UPDATE bid_version_sends SET sent_on = sent_on WHERE bid_id=md5('7')::uuid;
  ASSERT (SELECT count(*) FROM bids WHERE id IN (md5('6')::uuid,md5('7')::uuid) AND bid_date_sent = '2026-11-04') = 2;
  BEGIN
    PERFORM change_gc_packet_sent_on(a,md5('other')::uuid,ARRAY[md5('historical')::uuid],'[]',first_day,NULL,'insert',NULL,late_day);
    RAISE EXCEPTION 'Invented recipient';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
  END;
  PERFORM change_gc_packet_sent_on(a,NULL,av,'[]',first_day,NULL,'insert',NULL,late_day);
  ASSERT (SELECT bid_date_sent FROM bids WHERE id=a) = first_day;
  ASSERT (SELECT bid_original_sent_on FROM bids WHERE id=a) = first_day;
  ASSERT jsonb_array_length(snapshot(a)) = 1;
  prior := snapshot(a);
  PERFORM change_gc_packet_sent_on(a,NULL,av,prior,first_day,first_day,'edit',late_day,early_day);
  ASSERT (SELECT bid_date_sent FROM bids WHERE id=a) = early_day;
  BEGIN
    PERFORM change_gc_packet_sent_on(a,NULL,av,prior,first_day,first_day,'edit',late_day,late_day);
    RAISE EXCEPTION 'Stale snapshot accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
  END;
  PERFORM change_gc_packet_sent_on(a,NULL,av,snapshot(a),early_day,first_day,'edit',early_day,late_day);
  ASSERT (SELECT bid_date_sent FROM bids WHERE id=a) = first_day;
  PERFORM change_gc_packet_sent_on(a,NULL,av,snapshot(a),first_day,first_day,'delete',late_day,NULL);
  ASSERT (SELECT bid_date_sent FROM bids WHERE id=a) = first_day;
  ASSERT snapshot(a) = '[]';
  UPDATE bids SET bid_date_sent = NULL WHERE id=a;
  ASSERT (SELECT bid_date_sent FROM bids WHERE id=a) = first_day;
  BEGIN
    UPDATE bids SET bid_original_sent_on = NULL WHERE id=a;
    RAISE EXCEPTION 'Original was writable';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- Old clients and Cover Letter still write the ledger and then mirror a date.
  UPDATE bid_version_sends SET sent_on=late_day WHERE bid_id=b;
  UPDATE bids SET bid_date_sent=late_day WHERE id=b;
  ASSERT (SELECT bid_date_sent FROM bids WHERE id=b) = first_day;
  UPDATE bid_version_sends SET sent_on=late_day WHERE bid_id=c;
  ASSERT (SELECT bid_date_sent FROM bids WHERE id=c) = late_day;
  DELETE FROM bid_version_sends WHERE bid_id=c;
  UPDATE bids SET bid_date_sent=late_day WHERE id=c;
  ASSERT (SELECT bid_date_sent FROM bids WHERE id=c) IS NULL;
  UPDATE bids SET bid_date_sent=first_day WHERE id=e;
  UPDATE bids SET bid_date_sent=late_day WHERE id=e;
  ASSERT (SELECT bid_date_sent FROM bids WHERE id=e) = late_day;

  BEGIN
    PERFORM change_gc_packet_sent_on(d,NULL,dv[1:1],'[]',NULL,NULL,'insert',NULL,late_day);
    RAISE EXCEPTION 'Incomplete version set accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
  END;
  ASSERT snapshot(d) = '[]';
  PERFORM set_config('test.denied','yes',true);
  BEGIN
    PERFORM change_gc_packet_sent_on(d,NULL,dv,'[]',NULL,NULL,'insert',NULL,late_day);
    RAISE EXCEPTION 'Caller without pricing access wrote a send';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('test.denied','no',true);
  ASSERT snapshot(d) = '[]';
  PERFORM change_gc_packet_sent_on(d,NULL,dv,'[]',NULL,NULL,'insert',NULL,late_day);
  ASSERT jsonb_array_length(snapshot(d)) = 2;
  BEGIN
    PERFORM change_gc_packet_sent_on(d,NULL,dv,'[]',NULL,NULL,'insert',NULL,late_day);
    RAISE EXCEPTION 'Duplicate submission accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
  END;
  PERFORM change_gc_packet_sent_on(d,NULL,dv,snapshot(d),late_day,NULL,'edit',late_day,early_day);
  ASSERT (SELECT bid_date_sent FROM bids WHERE id=d) = early_day;
  PERFORM change_gc_packet_sent_on(d,NULL,dv,snapshot(d),early_day,NULL,'edit',early_day,late_day);
  ASSERT (SELECT bid_date_sent FROM bids WHERE id=d) = late_day;
  PERFORM change_gc_packet_sent_on(d,NULL,dv,snapshot(d),late_day,NULL,'delete',late_day,NULL);
  ASSERT (SELECT bid_date_sent FROM bids WHERE id=d) IS NULL;
  ASSERT NOT EXISTS (SELECT 1 FROM bids WHERE note IS DISTINCT FROM 'untouched');
END;
$$;
ROLLBACK;
