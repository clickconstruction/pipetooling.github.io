-- Run in a disposable fully migrated Supabase instance only.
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
INSERT INTO bids(id,created_by,estimator_id,service_type_id,project_name,materials_model)
 SELECT k(10),k(1),k(1),(SELECT id FROM service_types WHERE name='Plumbing' LIMIT 1),'ZZ Test Maple Dental','rough';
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
set local role authenticated;
do $$
declare a jsonb; b jsonb; rejected int:=0; i int;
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
 update public.bid_specified_products set model='3010001' where bid_id=k(10);
 begin perform public.choose_fixture_price(k(61),k(22),null,3,false,true); exception when others then rejected:=rejected+1;end;
 assert rejected=15;
 raise notice 'PASS application RPC, 9 identities, 7 refusal cases, Parts only, combined save, duplicate and count extension';
end $$;
rollback;
