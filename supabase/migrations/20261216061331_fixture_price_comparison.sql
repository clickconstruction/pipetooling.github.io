SET lock_timeout = '3s';

-- Only the lookup service stages offers. An estimator chooses one on the active bid.
create table if not exists public.fixture_price_offers (
 id uuid primary key default gen_random_uuid(), bid_id uuid not null references public.bids on delete cascade,
 product_id uuid not null references public.bid_specified_products(id) on delete cascade,
 product_stamp timestamptz not null, version_id uuid references public.bid_versions(id) on delete cascade,
 maker text not null, model text not null, seller text not null, url text not null check(url ~ '^https://[[:alnum:].-]+/[^[:space:]]+$'),
 checked timestamptz not null, evidence text not null, available boolean, cents int not null check(cents>0),
 unique(product_id,url,checked)
);
create index if not exists fixture_price_bid on public.fixture_price_offers(bid_id,product_id,checked desc);
create index if not exists fixture_price_version on public.fixture_price_offers(version_id);
grant insert,select on public.fixture_price_offers to service_role;
alter table public.fixture_price_offers enable row level security;
revoke all on public.fixture_price_offers from public,anon,authenticated;
grant select on public.fixture_price_offers to authenticated;
drop policy if exists buyer on public.fixture_price_offers;
create policy buyer on public.fixture_price_offers for select to authenticated using (
 exists(select from public.bids b where b.id=bid_id and b.estimator_id=(select auth.uid()) and b.twin_source_bid_id is null) and
 public.can_access_bid_for_pricing(bid_id) and public.may_edit_parts_book() and not public.is_digital_twin() and not public.caller_is_archived()
);
create or replace function public.choose_fixture_price(p_offer uuid,p_row uuid,p_version uuid,p_count numeric,p_book_only boolean,p_checked boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 o public.fixture_price_offers; b public.bids; r public.bids_count_rows; pid uuid; hid uuid; price public.material_part_prices;
 line public.bids_takeoff_rough_part_lines; partname text; paper jsonb;
begin
 if auth.uid() is null or public.is_read_only() or public.is_digital_twin() or public.caller_is_archived()
    or not public.may_edit_parts_book() then raise exception 'This account cannot file prices.'; end if;
 if not exists(select from public.users where id=auth.uid() and role in ('estimator','dev','master_technician','controller','assistant')) then raise exception 'Pricing access required.';end if;
 select * into strict o from public.fixture_price_offers where id=p_offer;
 select * into b from public.bids where id=o.bid_id and estimator_id=auth.uid()
 and materials_model='rough' and twin_source_bid_id is null and adopted_into_bid_id is null
 and bid_date_sent is null and outcome is null and working_board_archived_at is null
 and selected_bid_version_id is not distinct from p_version for update;
 if not found or not public.can_access_bid_for_pricing(b.id) then raise exception 'Reopen this assigned working bid.'; end if;
 if o.version_id is distinct from p_version or (p_version is null and exists(select from public.bid_versions v where v.bid_id=b.id)) then raise exception 'Check the active bid version.'; end if;
 perform 1 from public.bid_specified_products s where s.id=o.product_id and s.bid_id=b.id
  and s.updated_at=o.product_stamp and s.confirmed_at is not null and s.manufacturer=o.maker and s.model=o.model for share;
 if not found or exists(select from public.fixture_price_offers later where later.product_id=o.product_id and later.version_id is not distinct from p_version and later.url=o.url and later.checked>o.checked) then raise exception 'Refresh the schedule and offers.';end if;
 if p_version is not null and not exists(select from public.bid_versions v where v.bid_id=b.id and v.id=p_version and v.locked_at is null and v.outcome is null and not v.is_alternate and (v.owner_user_id is null or v.owner_user_id=auth.uid()) for update) then raise exception 'Version unavailable.'; end if;
 if o.checked < now()-interval '7 days' or o.checked>now()+interval '5 minutes' or o.available is false or p_checked is not true then raise exception 'Check the model and refresh this offer.'; end if;
 if p_book_only is not true then
 select * into r from public.bids_count_rows where id=p_row and bid_id=b.id and bid_version_id is not distinct from p_version and count=p_count and count>0 and percent_rule is null and split_material_cents is null for update;
 if not found then raise exception 'The count changed. Recheck the fixture.'; end if;
 end if;
 partname := o.maker||' '||o.model;
 perform pg_advisory_xact_lock(hashtextextended(b.service_type_id::text||lower(partname),0));
 select id into strict hid from public.supply_houses where name='🤖 Web Research';
 select id into pid from public.material_parts where service_type_id=b.service_type_id and lower(name)=lower(partname) and link=o.url and not is_robot;
 if pid is null then
   if exists(select from public.material_parts where service_type_id=b.service_type_id and (lower(name)=lower(partname) or link=o.url or (lower(manufacturer)=lower(o.maker) and position(lower(o.model) in lower(name))>0))) then raise exception 'Review this item in Parts before changing its source.';end if;
   insert into public.material_parts(name,manufacturer,link,notes,service_type_id)
     values(partname,o.maker,o.url,'Web listing • '||o.seller||' • '||(o.checked at time zone 'America/Chicago')::date,b.service_type_id) returning id into pid;
 end if;
 select * into price from public.material_part_prices where part_id=pid and supply_house_id=hid for update;
 if not found then
   paper:=public.price_row_file(jsonb_build_object('supply_house_id',hid,'bid_id',b.id,'part_id',pid,'pricing_unit','each','unit_price',o.cents/100.0,'dated_on',(o.checked at time zone 'America/Chicago')::date,'came_by','website','mfr_number',o.model,'description',o.seller||' • '||o.url,'matched_how','person'));
   if paper->>'filed' is distinct from 'true' then raise exception 'Review the existing Parts price.'; end if;
   select * into strict price from public.material_part_prices where part_id=pid and supply_house_id=hid;
 end if;
 if price.price is distinct from o.cents/100.0 then raise exception 'The Parts price differs. No price was changed.'; end if;
 if p_book_only is not true then
   if exists(select from public.bids_takeoff_rough_part_lines where count_row_id=r.id and source_template_id is not null) then raise exception 'Check the assembly for this item before adding a separate cost.';end if;
   select * into line from public.bids_takeoff_rough_part_lines where bid_id=b.id and count_row_id=r.id and part_id=pid;
   if not found then
      insert into public.bids_takeoff_rough_part_lines(bid_id,bid_version_id,count_row_id,part_id,quantity,unit_price,sequence_order,source_material_part_price_id)
       values(b.id,p_version,r.id,pid,1,price.price,coalesce((select max(sequence_order) from public.bids_takeoff_rough_part_lines where count_row_id=r.id),0)+1,price.id) returning * into line;
   elsif line.unit_price is distinct from price.price or line.quantity<>1 or line.source_material_part_price_id is distinct from price.id then raise exception 'Line already edited.';end if;
 end if;
 return jsonb_build_object('line',line.id,'sequence',line.sequence_order,'part',pid,'price',price.id,'total_cents',coalesce(o.cents*r.count,0));
end $$;
revoke all on function public.choose_fixture_price(uuid,uuid,uuid,numeric,boolean,boolean) from public,anon;
grant execute on function public.choose_fixture_price(uuid,uuid,uuid,numeric,boolean,boolean) to authenticated;

SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
