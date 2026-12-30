-- Minimal archive and document fixtures for the isolated action suite.
CREATE TABLE public.legal_matter_documents(id uuid PRIMARY KEY, matter_id uuid, title text, dated_on date, voided_at timestamptz, counsel_only boolean DEFAULT false);
CREATE FUNCTION public.request_is_dev_seat() RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE FUNCTION public.counsel_only_held_from_seat() RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE TABLE public.matter_archive_scope(matter_id uuid,job_id uuid);
CREATE TABLE public.matter_archive_members(matter_id uuid,user_id uuid,role text,revoked_at timestamptz);
CREATE TABLE matter_archive_private.items(id uuid, matter_id uuid, job_id uuid, source text, summary jsonb, sent_at timestamptz, digest text);
CREATE TABLE matter_archive_private.grants(matter_id uuid, user_id uuid, source text);
CREATE FUNCTION public.matter_archive_allowed(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT EXISTS(
  SELECT FROM public.matter_archive_members WHERE user_id=auth.uid() AND matter_id=$1 AND role='owner' AND revoked_at IS NULL) $$;
CREATE FUNCTION matter_archive_private.permitted(text) RETURNS boolean LANGUAGE sql AS $$ SELECT $1='local' $$;
\i supabase/migrations/20261230210339_discovery_question_sources.sql
\i supabase/migrations/20261230210339_discovery_question_sources.sql
\i supabase/migrations/20261230224700_discovery_answer_sources.sql
\i supabase/migrations/20261230224700_discovery_answer_sources.sql
