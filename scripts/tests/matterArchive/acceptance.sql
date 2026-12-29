\set ON_ERROR_STOP on
begin;
set local timezone = 'UTC';
create function test.require(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'FAILED %', label; end if;
end $$;

-- Invoker rights throughout. Catch deliberate RPC refusals only. A missing
-- relation, a broken function or a NULL response cannot pass a denial check.
create function test.invoke(action text, payload jsonb) returns jsonb language plpgsql as $$
begin
  if action ~ '(intake|_jobs|project_scope)$' then
    return public.matter_scope(action,payload);
  end if;
  return public.matter_archive(action,payload);
end $$;
create function test.denied(action text, payload jsonb) returns void language plpgsql as $$
declare response jsonb;
begin
  begin
    response := test.invoke(action,payload);
  exception when insufficient_privilege or raise_exception then
    response := jsonb_build_object('error',sqlerrm);
  end;
  perform test.require(jsonb_typeof(response->'error')='string'
    and length(response->>'error')>0 and (response-'error')='{}'
    and response::text !~* 'canary|orchid|example.invalid|YmFzZQ==',
    action||' must refuse without disclosing content or counts');
end $$;
create function test.plan(kind text, payload jsonb) returns jsonb language plpgsql as $$
declare preview jsonb := test.invoke('plan_'||kind,payload);
begin
  perform test.require(length(preview->>'plan_hash')>0 and not preview ? 'error',
    'plan_'||kind||' '||coalesce(preview->>'error','missing hash'));
  return payload || jsonb_build_object('plan_hash',preview->'plan_hash');
end $$;
create function test.apply(kind text, payload jsonb) returns jsonb language plpgsql as $$
declare result jsonb := test.invoke('apply_'||kind,payload);
begin
  perform test.require(jsonb_typeof(result)='object' and not result ? 'error',
    'apply_'||kind||' '||coalesce(result->>'error','missing response'));
  return result;
end $$;
create function test.search(m jsonb, filters jsonb default '{}') returns jsonb language plpgsql as $$
declare result jsonb := public.matter_archive('get_matter_communications',m||filters);
begin
  perform test.require(result ?& array['total','items','job_ids','sources','coverage']
    and not result ? 'error', 'read communications '||coalesce(result->>'error','missing keys'));
  return result;
end $$;

-- Two independent copies per RFC id. The first pair differs in its attachment
-- set. Two parts have the same name, only the second contains the query.
create function test.mail(n int, copy int) returns jsonb language sql as $$
  select jsonb_build_object(
    'job_id',test.uid(case when n%10=0 then 32 else 31 end),
    'source',case when copy=1 then 'gmail:owner@example.invalid' else 'messages' end,
    'source_id','mail-'||n||'-'||copy,'thread_id','thread-'||n,
    'channel','email','direction',case when n%3=0 then 'outbound' else 'inbound' end,
    'sent_at',to_char(date '2024-01-01'+n,'YYYY-MM-DD')||'T12:00:00Z',
    'sender','comet@example.invalid','recipients',array['owner@example.invalid'],
    'subject',case when n=2 then 'Fwd: status' else 'Report '||n end,
    'body',case when n=1 and copy=1 then 'body-canary'||repeat('x',550)
                when n=2 then 'Forwarded report for Orchid and Cedar' else 'Progress' end,
    'rfc_message_id','<message-'||n||'@example.invalid>',
    'fidelity',case when n=3 then 'truncated' else 'reconstructed' end,
    'files','[]'::jsonb
  ) || case when n=1 and copy=1 then
    '{"files":[{"part_id":"a","name":"log.txt","mime_type":"text/plain","pages":["first"]},
               {"part_id":"b","name":"log.txt","mime_type":"text/plain","content_base64":"YmFzZQ==",
                "pages":["second","attachment-canary"]}],
       "original_base64":"bWFpbA==","fidelity":"original","provider_verified":true,
       "metadata":{"note":"metadata-canary"}}'::jsonb
    else '{}'::jsonb end
$$;
create table test.state(k text primary key, v jsonb);
grant select,insert on test.state to authenticated;

