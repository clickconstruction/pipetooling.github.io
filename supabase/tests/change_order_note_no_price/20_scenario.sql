
-- The note a change order leaves on its job carries no amount (finding 1081, punch list #494). 10_before.sql opened
-- the transaction and stored the old notes, and the migration has just run over them. Held here: the stored notes
-- lost their amounts and nothing else; the press leaves a note with no amount and still moves the job's total; a
-- helper on the job's crew reads the notes and reads no amount among the ones the press wrote. Fixtures are written
-- as postgres; the press runs as an assistant and the read as a helper, under RLS. Everything rolls back. Raises on
-- the first failed assertion; ends with "change_order_note_no_price PASSED".

CREATE SCHEMA nop;
CREATE FUNCTION nop.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION nop.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
-- The press's answer: the last two characters of the job it answers, or "raised: <its exception>".
CREATE FUNCTION nop.apply(p_estimate uuid, p_job uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v uuid;
BEGIN
  BEGIN
    v := public.apply_estimate_to_job(p_estimate, p_job, '[]'::jsonb);
  EXCEPTION WHEN OTHERS THEN
    RETURN 'raised: ' || left(SQLERRM, 80);
  END;
  RETURN 'job ' || right(v::text, 2);
END $$;
-- A paper's number, read as the owner: the press's note names it.
CREATE FUNCTION nop.number_of(p_estimate uuid) RETURNS text LANGUAGE sql SECURITY DEFINER AS $$
  SELECT e.estimate_number::text FROM public.estimates e WHERE e.id = p_estimate
$$;
GRANT USAGE ON SCHEMA nop TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA nop TO anon, authenticated, service_role;

-- ---------- 1. The notes that were stored ----------

SELECT nop.same('the three notes the old function wrote lost their amounts, and the other three are as they were', (
  SELECT string_agg(n.body, ' | ' ORDER BY n.created_at) FROM public.jobs_ledger_thread_notes n
   WHERE n.job_id = '00000000-0000-0000-0000-000001081f01'
), 'Change order #52 applied — Move the cleanout | Change order #53 applied | Estimate #7 applied — Whole house | We applied: $20 of sealant | FYI Change order #52 applied: +$2,450.00 is what the paper said | Change order #9 applied — Swap the vanity');

-- ---------- 2. The press, as the assistant ----------

SELECT nop.as_user('00000000-0000-0000-0000-000001081a03');
SET LOCAL ROLE authenticated;
SELECT nop.same('Put on job takes the change order that says what changed', nop.apply('00000000-0000-0000-0000-000001081e01', '00000000-0000-0000-0000-000001081f01'), 'job 01');
SELECT nop.same('and the one with a title alone', nop.apply('00000000-0000-0000-0000-000001081e02', '00000000-0000-0000-0000-000001081f01'), 'job 01');
SELECT nop.same('and an estimate goes on J2', nop.apply('00000000-0000-0000-0000-000001081e03', '00000000-0000-0000-0000-000001081f02'), 'job 02');
RESET ROLE;

SELECT nop.same('the first note names the paper and what changed, and no amount', (
  SELECT n.body FROM public.jobs_ledger_thread_notes n
   WHERE n.job_id = '00000000-0000-0000-0000-000001081f01' AND n.body LIKE '%floor drain%'
), 'Change order #' || nop.number_of('00000000-0000-0000-0000-000001081e01') || ' applied — Move one floor drain two feet east');
SELECT nop.same('the second names the paper and its title', (
  SELECT n.body FROM public.jobs_ledger_thread_notes n
   WHERE n.job_id = '00000000-0000-0000-0000-000001081f01' AND n.body LIKE '%hose bib%'
), 'Change order #' || nop.number_of('00000000-0000-0000-0000-000001081e02') || ' applied — Add a hose bib');
SELECT nop.same('an estimate with no title leaves the paper''s name alone', (
  SELECT string_agg(n.body, ' | ') FROM public.jobs_ledger_thread_notes n
   WHERE n.job_id = '00000000-0000-0000-0000-000001081f02'
), 'Estimate #' || nop.number_of('00000000-0000-0000-0000-000001081e03') || ' applied');
SELECT nop.same('the press wrote each note as the person who pressed', (
  SELECT count(*)::text FROM public.jobs_ledger_thread_notes n
   WHERE n.job_id IN ('00000000-0000-0000-0000-000001081f01', '00000000-0000-0000-0000-000001081f02')
     AND n.author_user_id = '00000000-0000-0000-0000-000001081a03' AND n.id::text NOT LIKE '%1081d0_'
), '3');
SELECT nop.same('the job''s total still moved by both change orders', (
  SELECT string_agg(j.revenue::text, ' ' ORDER BY j.hcp_number) FROM public.jobs_ledger j
   WHERE j.id IN ('00000000-0000-0000-0000-000001081f01', '00000000-0000-0000-0000-000001081f02')
), '1275.00 1400.00');

-- ---------- 3. What a helper on the crew reads ----------

SELECT nop.as_user('00000000-0000-0000-0000-000001081a09');
SET LOCAL ROLE authenticated;
SELECT nop.same('Hector reads every note of his job', (
  SELECT count(*)::text FROM public.jobs_ledger_thread_notes n WHERE n.job_id = '00000000-0000-0000-0000-000001081f01'
), '8');
SELECT nop.same('and the only dollar signs he reads are the two a person typed', (
  SELECT string_agg(right(n.id::text, 2), ' ' ORDER BY n.created_at) FROM public.jobs_ledger_thread_notes n
   WHERE n.job_id = '00000000-0000-0000-0000-000001081f01' AND n.body LIKE '%$%'
), '04 05');
SELECT nop.same('he reads nothing of a job he is not on', (
  SELECT count(*)::text FROM public.jobs_ledger_thread_notes n WHERE n.job_id = '00000000-0000-0000-0000-000001081f02'
), '0');
RESET ROLE;

DO $$ BEGIN RAISE NOTICE 'change_order_note_no_price PASSED'; END $$;
ROLLBACK;
