begin;
insert into legal_matters(id,payer_key,customer_id,payer_name)
 values(test.uid(81),'c:'||test.uid(20),test.uid(20),'ZZ Test Orchid'),
       (test.uid(82),'c:'||test.uid(21),test.uid(21),'ZZ Test Rose');
insert into jobs_ledger(id,gc_customer_id) values(test.uid(36),test.uid(21));
insert into matter_archive_members(matter_id,user_id) values(test.uid(81),test.uid(1)),(test.uid(82),test.uid(1));
insert into matter_archive_scope(matter_id,job_id,is_base,added_by)
 values(test.uid(81),test.uid(31),true,test.uid(1)),(test.uid(82),test.uid(36),true,test.uid(1));
insert into matter_archive_private.grants(matter_id,user_id,source) values
 (test.uid(81),test.uid(1),'gmail:owner@example.invalid'),(test.uid(81),test.uid(1),'local');
create function test.ops(kind text, doc jsonb) returns jsonb language plpgsql as $$
declare r jsonb;
begin
 r:=public.legal_desk_operations('plan_matter_'||kind,doc);
 if r->>'applied'<>'false' then raise exception 'unexpected preview'; end if;
 return public.legal_desk_operations('apply_matter_'||kind,doc||jsonb_build_object('plan_hash',r->'plan_hash'));
end $$;
set local role authenticated;
do $$
declare b jsonb:=jsonb_build_object('matter_id',test.uid(81)); t jsonb; p jsonb;
begin
 for n in 2..10 loop
  perform set_config('request.jwt.claim.sub',test.uid(n)::text,true);
  begin
   perform public.legal_desk_operations('get_matter_monitor',b);
   raise exception 'unowned account exposed';
  exception when insufficient_privilege then null; end;
 end loop;
 perform set_config('request.jwt.claim.sub',test.uid(1)::text,true);
 begin
  perform public.legal_mail_worker('lease','{}');
  raise exception 'worker exposed';
 exception when insufficient_privilege then null; end;
 t:=b||jsonb_build_object('source','gmail:owner@example.invalid','job_id',test.uid(31),'since',current_date,'operation','start');
 p:=public.legal_desk_operations('plan_matter_watch',t);
 begin
  perform public.legal_desk_operations('apply_matter_watch',t||jsonb_build_object('since',current_date-1,'plan_hash',p->'plan_hash'));
  raise exception 'plan mutation allowed' using errcode='XX000';
 exception when raise_exception then null; end;
 perform test.ops('watch',t);
 if public.legal_desk_operations('get_matter_watchlist','{}')#>>'{cases,0,case_count}' is distinct from '2' then raise exception 'incorrect watchlist'; end if;
 perform test.ops('link',b||jsonb_build_object('related_id',test.uid(82),'operation','link'));
 p:=public.legal_desk_operations('get_matter_monitor',b);
 if p#>>'{related,0,linked}' is distinct from 'true' or p#>>'{watches,0,enabled}' is distinct from 'true' then raise exception 'missing link/watch'; end if;
 perform test.ops('link',b||jsonb_build_object('related_id',test.uid(82),'operation','unlink'));
 t:=b||jsonb_build_object('operation','merge','manifest',jsonb_build_object('case_id','sample','payer_key','c:'||test.uid(20),
 'records',jsonb_build_array(jsonb_build_object('id','a','job_id',test.uid(31),'kind','note','title','One','body','Test text','date','2026-12-10T12:00:00Z'))));
 p:=test.ops('merge',t);
 if p->>'imported' is distinct from '1' or test.ops('merge',t)->>'duplicates' is distinct from '1' then raise exception 'duplicate'; end if;
 if public.legal_desk_operations('get_matter_case_file',b||'{"case_id":"sample"}')->'manifest' is distinct from t->'manifest' then raise exception 'source lost'; end if;
 if public.legal_desk_operations('get_matter_case_file',b||'{"case_id":"sample","offset":0}')->>'text' is distinct from (t->'manifest')::text then raise exception 'manifest page missing'; end if;
 begin
  perform test.ops('merge',jsonb_set(t,'{manifest,records,0,title}','"Changed"'));
  raise exception 'conflicting copy allowed' using errcode='XX000';
 exception when raise_exception then null; end;
 begin
  perform test.ops('merge',jsonb_set(t,'{manifest,payer_key}','"wrong"'));
  raise exception 'cross payer merge allowed' using errcode='XX000';
 exception when raise_exception then null; end;
 t:=b||jsonb_build_object('item_id',p#>'{item_ids,0}');
 perform test.ops('visibility',t||'{"operation":"exclude"}');
 if public.matter_archive('get_matter_communications',b||'{"working":true}')->>'total' is distinct from '0'
   or public.legal_desk_operations('get_matter_storage',b)->>'total' is distinct from '1' then raise exception 'lost hidden record'; end if;
 perform test.ops('visibility',t||'{"operation":"restore"}');
end $$;
reset role;
update legal_matters set stage='referred' where id=test.uid(81);
set local role service_role;
do $$
declare a jsonb:=legal_mail_worker('lease','{}'); f jsonb;
begin
 if a->>'source' is distinct from 'gmail:owner@example.invalid' then raise exception 'wrong lease %',a; end if;
 f:=jsonb_build_object('job_id',test.uid(31),'source',a->>'source','source_id','ab','thread_id','ff','sender','hello','subject','test','body','hello',
    'channel','email','direction','inbound','recipients','[]'::jsonb,'files','[]'::jsonb,'sent_at','2026-12-01T00:00:00Z','fidelity','original','original_base64','YmFzZQ==');
 a:=a||jsonb_build_object('rows',jsonb_build_array(jsonb_build_object('ref','ab','record',f,'reason','Linked job thread'),
       '{"ref":"bc","subject":"Review","reason":"Possible match"}'::jsonb));
 if legal_mail_worker('finish',a)->>'processed' is distinct from '2' or legal_mail_worker('finish',a)->>'stale' is distinct from 'true' then raise exception 'worker replay'; end if;
end $$;
reset role;
set local role authenticated;
do $$
declare b jsonb:=jsonb_build_object('matter_id',test.uid(81)); t jsonb;
begin
 if public.legal_desk_operations('get_matter_monitor',b)->>'total' is distinct from '1'
   or public.matter_archive('get_matter_communications',b)->>'total' is distinct from '2' then raise exception 'wrong counts'; end if;
 t:=b||jsonb_build_object('job_id',test.uid(31),'ref','bc','source','gmail:owner@example.invalid');
 perform test.ops('match',t||'{"operation":"dismiss"}');
 perform test.ops('match',t||'{"operation":"restore"}');
 perform test.ops('match',t||'{"operation":"preserve"}');
end $$;
reset role;
do $$
declare a jsonb:=legal_mail_worker('lease','{}');
begin
 if a->>'requested' is distinct from 'bc' then raise exception 'request missing'; end if;
 update users set read_only=true where id=test.uid(1);
 if legal_mail_worker('finish',a||'{"rows":[]}')->>'stale' is distinct from 'true' then raise exception 'revocation ignored'; end if;
 if exists(table jobs_ledger_invoices except table test.invoices_before) or exists(select from legal_matter_jobs) then raise exception 'ledger changed'; end if;
end $$;
rollback;
\echo 'PASSED private watches, review, retention, links and imports'
