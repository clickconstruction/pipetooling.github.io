-- Run in a disposable fully migrated Supabase instance only: bash scripts/pgtest-fixture-prices.sh
BEGIN;
CREATE SCHEMA offer_demo;
CREATE FUNCTION offer_demo.k(i int) RETURNS uuid LANGUAGE sql AS $$
 SELECT ('f17a0000-0000-0000-0000-'||lpad(i::text,12,'0'))::uuid
$$;
GRANT USAGE ON SCHEMA offer_demo TO authenticated;
GRANT EXECUTE ON FUNCTION offer_demo.k(int) TO authenticated;
SET search_path=public,offer_demo;
INSERT INTO auth.users (id,email) SELECT k(i),'prices'||i||'@example.invalid' FROM generate_series(1,9) i;
INSERT INTO public.users(id,email,name,role,read_only,is_digital_twin)
 SELECT k(i),'prices'||i||'@example.invalid','Estimator '||i, r::public.user_role,false,false
 FROM unnest(ARRAY['estimator','dev','assistant','master_technician','controller','subcontractor','helpers','primary','superintendent']) WITH ORDINALITY a(r,n)
 CROSS JOIN LATERAL (SELECT n::int i) u ON CONFLICT(id) DO UPDATE SET role=excluded.role, read_only=false,is_digital_twin=false;
INSERT INTO service_types(id,name) SELECT k(16),'Plumbing' WHERE NOT EXISTS (SELECT FROM service_types WHERE name='Plumbing');
-- The office created this bid and assigned it: the estimator (1) is not its creator (2).
INSERT INTO bids(id,created_by,estimator_id,service_type_id,project_name,materials_model)
 SELECT k(10),k(2),k(1),(SELECT id FROM service_types WHERE name='Plumbing' LIMIT 1),'ZZ Test Maple Dental','rough';
INSERT INTO bids_count_rows(id,bid_id,fixture,count,sequence_order,plan_tag) VALUES
 (k(21),k(10),'Lavatory',4,1,'LAV-1'),(k(22),k(10),'Water closet',3,2,'WC-1'),(k(23),k(10),'Floor drain',2,3,'FD-1');
INSERT INTO bids_plan_pages(bid_id,page,sheet_no,title,text,has_text,source)
VALUES(k(10),4,'P-601','Fixture schedule',E'PLUMBING FIXTURE SCHEDULE\nMARK DESCRIPTION MFR MODEL\nLAV-1 Lavatory Kohler K-2210-0\nF-1 Lavatory faucet Delta 501LF-HDF\nFV-1 Flush valve Sloan 3010000\nFD-1 Floor drain Zurn',true,'browser');
INSERT INTO bid_specified_products(bid_id,tag,fixture,manufacturer,model,description,source,confirmed_at,confirmed_by)
VALUES (k(10),'FV-1','Water closet','Sloan','3010000','Royal 111 flush valve','typed',now(),k(1));
set search_path=public,offer_demo;
insert into public.fixture_price_offers(id,bid_id,product_id,product_stamp,maker,model,seller,url,checked,evidence,cents,available)
select k(60+i),s.bid_id,s.id,s.updated_at,s.manufacturer,s.model,'Trial store','https://example.invalid/test/'||i,
 case when i=2 then now()-interval '8 days' else now() end,'Exact SKU',19175,i<>3 from public.bid_specified_products s cross join generate_series(1,3)i where s.bid_id=k(10);
-- Checked yesterday at 03:00 UTC, which is still the evening before in Central.
insert into public.bid_specified_products(id,bid_id,tag,fixture,manufacturer,model,source,confirmed_at,confirmed_by)
values (k(50),k(10),'FD-1','Floor drain','Zurn','Z415-5B','typed',now(),k(1));
insert into public.fixture_price_offers(id,bid_id,product_id,product_stamp,maker,model,seller,url,checked,evidence,cents,available)
select k(70),s.bid_id,s.id,s.updated_at,s.manufacturer,s.model,'Trial store','https://example.invalid/evening/1',
 (date_trunc('day',now() at time zone 'utc')-interval '21 hours') at time zone 'utc','Exact SKU',4200,true
 from public.bid_specified_products s where s.id=k(50);
