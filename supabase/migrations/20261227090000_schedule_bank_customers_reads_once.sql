-- v2.9915 — The schedule, the bank lines and customers: who is reading is worked out once per read.
--
-- The third file of the runtime hunt of 2026-12-26, after 20261227011500_job_reads_once (jobs) and
-- 20261227063000_on_site_reads_once (boxes and materials). The same cause on three more tables: a read policy that
-- calls a role helper bare runs it again for every row, and each run looks the caller up in `users`. Read on prod
-- under each role's own policies (2026-12-27): `job_schedule_blocks`, 2,700 rows, took 304 ms for a dev and 603 to
-- 646 ms for everyone else; `mercury_transactions`, 15,489 rows, 214 ms for a dev and 408 to 426 ms for everyone
-- else, the people who may read none of it included; `customers`, 528 rows, 61 to 272 ms.
--
--   1. Six read policies call `is_office_staff()`, `is_dev()` and `is_assistant()` inside a scalar subquery, so
--      the planner runs each once per statement. Every one of the three is STABLE and reads only who the caller
--      is, so once per statement gives the answer once per row gave.
--   2. A new function, `customers_on_my_schedule()`, answers `user_has_schedule_block_for_customer(customer)` for
--      every customer at once, with the rights and the grants that function has. The crew's read policy on
--      `customers` asks whether the row's id is in that set. That test ran on every customer for a caller the other
--      three policies turn away, which is a helper or a subcontractor.
--
-- Each policy's wording is read back from the database and only those calls are replaced in it, so nothing else in
-- a policy can change, and a policy already reworded is passed over. Who reads what does not change, for anyone:
-- docs/migrations/20261227090000_schedule_bank_customers_reads_once.md has the checks run on prod, read-only, for
-- each of the 93 people. No write policy, no restrictive policy, no grant on a table and no column changes. No
-- function reads one of these three tables per row as its caller, which is what 20261227011500 overlooked on
-- `jobs_ledger`: that was looked for before this file was written.
SET lock_timeout = '3s';

-- 1) user_has_schedule_block_for_customer(customer), for every customer at once ---------------------------------

-- Every customer with a job the caller is on the schedule of, on any day. It runs as its owner with
-- search_path = public, as user_has_schedule_block_for_customer does, and is granted to the roles that function is
-- granted to. Keep the two in step: a change to one is a change to both.
CREATE OR REPLACE FUNCTION public.customers_on_my_schedule()
RETURNS uuid[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  WITH me AS (SELECT auth.uid() AS id)
  SELECT CASE
    WHEN (SELECT id FROM me) IS NULL THEN '{}'::uuid[]
    ELSE coalesce((
      SELECT array_agg(DISTINCT jl.customer_id)
      FROM public.job_schedule_blocks jsb
      JOIN public.jobs_ledger jl ON jl.id = jsb.job_id
      WHERE jsb.assignee_user_id = (SELECT id FROM me) AND jl.customer_id IS NOT NULL
    ), '{}'::uuid[])
  END;
$$;

COMMENT ON FUNCTION public.customers_on_my_schedule() IS
  'Every customer user_has_schedule_block_for_customer(customer) says yes to, as one array, so a read policy asks once per statement: id = ANY ((SELECT customers_on_my_schedule())::uuid[]). Keep the two in step: a change to one is a change to both.';

REVOKE EXECUTE ON FUNCTION public.customers_on_my_schedule() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customers_on_my_schedule() TO authenticated, service_role;

-- 2) The seven read policies ------------------------------------------------------------------------------------

-- A call already inside a subquery reads back as "( SELECT is_dev() AS is_dev)" and is left as it is: only a call
-- that does not follow "SELECT " is wrapped. A policy that does not exist, or has nothing left to wrap, is passed
-- over, so a second run changes nothing.
DO $do$
DECLARE
  r record;
  was text;
  now_reads text;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('job_schedule_blocks',  'job_schedule_blocks_select'),
      ('mercury_transactions', 'mercury_transactions assistant select'),
      ('mercury_transactions', 'mercury_transactions dev select'),
      ('customers',            'Field crew see customers on their schedule'),
      ('customers',            'Masters see own customers'),
      ('customers',            'Owners see all customers'),
      -- A policy's name holds 63 characters, and this one stops there.
      ('customers',            'Users can see their own customers or customers from masters who')
    ) AS t(tbl, pol)
  LOOP
    SELECT pg_get_expr(p.polqual, p.polrelid) INTO was
    FROM pg_policy p
    WHERE p.polrelid = to_regclass('public.' || quote_ident(r.tbl)) AND p.polname = r.pol AND p.polcmd = 'r';
    CONTINUE WHEN was IS NULL;
    -- The schema is written or left out by the search path of whoever reads the wording back. It is taken off
    -- first, so the test for "SELECT " just before a call sees the same text either way.
    now_reads := regexp_replace(was, '\mpublic\.(is_office_staff|is_dev|is_assistant|user_has_schedule_block_for_customer)\(', '\1(', 'g');
    now_reads := regexp_replace(now_reads, '(?<!SELECT )\m(is_office_staff|is_dev|is_assistant)\(\)', '(SELECT public.\1())', 'g');
    now_reads := regexp_replace(now_reads, '\muser_has_schedule_block_for_customer\(id\)', '(id = ANY ((SELECT public.customers_on_my_schedule())::uuid[]))', 'g');
    CONTINUE WHEN now_reads = was;
    EXECUTE format('ALTER POLICY %I ON public.%I USING (%s)', r.pol, r.tbl, now_reads);
  END LOOP;
END $do$;
