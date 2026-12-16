SET lock_timeout = '3s';

-- A *removed from crew* Activity line carries the time of the removal (run 27, mend D1).
--
-- jobs_ledger_team_members_to_activity() writes both crew lines: *added to crew* on INSERT and *removed from crew* on
-- DELETE (20260608010000_job_activity_events.sql, guarded in 20260619120000_guard_activity_events_on_job_delete.sql).
-- It stamped both with coalesce(r.created_at, now()). On a DELETE r is the old row, so its created_at is the day the
-- person was ADDED: a removal made today landed on the Activity feed beside the add, days or months back, and read
-- as if both happened at once.
--
-- The fix is one expression: a removal is stamped now(), an add keeps the row's own created_at. New lines only. No
-- row of job_activity_events is rewritten: the time of an old removal was never kept anywhere, so there is nothing to
-- restore it from. No trigger DDL: both triggers call this function, and replacing it updates them in place. No table
-- is created, so no fence call follows.

create or replace function public.jobs_ledger_team_members_to_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.jobs_ledger_team_members%rowtype;
  v_type text;
  v_name text;
begin
  if tg_op = 'DELETE' then r := old; v_type := 'crew_removed'; else r := new; v_type := 'crew_added'; end if;
  select u.name into v_name from public.users u where u.id = r.user_id;
  v_name := coalesce(nullif(trim(coalesce(v_name, '')), ''), 'Someone');
  insert into public.job_activity_events (job_id, event_type, occurred_at, actor_user_id, summary, detail, financial)
  select r.job_id, v_type,
         -- The removal's own time. The old row's created_at is the day the person was added.
         case when tg_op = 'DELETE' then now() else coalesce(r.created_at, now()) end,
         auth.uid(),
         v_name || (case when v_type = 'crew_removed' then ' removed from crew' else ' added to crew' end),
         jsonb_build_object('user_id', r.user_id, 'source_id', r.id::text), false
  where not exists (
    select 1 from public.job_activity_events e
    where e.event_type = v_type and e.detail ->> 'source_id' = r.id::text
  )
    and exists (select 1 from public.jobs_ledger jl where jl.id = r.job_id);
  return r;
end;
$$;
