\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA lrs;
CREATE FUNCTION lrs.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION '% — got %, wanted %', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION lrs.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
GRANT USAGE ON SCHEMA lrs TO authenticated, anon, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA lrs TO authenticated, anon, service_role;

-- Who: one person a role, all nine.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000008730d1', 'dev@packet.test'),
  ('00000000-0000-0000-0000-0000008730d2', 'master_technician@packet.test'),
  ('00000000-0000-0000-0000-0000008730d3', 'controller@packet.test'),
  ('00000000-0000-0000-0000-0000008730d4', 'assistant@packet.test'),
  ('00000000-0000-0000-0000-0000008730d5', 'estimator@packet.test'),
  ('00000000-0000-0000-0000-0000008730d6', 'primary@packet.test'),
  ('00000000-0000-0000-0000-0000008730d7', 'superintendent@packet.test'),
  ('00000000-0000-0000-0000-0000008730d8', 'subcontractor@packet.test'),
  ('00000000-0000-0000-0000-0000008730d9', 'helpers@packet.test');
INSERT INTO public.users (id, email, name, role) VALUES
  ('00000000-0000-0000-0000-0000008730d1', 'dev@packet.test', 'Packet dev', 'dev'),
  ('00000000-0000-0000-0000-0000008730d2', 'master_technician@packet.test', 'Packet master_technician', 'master_technician'),
  ('00000000-0000-0000-0000-0000008730d3', 'controller@packet.test', 'Packet controller', 'controller'),
  ('00000000-0000-0000-0000-0000008730d4', 'assistant@packet.test', 'Packet assistant', 'assistant'),
  ('00000000-0000-0000-0000-0000008730d5', 'estimator@packet.test', 'Packet estimator', 'estimator'),
  ('00000000-0000-0000-0000-0000008730d6', 'primary@packet.test', 'Packet primary', 'primary'),
  ('00000000-0000-0000-0000-0000008730d7', 'superintendent@packet.test', 'Packet superintendent', 'superintendent'),
  ('00000000-0000-0000-0000-0000008730d8', 'subcontractor@packet.test', 'Packet subcontractor', 'subcontractor'),
  ('00000000-0000-0000-0000-0000008730d9', 'helpers@packet.test', 'Packet helpers', 'helpers')
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name;

-- One contractor, one shared property.
INSERT INTO public.service_types (id, name) VALUES ('00000000-0000-0000-0000-000000873b09', 'Packet Plumbing');
INSERT INTO public.customers (id, name, master_user_id) VALUES ('00000000-0000-0000-0000-000000873c01', 'ZZ Test Builder', '00000000-0000-0000-0000-0000008730d2');
INSERT INTO public.customer_addresses (id,customer_id,address,owner_name,owner_mailing_address)
  VALUES ('00000000-0000-0000-0000-000000873a01','00000000-0000-0000-0000-000000873c01','ZZ Test Cottage','ZZ Test Oak','Oak box');
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, hcp_number, job_name, customer_name, bill_to_party, revenue, payments_made, status, gc_customer_id, customer_id,customer_address_id,job_address)
  VALUES ('00000000-0000-0000-0000-000000873b01','00000000-0000-0000-0000-0000008730d2','00000000-0000-0000-0000-000000873b09','8731','ZZ Test Packet','ZZ Test Owner','gc',5000,0,'billed','00000000-0000-0000-0000-000000873c01','00000000-0000-0000-0000-000000873c01','00000000-0000-0000-0000-000000873a01','ZZ Test Cottage');
INSERT INTO public.job_lien_desk_items(id,job_id,kind,status,fields)
  VALUES ('00000000-0000-0000-0000-000000873f01','00000000-0000-0000-0000-000000873b01','notice_53_056','drafted','{"notice":{"claimAmount":"75.00"}}');

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  n integer;
  item jsonb := '{"job_id":"00000000-0000-0000-0000-000000873b01","item_id":"00000000-0000-0000-0000-000000873f01"}';
  evidence jsonb := '{"evidence":{"source":"county","source_id":"sample","date":"2026-01-01","detail":"reviewed sample deed"}}';
  r jsonb := item || evidence || '{"set":{"owner":{"name":"ZZ Test Ash","address":"Ash box"}}}'::jsonb;
  v jsonb := (item - 'item_id') || evidence || '{"property_id":"00000000-0000-0000-0000-000000873a01","set":{"parcel_id":"ZZ Test parcel","legal_description":"Lot Z"}}'::jsonb;
  h text;
  stale text;
  answer jsonb;
BEGIN
  FOR n IN 2..9 LOOP
    PERFORM lrs.as_user(('00000000-0000-0000-0000-0000008730d'||n)::uuid);
    BEGIN
      PERFORM dev_lien_packet_review('plan_lien_recipients',r);
      RAISE EXCEPTION 'Non-dev was accepted';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM <> 'An active developer is required.' THEN RAISE; END IF;
    END;
  END LOOP;
  PERFORM lrs.as_user('00000000-0000-0000-0000-0000008730d1');
  stale := dev_lien_packet_review('plan_lien_recipients',r)->>'plan_hash';
  h := dev_lien_packet_review('plan_property_verification',v)->>'plan_hash';
  answer := dev_lien_packet_review('preview_lien_packet',item);
  PERFORM lrs.same('preview cannot mutate the draft',answer#>>'{item,fields,noticeRecipients}',NULL);
  PERFORM lrs.same('plan cannot change the parcel',answer#>>'{property,parcel_id}','');
  PERFORM dev_lien_packet_review('apply_property_verification',v||jsonb_build_object('plan_hash',h));
  BEGIN
    PERFORM dev_lien_packet_review('apply_lien_recipients',r||jsonb_build_object('plan_hash',stale));
    RAISE EXCEPTION 'Stale recipient plan accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'Stale plan%' THEN RAISE; END IF;
  END;
  h := dev_lien_packet_review('plan_lien_recipients',r)->>'plan_hash';
  BEGIN
    PERFORM dev_lien_packet_review('apply_lien_recipients',jsonb_set(r,'{evidence,detail}','"changed"')||jsonb_build_object('plan_hash',h));
    RAISE EXCEPTION 'Different evidence accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'Stale plan%' THEN RAISE; END IF;
  END;
  PERFORM dev_lien_packet_review('apply_lien_recipients',r||jsonb_build_object('plan_hash',h));
  answer := dev_lien_packet_review('get_lien_recipients',item);
  PERFORM lrs.same('notice changed',answer#>>'{item,fields,noticeRecipients,owner,address}','Ash box');
  PERFORM lrs.same('property unchanged by notice',answer#>>'{property,owner_mailing_address}','Oak box');
  PERFORM lrs.same('parcel changed by review',answer#>>'{property,parcel_id}','ZZ Test parcel');
  PERFORM lrs.same('no approval',answer#>>'{item,status}','drafted');
  PERFORM lrs.same('no send',answer#>>'{item,sent_at}',NULL);
END $$;
RESET ROLE;
SELECT lrs.same('only two reviews',(SELECT count(*)::text FROM public.lien_packet_reviews WHERE job_id='00000000-0000-0000-0000-000000873b01'),'2');
ROLLBACK;
\echo lien_packet_review PASSED
