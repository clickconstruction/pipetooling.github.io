SET lock_timeout = '3s';

-- Optional source on the same append-only entry the office already sees.
-- A combine moves the entry and the source together. No access to change past evidence.
ALTER TABLE public.job_issue_entries ADD COLUMN IF NOT EXISTS review_source jsonb;
GRANT INSERT (review_source) ON public.job_issue_entries TO authenticated;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.job_issue_entries'::regclass AND conname='job_issue_source_shape') THEN
    ALTER TABLE public.job_issue_entries ADD CONSTRAINT job_issue_source_shape CHECK (
      review_source IS NULL OR (jsonb_typeof(review_source)='object'
        AND length(review_source::text)<=4500 AND review_source ? 'kind'
        AND coalesce(review_source->>'kind','') IN ('deed','parcel','permit','tracking','alias','withdraw'))
    );
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS job_issue_sources_by_job ON public.job_issue_entries(job_id,entry_no DESC) WHERE review_source IS NOT NULL;

-- Internal fingerprints, short-lived cursor state and explicitly requested text reuse.
-- The service scopes every lookup to the actual reader and a freshly authorized job.
CREATE TABLE IF NOT EXISTS public.job_review_memory (
  reader_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  job_id uuid NOT NULL REFERENCES public.jobs_ledger(id) ON DELETE CASCADE,
  slot text NOT NULL CHECK (slot IN ('brief','evidence') OR slot ~ '^text-[a-f0-9]{64}$'),
  revision uuid NOT NULL,
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload)='object' AND octet_length(payload::text)<=4194304),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (reader_id,job_id,slot)
);
CREATE INDEX IF NOT EXISTS job_review_memory_job ON public.job_review_memory(job_id);
CREATE INDEX IF NOT EXISTS job_review_memory_expiry ON public.job_review_memory(expires_at);
ALTER TABLE public.job_review_memory ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.job_review_memory FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.job_review_memory TO service_role;
-- No permissive policies or client grants. Expired rows are ignored immediately.
SELECT cron.schedule('purge-job-review-memory','19 * * * *',
  'DELETE FROM public.job_review_memory WHERE expires_at <= now()');

SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