set local role authenticated;
do $$
declare a jsonb; b jsonb; rejected int:=0; i int; priced date;
begin
 for i in 1..9 loop
 perform set_config('request.jwt.claim.sub',offer_demo.k(i)::text,true);
 if i=1 then continue;end if;
 assert not exists(select from public.fixture_price_offers where bid_id=k(10));
 begin
 perform public.choose_fixture_price(k(61),k(22),null,3,false,true);
 exception when others then rejected:=rejected+1;
 end;
 end loop;
 assert rejected=8;
 perform set_config('request.jwt.claim.sub',k(1)::text,true);
 for i in 1..6 loop
 begin
 perform public.choose_fixture_price(case when i<3 then k(61+i) else k(61) end,case when i=3 then k(23) else k(22) end,
 case when i=4 then k(44) else null end,case when i=5 then 5 else 3 end,false,i<>6);
 exception when others then rejected:=rejected+1;
 end;
 end loop;
 assert rejected=14;
 a:=public.choose_fixture_price(k(61),k(22),null,3,true,true);
 assert a->>'line' is null;
 b:=public.choose_fixture_price(k(61),k(22),null,3,false,true);
 assert b->>'line' is not null and b->>'part'=a->>'part' and (b->>'total_cents')::numeric=57525;
 assert b=public.choose_fixture_price(k(61),k(22),null,3,false,true);
 assert (select count(*) from bids_takeoff_rough_part_lines where part_id=(a->>'part')::uuid)=1;
 a:=public.choose_fixture_price(k(70),null,null,null,true,true);
 select effective_date into strict priced from public.material_part_prices where id=(a->>'price')::uuid;
 assert priced=(now() at time zone 'utc')::date-2,'an evening check is dated the Central day, not the UTC one';
 update public.bid_specified_products set model='3010001' where bid_id=k(10);
 begin perform public.choose_fixture_price(k(61),k(22),null,3,false,true); exception when others then rejected:=rejected+1;end;
 assert rejected=15;
 raise notice 'PASS application RPC, 9 identities, 7 refusal cases, Parts only, combined save, duplicate, count extension and the Central date';
end $$;


-- Use a real active version. A locked, alternate or reassigned copy cannot accept a cost.
reset role;
update public.bid_specified_products set model='3010000' where bid_id=k(10) and tag='FV-1';
insert into bid_versions(id,bid_id,name,owner_user_id) values(k(110),k(10),'Pilot',k(1));
update bids set selected_bid_version_id=k(110) where id=k(10);
insert into bids_count_rows(id,bid_id,fixture,count,sequence_order,plan_tag,bid_version_id)
 values(k(121),k(10),'Water closet',3,1,'WC-1',k(110));
insert into public.fixture_price_offers(id,bid_id,product_id,product_stamp,maker,model,seller,url,checked,evidence,cents,available,version_id)
select k(160),s.bid_id,s.id,s.updated_at,s.manufacturer,s.model,'Trial store','https://example.invalid/test/1',clock_timestamp(),'Exact SKU',19175,true,k(110)
 from public.bid_specified_products s where s.bid_id=k(10) and s.tag='FV-1';
set local role authenticated;
do $$
declare v jsonb;
begin
 v:=public.choose_fixture_price(k(160),k(121),k(110),3,false,true);
 assert (v->>'total_cents')::numeric=57525;
 assert exists(select from bids_takeoff_rough_part_lines where id=(v->>'line')::uuid and bid_version_id=k(110));
end $$;
reset role;
create function offer_demo.check_version_refused() returns void language plpgsql as $$
begin
 perform public.choose_fixture_price(k(160),k(121),k(110),3,false,true);
 raise exception 'Unavailable version incorrectly accepted';
exception when others then
 if SQLERRM <> 'Version unavailable.' then raise; end if;
end $$;
grant execute on function offer_demo.check_version_refused() to authenticated;
update bid_versions set locked_at=now(),locked_by=k(1) where id=k(110);
set local role authenticated;
select offer_demo.check_version_refused();
reset role;
update bid_versions set locked_at=null,locked_by=null,is_alternate=true where id=k(110);
set local role authenticated;
select offer_demo.check_version_refused();
reset role;
update bid_versions set is_alternate=false,owner_user_id=k(2) where id=k(110);
set local role authenticated;
select offer_demo.check_version_refused();
rollback;
\echo 'fixture_prices PASSED'
