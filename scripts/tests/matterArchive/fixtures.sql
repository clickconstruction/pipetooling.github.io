-- Minimal dependencies only. Test the real scope and archive RPCs and their
-- table policies independently of unrelated migrations and global fences.
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema extensions;
create extension pgcrypto schema extensions;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth, extensions to anon, authenticated, service_role;

create type public.user_role as enum ('dev','master_technician','assistant','controller',
  'subcontractor','helpers','estimator','primary','superintendent');
create table public.users (
  id uuid primary key, role user_role, name text, email text,
  archived_at timestamptz, read_only boolean default false,
  is_digital_twin boolean default false, is_sample boolean default false,
  is_walk_tester boolean default false, my_mail_on boolean default true
);
create function public.is_dev() returns boolean language sql stable security definer as $$
  select exists(select from public.users where id = auth.uid() and role = 'dev')
$$;
create function public.legal_office_can_read() returns boolean language sql stable security definer as $$
  select exists(select from public.users where id = auth.uid() and role in
    ('dev','master_technician','assistant','controller'))
$$;
create function public.apply_read_only_write_blocks() returns void language sql as $$select$$;
create function public.apply_read_only_stmt_blocks() returns void language sql as $$select$$;
create function public.apply_digital_twin_write_blocks() returns void language sql as $$select$$;
create function public.apply_archived_read_blocks() returns void language sql as $$select$$;

create table customers (id uuid primary key, name text);
create table jobs_ledger (
  id uuid primary key, click_number text, hcp_number text default '', job_name text,
  job_address text, customer_id uuid, customer_name text, gc_customer_id uuid,
  development_id uuid, bid_id uuid, project_id uuid, prior_numbers text[] default '{}',
  revenue numeric, payments_made numeric, status text default 'active', collections_at timestamptz,
  master_user_id uuid, updated_at timestamptz default now()
);
create table legal_matters (
  id uuid primary key default gen_random_uuid(), payer_key text unique,
  payer_name text, customer_id uuid, stage text default 'review', firm_id uuid,
  released_at timestamptz, ready_marked_at timestamptz, closed_at timestamptz,
  created_by uuid, created_at timestamptz default now(), updated_at timestamptz default now(),
  kind text default 'account', in_house_at timestamptz, in_house_by uuid,
  pulled_at timestamptz, note_to_firm text default ''
);
create table legal_matter_jobs (matter_id uuid, job_id uuid, primary key(matter_id, job_id));
create table legal_matter_documents (id uuid primary key, matter_id uuid);

-- Stable, recognizable UUIDs. 1 owns the archive, 2..10 are ungranted peers.
create schema test;
grant usage on schema test to authenticated, anon, service_role;
create function test.uid(n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid
$$;
insert into users(id,role,name,email)
select test.uid(n::int + 1), r, 'ZZ Test '||r, 'peer'||n||'@example.invalid'
from unnest(enum_range(null::user_role)) with ordinality as roles(r,n);
insert into users(id,role,name,email) values (test.uid(1),'dev','ZZ Test Owner','owner@example.invalid');
insert into customers values (test.uid(20),'ZZ Test Comet GC');
insert into jobs_ledger(id,click_number,job_name,job_address,gc_customer_id,customer_name,
                         revenue,payments_made,master_user_id)
select test.uid(n),'ZZ-'||n,'ZZ Test '||label,addr,test.uid(20),'ZZ Test Alternate Owner',
       amount,100,test.uid(1)
from (values (31,'Orchid','ZZ Test North',15000), (32,'Orchid change','ZZ Test North',2500),
             (33,'Cedar','ZZ Test South',9000)) j(n,label,addr,amount);


create table auth.users as select id,email,now() email_confirmed_at from public.users;
create table jobs_ledger_invoices (
  id uuid primary key, job_id uuid, amount numeric, status text,
  agreed_write_down_at timestamptz, agreed_write_down_previous_amount numeric,
  sequence_order integer, billed_at timestamptz
);
create table jobs_ledger_payments (job_id uuid, invoice_id uuid, amount numeric);
insert into jobs_ledger_invoices(id,job_id,amount,status,sequence_order,billed_at)
select test.uid(n+10),test.uid(n),revenue,'billed',1,now() from generate_series(31,33) n
join jobs_ledger on id=test.uid(n);
insert into jobs_ledger_payments select job_id,id,100 from jobs_ledger_invoices;
create function public.can_read_job_activity(p_job uuid, ignored boolean)
returns boolean language sql stable as $$
  select p_job is distinct from nullif(current_setting('test.hidden_job',true),'')::uuid
$$;
create table bids (id uuid primary key, bid_number text, project_name text, address text);
create table job_contracts (id uuid, job_id uuid, kind text, paper_title text, revision int, status text);
create table estimates (id uuid, contract_job_id uuid, job_ledger_id uuid, doc_kind text,
                        bid_id uuid, estimate_number text, title text, status text);
create table legal_matter_entries (id uuid primary key, matter_id uuid, kind text, voided_at timestamptz);
create function public.app_today() returns date language sql stable as $$select current_date$$;

insert into bids values (test.uid(70),'ZZ-B','ZZ Test Orchid','ZZ Test North');
update jobs_ledger set bid_id=test.uid(70) where id in (test.uid(31),test.uid(32));
insert into estimates values (test.uid(71),test.uid(32),null,'change_order',
  test.uid(70),'ZZ-CO','ZZ Test addition','accepted');
create table test.ledger_before as table jobs_ledger;
create table test.invoices_before as table jobs_ledger_invoices;
create table test.payments_before as table jobs_ledger_payments;

-- Match broad Supabase default privileges so missing revokes cannot hide.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
create table email_tag_threads(gmail_thread_id text,user_id uuid,jobs_ledger_id uuid,untagging_at timestamptz,person_id uuid);