-- First preservation can also start after release. Intake must not touch the
-- existing account, grant the firm archive access, or create packet rows.
savepoint first_after_release;
insert into legal_matters(id,payer_key,customer_id,payer_name,stage,ready_marked_at,released_at,firm_id,note_to_firm)
values (test.uid(90),'c:'||test.uid(20)::text,test.uid(20),'ZZ Test Comet GC','suit',now(),now(),test.uid(99),'unchanged');
create temporary table prior_account as select * from legal_matters;
set local role authenticated;
do $$
declare
  m jsonb := jsonb_build_object('matter_id',test.uid(90));
  plan jsonb;
  result jsonb;
begin
  perform set_config('request.jwt.claim.sub',test.uid(1)::text,true);
  plan := test.plan('matter_intake',m||jsonb_build_object('job_id',test.uid(31)));
  result := test.apply('matter_intake',plan);
  perform test.require(result->>'stage'='suit' and result->>'matter_effect'='reuse_unchanged'
    and test.search(m)->>'total'='0','empty archive opened after release');
  perform set_config('request.jwt.claim.sub',test.uid(2)::text,true);
  perform test.denied('get_matter_communications',m);
end $$;
reset role;
select test.require(not exists (select * from prior_account except select * from legal_matters)
  and not exists (select from legal_matter_jobs) and not exists (select from legal_matter_documents),
  'first archive leaves the released account and its packet intact');
rollback to first_after_release;

set local role authenticated;
do $$
declare
  intake jsonb := jsonb_build_object('job_id',test.uid(31),'net_requested',11000,'disputed',200);
  planned jsonb;
  result jsonb;
  m jsonb;
  jobs jsonb;
begin
  perform set_config('request.jwt.claim.sub',test.uid(1)::text,true);
  result := public.matter_scope('resolve_project_scope',jsonb_build_object('job_id',test.uid(31)));
  perform test.require(result->'job_ids'=jsonb_build_array(test.uid(31))
    and result->>'payer_key'='c:'||test.uid(20)::text and jsonb_array_length(result->'excluded_jobs')=2
    and result#>'{jobs,0,change_orders}'='[]' and result->>'ledger_balance'='14900',
    'standalone GC base, no inherited sibling scope or bid-wide change');
  planned := test.plan('matter_intake',intake);
  perform test.denied('apply_matter_intake',planned||'{"net_requested":1}');
  perform set_config('request.jwt.claim.sub',test.uid(2)::text,true);
  perform test.denied('apply_matter_intake',planned);
  perform set_config('request.jwt.claim.sub',test.uid(1)::text,true);
  result := test.apply('matter_intake',planned);
  m := jsonb_build_object('matter_id',result->'matter_id');
  perform test.require(public.matter_archive_allowed((m->>'matter_id')::uuid),'intake grants owner');
  insert into test.state values ('matter',m);
  jobs := m||jsonb_build_object('job_id',test.uid(31),'related_job_ids',array[test.uid(32)]);
  result := public.matter_scope('plan_matter_intake',intake);
  perform test.require(result ? 'error' and not result ? 'plan_hash'
    and result->'matter_id'=m->'matter_id','reuse requires explicit confirmation');
  result := test.apply('matter_jobs',test.plan('matter_jobs',jobs));
  perform test.require(result @> '{"ledger_balance":17300,"net_requested":11000,"disputed":200}'
    and result#>>'{jobs,1,change_orders,0,reason}'='contract_job_id',
    'related job balance, requested amount and dispute remain separate');
  result := public.matter_archive('archive_sources',m);
  perform test.require(result->'job_ids' @> jsonb_build_array(test.uid(31),test.uid(32))
    and jsonb_array_length(result->'job_ids')=2,'base and explicit change only');
  perform test.denied('plan_matter_sources',m||'{"sources":["gmail:peer1@example.invalid"]}');
  perform test.denied('plan_matter_sources',m||'{"sources":["quo:unapproved"]}');
  perform test.denied('plan_matter_import',m||jsonb_build_object('items',jsonb_build_array(test.mail(1,1))));
  jobs := m||'{"sources":["messages","gmail:owner@example.invalid"]}';
  perform test.apply('matter_sources',test.plan('matter_sources',jobs));
  raise notice 'ok: signed intake, actor, explicit change, source permissions';
end $$;
reset role;

