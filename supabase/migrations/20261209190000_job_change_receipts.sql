SET lock_timeout = '3s';

-- Punch list #494, PR 3: the receipt of a change on a job.
--
-- 1. job_change_receipts: one row for each person a change on a job was for. It holds the words that person was told,
--    when, what became of the push (sent, held for their hours, no device took it, or left out for a paper they still
--    owe the job), and when they pressed I saw it. The sender writes it with the service role, once for a change and a
--    person: a second run of the same change adds nothing and takes no I saw it back.
-- 2. A person reads their own rows, and the office and the estimators read every row, which is the office's line:
--    who was told, and who has seen it. The papers fence the job's thread carries is on this table too, so a row waits
--    unread while its person still owes the job a paper.
-- 3. I saw it is the one write a signed-in person has: seen_at on their own row. A trigger stamps the time and keeps
--    the first press, so nobody sets another time, takes a press back or changes any other word of the row.
--
-- A new table, so nothing changes for any table in use. The four fences are called at the end.

CREATE TABLE IF NOT EXISTS public.job_change_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES public.jobs_ledger(id) ON DELETE CASCADE,
  -- What changed: a change order signed or accepted, a question answered, a day moved.
  change_kind text NOT NULL
    CONSTRAINT job_change_receipts_kind_known CHECK (change_kind IN ('change_order_signed', 'rfi_answered', 'day_moved')),
  -- The id of the record that changed (an estimates row, a gc_rfis row, a schedule move), as text.
  change_id text NOT NULL
    CONSTRAINT job_change_receipts_change_named CHECK (length(btrim(change_id)) > 0),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  -- The words this person was told, as the push said them.
  title text NOT NULL
    CONSTRAINT job_change_receipts_title_said CHECK (length(btrim(title)) > 0),
  body text NOT NULL DEFAULT '',
  told_at timestamptz NOT NULL DEFAULT now(),
  -- What became of the push: sent to a device, held for the person's hours, no device took it, or not sent because
  -- the person still owes the job a paper.
  push text NOT NULL
    CONSTRAINT job_change_receipts_push_known CHECK (push IN ('sent', 'held', 'no_device', 'papers_owed')),
  -- When the person pressed I saw it. Null until then.
  seen_at timestamptz,
  CONSTRAINT job_change_receipts_once_a_person UNIQUE (change_kind, change_id, user_id)
);

COMMENT ON TABLE public.job_change_receipts IS
  'Punch list #494: one row for each person a change on a job was for (a signed change order, an answered question, a moved day). The words they were told, when, what became of the push, and when they pressed I saw it. Written by the sender with the service role, once for a change and a person. A person reads their own rows and stamps seen_at on them; the office and the estimators read every row.';

CREATE INDEX IF NOT EXISTS job_change_receipts_job_idx ON public.job_change_receipts (job_id, told_at DESC);
CREATE INDEX IF NOT EXISTS job_change_receipts_unseen_idx ON public.job_change_receipts (user_id, told_at DESC) WHERE seen_at IS NULL;

-- I saw it is stamped here and stays: a signed-in caller cannot set its time or take it back. The service role, which
-- has no auth.uid(), writes what it is handed.
CREATE OR REPLACE FUNCTION public.job_change_receipts_stamp_seen()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  IF OLD.seen_at IS NOT NULL THEN
    NEW.seen_at := OLD.seen_at;
  ELSIF NEW.seen_at IS NOT NULL THEN
    NEW.seen_at := now();
  END IF;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.job_change_receipts_stamp_seen() IS
  'Punch list #494, internal: stamps I saw it on a job_change_receipts row with the time of the press, and keeps the first press.';

DROP TRIGGER IF EXISTS job_change_receipts_stamp_seen ON public.job_change_receipts;
CREATE TRIGGER job_change_receipts_stamp_seen
  BEFORE UPDATE ON public.job_change_receipts
  FOR EACH ROW EXECUTE FUNCTION public.job_change_receipts_stamp_seen();

ALTER TABLE public.job_change_receipts ENABLE ROW LEVEL SECURITY;

-- A person reads their own rows. The office and the estimators read every row: the office's line.
DROP POLICY IF EXISTS job_change_receipts_select ON public.job_change_receipts;
CREATE POLICY job_change_receipts_select ON public.job_change_receipts FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_office_or_estimator()));

-- I saw it: a person's own row, and the trigger above holds the change to the one stamp.
DROP POLICY IF EXISTS job_change_receipts_saw_it ON public.job_change_receipts;
CREATE POLICY job_change_receipts_saw_it ON public.job_change_receipts FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- Papers before a job opens: the fence the job's thread carries. A row of a job that is shut to its person is not
-- read and not pressed until the paper is signed.
DROP POLICY IF EXISTS job_papers_fence ON public.job_change_receipts;
CREATE POLICY job_papers_fence ON public.job_change_receipts AS RESTRICTIVE FOR ALL TO authenticated
  USING (job_id <> ALL ((SELECT public.jobs_shut_to_me())::uuid[]));

-- A signed-in caller reads, and writes the one stamp. Every other write is the sender's, with the service role.
REVOKE ALL ON public.job_change_receipts FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.job_change_receipts FROM authenticated;
GRANT SELECT ON public.job_change_receipts TO authenticated;
GRANT UPDATE (seen_at) ON public.job_change_receipts TO authenticated;

-- House rules for every CREATE TABLE: the training-mode blocks, the digital-twin fence and the archived seal.
SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
