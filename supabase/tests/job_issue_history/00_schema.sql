-- Disposable local database only. Simulate app helpers and the existing combine.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT '10000000-0000-0000-0000-000000000001'::uuid $$;
CREATE TABLE public.users(id uuid PRIMARY KEY);
CREATE TABLE public.jobs_ledger(id uuid PRIMARY KEY);
CREATE TABLE public.jobs_ledger_thread_notes(job_id uuid);
INSERT INTO public.users VALUES(auth.uid());
INSERT INTO public.jobs_ledger SELECT ('20000000-0000-0000-0000-00000000000'||n)::uuid FROM generate_series(1,3)n;
CREATE FUNCTION public.is_office_staff() RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT current_setting('test.app_role') IN ('dev','master_technician','assistant','controller')
$$;
CREATE FUNCTION public.can_read_job_activity(uuid,boolean) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT $2 AND $1 <> '20000000-0000-0000-0000-000000000003'
$$;
CREATE FUNCTION public.migrate_job_ledger_costs_and_delete(p_from uuid,p_to uuid,allow_billed boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  UPDATE public.jobs_ledger_thread_notes SET job_id = p_to WHERE job_id = p_from;
  DELETE FROM public.jobs_ledger WHERE id=p_from;
END
$$;
CREATE FUNCTION public.apply_read_only_write_blocks() RETURNS void LANGUAGE sql AS $$ SELECT $$;
CREATE FUNCTION public.apply_read_only_stmt_blocks() RETURNS void LANGUAGE sql AS $$ SELECT $$;
CREATE FUNCTION public.apply_digital_twin_write_blocks() RETURNS void LANGUAGE sql AS $$ SELECT $$;
CREATE FUNCTION public.apply_archived_read_blocks() RETURNS void LANGUAGE sql AS $$ SELECT $$;