-- Simulate a separate Collections save replacing its job links.
insert into legal_matter_jobs select (v->>'matter_id')::uuid,test.uid(33) from test.state where k='matter';
delete from legal_matter_jobs;
set local role authenticated;
do $$
declare
  m jsonb := (select v from test.state where k='matter');
  payload jsonb;
  planned jsonb;
  results jsonb;
  seen uuid[] := '{}';
  groups text[] := '{}';
  coverage jsonb := '{"raw":1202,"grouped":601,"failed":1,"remaining":1,"gap":"page-canary"}';
begin
  perform test.require(jsonb_array_length(test.search(m)->'job_ids')=2,'ordinary save preserves scope');
  payload := m||jsonb_build_object('items',jsonb_build_array(test.mail(1,1),
    test.mail(2,1)||jsonb_build_object('job_id',test.uid(33))));
  perform test.denied('plan_matter_import',payload);
  payload := jsonb_set(payload,'{items,1}',test.mail(1,1)||'{"original_base64":"!broken!"}');
  perform test.denied('plan_matter_import',payload);
  perform test.require(test.search(m)->>'total'='0','no partial writes on failed batch');
  for pass in 1..2 loop
    for batch in 0..24 loop
      select m||jsonb_build_object('items',jsonb_agg(test.mail(n,c) order by n,c),'coverage',coverage)
      into payload from generate_series(batch*25+1,least(601,batch*25+25)) n cross join generate_series(1,2) c;
      planned := test.plan('matter_import',payload);
      if pass=1 and batch=0 then
        perform test.denied('apply_matter_import',jsonb_set(planned,'{items,0,body}','"changed"'));
        perform test.require(test.search(m)->>'total'='0','tampered request rolled back');
      end if;
      results := test.apply('matter_import',planned);
      if pass=1 then
        perform test.require((results->>'imported')::int=jsonb_array_length(payload->'items')
          and results->>'duplicates'='0','first-pass counts');
        if batch=0 then
          perform test.require(results @> '{"missing_files":1,"truncated":2}','explicit fidelity gaps');
          perform test.denied('apply_matter_import',planned);
        end if;
      else
        perform test.require(results->>'imported'='0' and (results->>'duplicates')::int=jsonb_array_length(payload->'items')
          and results->'skipped'=results->'duplicates','replay skips every copy');
      end if;
    end loop;
  end loop;
  loop
    results := test.search(m,jsonb_build_object('limit',100,'offset',cardinality(seen)));
    perform test.require(results->>'total'='1202' and results->'coverage' @> coverage,
      'second import preserves 1202 versions and failed-page coverage');
    perform test.require((results->'items')::text !~ 'content_base64|original_base64|metadata-canary|attachment-canary',
      'list excludes raw bytes, metadata and page text');
    exit when jsonb_array_length(results->'items')=0;
    seen := seen || array(select (i->>'id')::uuid from jsonb_array_elements(results->'items') i);
    groups := groups || array(select i->>'thread_id' from jsonb_array_elements(results->'items') i);
    perform test.require(cardinality(seen)<=1202,'pagination terminates');
  end loop;
  perform test.require((select count(distinct id)=1202 from unnest(seen) id)
    and (select count(*)=601 and bool_and(n=2) from (select id,count(*) n from unnest(groups) id group by id) g),
    'distinct copies and groups across every page');
  perform test.require(test.search(m,jsonb_build_object('job_id',test.uid(32)))->>'total'='120','change filter');
  raise notice 'ok: failed requests, 1202 copies, 601 thread groups, complete replay, pagination, coverage';
end $$;

-- Exercise a write failure after one successful insert, then retry the same
-- reviewed payload. A rejected plan alone would not establish atomicity.
reset role;
create function test.fail_second() returns trigger language plpgsql as $$
begin
  if new.record_data->>'source_id'='media-1' then raise exception 'synthetic second row failure'; end if;
  return new;
end $$;
create trigger fail_second before insert on matter_archive_private.items
  for each row execute function test.fail_second();
insert into legal_matter_entries select test.uid(51),(v->>'matter_id')::uuid,'event',null
  from test.state where k='matter';
