SET lock_timeout = '3s';

-- Training mode reaches file storage (finding 536 of 2026-11-29).
--
-- A person flagged users.read_only is in training mode: they read what their role reads and change nothing. The
-- restrictive policies that say so were swept onto every table of the public schema
-- (20260713090000_read_only_training_mode.sql), and that file's head lists what the sweep left out: storage.objects,
-- the table behind every bucket. So a bucket's own write policy had to say NOT is_read_only() each time one was
-- written, and most did not. Read on prod on 2026-11-29: of the 44 policies that let a signed-in role add, replace or
-- remove a file, 6 said it and 38 did not, across 21 buckets, one of them made out of band. The only restrictive
-- policy on storage.objects was archived_fence (20261106120000).
--
-- So a person in training could add a file where their role may, while the row beside it was refused, and could
-- replace or remove a file that a real row points at. A removed file is the worse case: the row stays and opens nothing.
--
-- The mend is the public schema's own, on storage.objects: three restrictive policies, one for each command that
-- writes. A restrictive policy is ANDed with whatever a bucket's own policies allow, so one fence covers every bucket,
-- the ones made out of band and the next one made. Nothing about a bucket has to be remembered.
--
-- What is not touched:
--   * Reads. A training account reads and downloads as before: no policy here is for SELECT, and a signed link is
--     made from a read.
--   * The service role. It passes row security, so every edge function stores and removes files as it did.
--   * Nobody signed in. is_read_only() is false without a sign-in, and the fence is for the authenticated role.
--   * The two writes training mode lets through, a clock punch and a note to the dev. Neither stores a file.
--
-- The names are the public schema's (read_only_users_cannot_insert, _update, _delete), so one search finds every
-- place the rule stands. Idempotent: each name is dropped before it is made. No table is made.

DROP POLICY IF EXISTS read_only_users_cannot_insert ON storage.objects;
CREATE POLICY read_only_users_cannot_insert ON storage.objects
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK ((SELECT NOT public.is_read_only()));

DROP POLICY IF EXISTS read_only_users_cannot_update ON storage.objects;
CREATE POLICY read_only_users_cannot_update ON storage.objects
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING ((SELECT NOT public.is_read_only()))
  WITH CHECK ((SELECT NOT public.is_read_only()));

DROP POLICY IF EXISTS read_only_users_cannot_delete ON storage.objects;
CREATE POLICY read_only_users_cannot_delete ON storage.objects
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING ((SELECT NOT public.is_read_only()));