set local role authenticated;
do $$
declare
  m jsonb := (select v from test.state where k='matter');
  sms jsonb := (test.mail(2,2)-'rfc_message_id')||
    '{"channel":"sms","source_id":"sms-1","subject":"","sender":"+13125550142","body":"Delivery"}';
  mms jsonb := sms||'{"channel":"mms","source_id":"media-1","direction":"outbound",
    "files":[{"part_id":"1","name":"photo.bin","mime_type":"application/octet-stream","content_base64":"AQI="}]}';
  payload jsonb := m||jsonb_build_object('items',jsonb_build_array(sms,sms,mms));
begin
  insert into test.state values ('texts',payload);
  perform test.denied('apply_matter_import',test.plan('matter_import',payload));
  perform test.require(test.search(m)->>'total'='1202','no partial writes on storage failure');
end $$;
reset role;
drop trigger fail_second on matter_archive_private.items;
set local role authenticated;
do $$
declare
  m jsonb := (select v from test.state where k='matter');
  payload jsonb := (select v from test.state where k='texts');
  found_item jsonb;
  result jsonb;
  evidence jsonb;
  page_input jsonb;
  reply jsonb;
begin
  result := test.apply('matter_import',test.plan('matter_import',payload));
  perform test.require(result @> '{"imported":2,"duplicates":1,"source_writes":false,"notifications":false,
    "job_visible":false,"released_to_firm":false}', 'duplicate SMS and MMS retry');
  perform test.require(test.search(m,'{"channel":"sms","sender":"5550142"}')->>'total'='1'
    and test.search(m,'{"channel":"mms","direction":"outbound","has_attachment":true}')->>'total'='1',
    'channel, direction, attachment and sender filters');

  result := test.search(m,'{"q":"ATTACHMENT-canary","view":"communications","from":"2024-01-02","to":"2024-01-02"}');
  found_item := result#>'{items,0}';
  perform test.require(result->>'total'='1' and found_item->'page_hits' @> '[{"part_id":"b","page":2}]'
    and length(found_item->>'body')=512 and found_item->>'body_preview'='true','page-only hit and bounded body');
  page_input := m||jsonb_build_object('id',found_item->'id','part_id','b','page',2);
  result := public.matter_archive('read_evidence_page',page_input);
  perform test.require(result->>'text'='attachment-canary' and result->>'sha256'=encode(sha256('base'::bytea),'hex'),
    'duplicate names resolved by part, page and verified bytes');
  perform test.denied('read_evidence_page',page_input||'{"page":3}');
  result := test.search(m,jsonb_build_object('id',found_item->'id'))#>'{items,0}';
  perform test.require(result @> '{"original_base64":"bWFpbA==","provider_verified":false,"provenance":"reviewer_supplied"}'
    and result#>>'{files,1,content_base64}'='YmFzZQ==' and result->>'digest'=found_item->>'digest',
    'detail preserves originals and discards self-asserted verification');

  evidence := m||jsonb_build_object('selections',jsonb_build_array(jsonb_build_object(
    'id',found_item->'id','part_id','b','title','exhibit-canary','explanation','Selected log',
    'dated_on','2024-01-02','event_id',test.uid(51))));
  perform test.denied('plan_evidence_import',jsonb_set(evidence,'{selections,0,event_id}',to_jsonb(test.uid(52))));
  result := test.apply('evidence_import',test.plan('evidence_import',evidence));
  perform test.require(result->>'promoted'='1','one private promotion');
  result := test.apply('evidence_import',test.plan('evidence_import',evidence));
  perform test.require(result @> '{"promoted":0,"duplicates":1}','promotion replay');
  reply := test.mail(1,1)-'files'-'original_base64'-'metadata' ||
    '{"source_id":"new-reply","rfc_message_id":"<reply@example.invalid>","in_reply_to":"<message-1@example.invalid>",
      "files":[],"body":"Reply-canary","fidelity":"reconstructed","sent_at":"2026-01-01T00:00:00Z"}';
  payload := m||jsonb_build_object('items',jsonb_build_array(reply,reply),
    'coverage',jsonb_build_object('gap','coverage-canary'));
  result := test.apply('matter_import',test.plan('matter_import',payload));
  perform test.require(result @> '{"imported":1,"duplicates":1}' and
    test.search(m,'{"q":"reply-canary","in_evidence":false}')->>'total'='1','new reply appears once, unpromoted');
  result := test.search(m,'{"view":"evidence"}');
  perform test.require(result->>'total'='1' and result#>>'{items,0,id}'=found_item->>'id' and
    result#>>'{items,0,evidence,0,event_id}'=test.uid(51)::text and
    test.search(m,'{"q":"attachment-canary","view":"all"}')->>'total'='1',
    'one evidence link, no thread expansion or duplicate all-view hit');
  insert into test.state values ('page',page_input), ('evidence',evidence),
    ('pending',test.plan('matter_import',m||jsonb_build_object('items',jsonb_build_array(test.mail(602,1))))),
    ('pending_exhibit',test.plan('evidence_import',evidence#-'{selections,0,part_id}'));
  raise notice 'ok: rollback and retry, duplicate SMS, MMS, detail, page, one exhibit, event and new reply';
end $$;

-- Denied users have neither a data path nor a count, snippet, byte or
-- exhibit path. Verify all nine application roles, including a second dev.
reset role;
create function test.no_access() returns void language plpgsql as $$
declare
  m jsonb := (select v from test.state where k='matter');
  page_input jsonb := (select v from test.state where k='page');
begin
  perform test.require(public.matter_archive_allowed((m->>'matter_id')::uuid) is false,'matter gate closed');
  perform test.denied('archive_sources',m);
  perform test.denied('get_matter_communications',m||'{"q":"canary"}');
  perform test.denied('get_matter_communications',page_input);
  perform test.denied('get_matter_communications',m||'{"view":"evidence"}');
  perform test.denied('read_evidence_page',page_input);
  perform test.denied('plan_matter_sources',m||'{"sources":["messages"]}');
  perform test.denied('apply_matter_import',(select v from test.state where k='pending'));
  perform test.denied('apply_evidence_import',(select v from test.state where k='pending_exhibit'));
end $$;
set local role authenticated;
do $$
begin
  for n in 2..10 loop
    perform set_config('request.jwt.claim.sub',test.uid(n)::text,true);
    perform test.no_access();
  end loop;
  perform set_config('request.jwt.claim.sub',test.uid(1)::text,true);
  perform set_config('test.hidden_job',test.uid(32)::text,true);
  perform test.no_access();
  perform set_config('test.hidden_job','',true);
  perform test.require(test.search((select v from test.state where k='matter'))->>'total'='1205','restored job access');
  raise notice 'ok: ungranted users across nine roles, revoked job visibility';
end $$;
reset role;

-- Recheck both upstream authorization and explicit grant replacement. Removing
-- one source must not hide the remaining authorized channel.
create function test.partial_access() returns void language plpgsql as $$
declare
  m jsonb := (select v from test.state where k='matter');
  page_input jsonb := (select v from test.state where k='page');
  result jsonb := test.search(m);
begin
  perform test.require(result @> '{"total":603,"sources":["messages"]}' and result->'coverage'='{}'
    and jsonb_array_length(result->'sources')=1 and result::text !~* 'canary|gmail:',
    'remaining authorized copies only, no mixed coverage');
  perform test.require(test.search(m,page_input) @> '{"items":[],"total":0}' and
    test.search(m,'{"q":"canary"}') @> '{"items":[],"total":0}' and
    test.search(m,'{"view":"evidence"}') @> '{"items":[],"total":0}', 'no detail, search or exhibit leakage');
  perform test.denied('read_evidence_page',page_input);
  perform test.denied('plan_evidence_import',(select v from test.state where k='evidence'));
  perform test.denied('apply_evidence_import',(select v from test.state where k='pending_exhibit'));
  perform test.denied('apply_matter_import',(select v from test.state where k='pending'));
end $$;
update users set my_mail_on=false where id=test.uid(1);
set local role authenticated;
select test.partial_access();
reset role;
update users set my_mail_on=true where id=test.uid(1);
set local role authenticated;
do $$
declare
  m jsonb := (select v from test.state where k='matter');
  payload jsonb := m||'{"sources":["messages"]}';
begin
  perform test.require(test.search(m)->>'total'='1205','upstream permission restored');
  perform test.apply('matter_sources',test.plan('matter_sources',payload));
  perform test.partial_access();
  payload := m||'{"sources":["messages","gmail:owner@example.invalid"]}';
  perform test.apply('matter_sources',test.plan('matter_sources',payload));
  perform test.require(test.search(m,'{"view":"evidence"}')->>'total'='1','stored exhibit survives revocation');
  perform test.denied('apply_matter_import',(select v from test.state where k='pending'));
  insert into test.state values ('before_revoke', test.plan('matter_import',
    m||jsonb_build_object('items',jsonb_build_array(test.mail(602,1)))));
  raise notice 'ok: mailbox and grant withdrawal, stale plan, no snippets, detail, exhibits, coverage or page leaks';
end $$;
reset role;

-- Separate the administrator's temporary authority from the owner's source
-- selection. Advancing expiry directly avoids sleeps and wall-clock races.
savepoint temporary_line;
insert into matter_archive_private.external_access(user_id,source,expires_at,authorized_by)
  values (test.uid(1),'quo:fixture',clock_timestamp()+interval '1 hour',test.uid(2));
set local role authenticated;
do $$
declare
  m jsonb := (select v from test.state where k='matter');
  payload jsonb := m||'{"sources":["quo:fixture"]}';
  item jsonb := (select v#>'{items,0}' from test.state where k='texts')
    ||'{"source":"quo:fixture","body":"line-canary"}';
begin
  perform test.apply('matter_sources',test.plan('matter_sources',payload));
  payload := m||jsonb_build_object('items',jsonb_build_array(item),'coverage','{"gap":"line-canary"}'::jsonb);
  perform test.apply('matter_import',test.plan('matter_import',payload));
  perform test.require(test.search(m,'{"q":"line-canary"}')->>'total'='1','authorized line visible');
  insert into test.state values ('next_text',test.plan('matter_import',
    jsonb_set(payload,'{items,0,source_id}','"sms-next"')));
end $$;
reset role;
update matter_archive_private.external_access set expires_at=now()-interval '1 day' where source='quo:fixture';
set local role authenticated;
do $$
declare m jsonb := (select v from test.state where k='matter');
begin
  perform test.require(test.search(m) @> '{"total":0,"items":[]}' and test.search(m)->'sources'='[]'
    and test.search(m)->'coverage'='{}','expired line hides counts and coverage');
  perform test.denied('apply_matter_import',(select v from test.state where k='next_text'));
  perform test.denied('plan_matter_sources',m||'{"sources":["quo:fixture"]}');
  raise notice 'ok: external source expiry before apply, zero remaining sources';
end $$;
rollback to temporary_line;

-- Direct relations must remain inaccessible even to the portal's server
-- role, which bypasses RLS. Verify effective privileges, including PUBLIC.
do $$
declare
  who text;
  rel record;
begin
  foreach who in array array['anon','authenticated','service_role'] loop
    for rel in select c.oid,c.relname,c.relrowsecurity from pg_class c join pg_namespace s on s.oid=c.relnamespace
      where c.relkind='r' and (s.nspname in ('matter_archive_private','matter_scope_private')
        or (s.nspname='public' and c.relname in ('matter_archive_members','matter_archive_scope')))
    loop
      perform test.require(rel.relrowsecurity and not has_table_privilege(who,rel.oid,
        'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'),who||' direct access to '||rel.relname);
    end loop;
    perform test.require(not has_schema_privilege(who,'matter_archive_private','USAGE')
      and not has_schema_privilege(who,'matter_scope_private','USAGE'),who||' private schema access');
    if who<>'authenticated' then
      perform test.require(not has_function_privilege(who,'public.matter_archive(text,jsonb)','EXECUTE')
        and not has_function_privilege(who,'public.matter_scope(text,jsonb)','EXECUTE')
        and not has_function_privilege(who,'public.matter_archive_allowed(uuid)','EXECUTE'),who||' RPC access');
    end if;
  end loop;
  raise notice 'ok: direct SQL and portal-role privileges';
end $$;
-- No grants follow a referral. Existing private records and new captures
-- must survive both handoffs without changing the shared packet.
savepoint release_check;
update legal_matters set stage='in_house',in_house_by=test.uid(1),in_house_at=now();
set local role authenticated;
select test.require(test.search((select v from test.state where k='matter'))->>'total'='1205','unchanged internal access');
reset role;
update legal_matters set stage='referred',released_at=now(),ready_marked_at=now(),firm_id=test.uid(99);
create temp table before_preserving as select * from legal_matters;
set local role authenticated;
do $$
declare
  m jsonb := (select v from test.state where k='matter');
  payload jsonb := m||jsonb_build_object('items',jsonb_build_array(test.mail(8811,1)));
  result jsonb;
begin
  perform test.require(test.search(m,'{"view":"evidence"}')->>'total'='1','existing exhibit while referred');
  result := test.apply('matter_import',test.plan('matter_import',payload));
  perform test.require(result @> '{"audience":"matter_owner_only","released_to_firm":false,"job_visible":false,"notifications":false}'
      and test.search(m)->>'total'='1206','new capture stays private');
  perform set_config('request.jwt.claim.sub',test.uid(2)::text,true);
  perform test.no_access();
  perform set_config('request.jwt.claim.sub',test.uid(1)::text,true);
end $$;
reset role;
update users set my_mail_on=false where id=test.uid(1);
set local role authenticated;
select test.partial_access();
reset role;
update users set my_mail_on=true where id=test.uid(1);
select test.require(not exists(table legal_matters except table before_preserving)
  and not exists(table before_preserving except table legal_matters)
  and not exists(table legal_matter_documents) and not exists(table legal_matter_jobs)
  and (select count(*)=1 from legal_matter_entries),'no packet or office write on referral');
update legal_matters set stage='review',pulled_at=now(),released_at=null,ready_marked_at=null;
set local role authenticated;
select test.require(test.search((select v from test.state where k='matter'))->>'total'='1206','owner access after pullback');
reset role;
update legal_matters set stage='settled',closed_at=now();
set local role authenticated;
select test.no_access();
reset role;
select test.require((select count(*)=1206 from matter_archive_private.items),'closure retains copies');
rollback to release_check;
update users set archived_at=now() where id=test.uid(1);
set local role authenticated;
select test.no_access();
reset role;
update users set archived_at=null where id=test.uid(1);
update matter_archive_members set revoked_at=now() where user_id=test.uid(1);
set local role authenticated;
select test.no_access();
do $$
declare m jsonb := (select v from test.state where k='matter');
begin
  perform test.denied('apply_matter_import',(select v from test.state where k='before_revoke'));
  perform test.denied('plan_matter_intake',m||jsonb_build_object('job_id',test.uid(31)));
  perform set_config('request.jwt.claim.sub',test.uid(2)::text,true);
  perform test.denied('plan_matter_intake',m||jsonb_build_object('job_id',test.uid(31)));
end $$;
reset role;
do $$
begin
  perform test.require((select count(*)=1205 from matter_archive_private.items)
    and (select count(*)=1 from matter_archive_private.exhibits),'immutable counts after revocation');
  perform test.require(exists(select from matter_archive_private.audit where details->>'denied'='true')
    and exists(select from matter_archive_private.audit where action='apply_matter_import' and plan_hash is not null)
    and not exists(select from matter_archive_private.audit where details::text ~* 'canary|YmFzZQ=='),
    'preserved access and import audit, no logged content');
  perform test.require(not exists(table jobs_ledger except table test.ledger_before)
    and not exists(table test.ledger_before except table jobs_ledger)
    and not exists(table jobs_ledger_invoices except all table test.invoices_before)
    and not exists(table test.invoices_before except all table jobs_ledger_invoices)
    and not exists(table jobs_ledger_payments except all table test.payments_before)
    and not exists(table test.payments_before except all table jobs_ledger_payments)
    and (select count(*)=1 from legal_matters where stage='review' and firm_id is null
      and released_at is null and ready_marked_at is null and note_to_firm='')
    and not exists(table legal_matter_documents) and not exists(table legal_matter_jobs)
    and (select count(*)=1 from legal_matter_entries),'unchanged ledger, no broad filing or firm release');
  raise notice 'ok: account and owner withdrawal, tombstone, audit, ledger, no firm release';
end $$;
rollback;
\echo 'PASSED matter archive acceptance'
