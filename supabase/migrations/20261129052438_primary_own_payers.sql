SET lock_timeout = '3s';

-- v2.8859 — A primary reads who pays when for the payers of their own jobs alone (punch list #400, the rule over
-- payers; docs/migrations/20261129052438_primary_own_payers.md).
--
-- The train of 2026-11-19 held a primary to their own jobs at about fifty doors and left four reads open, since the
-- Bill tab of a primary's own job draws from them: get_billed_customer_pay_speeds, list_job_promised_pay_dates,
-- can_read_payment_promises() with the reads behind it, and list_ar_returned_check_payers. Each answered a primary
-- for every payer in the company. The owner's call was answered on 2026-11-25: "Own jobs payers only".
--
-- The rule, written once here: a primary's own jobs are the ones is_job_people says yes to (the account manager,
-- the bid's estimator or account manager, the author of the accepted estimate), which is what the per-job money
-- reads already ask. Their own payers are the customer and the GC of those jobs. A primary reads who pays when for
-- those payers: on their own jobs, and on any other job the same payer pays for.
--
--   1. Four helpers hold the rule: primary_own_payer_ids(), primary_payer_job_ids(), primary_reads_payer(uuid) and
--      primary_reads_invoice_payer(uuid). Each answers for the caller alone and nothing to anyone who is not a primary.
--   2. can_read_payment_promises() loses the role. It is the whole-company gate.
--   3-4. list_job_payment_promises() and list_payment_promise_records() let a primary in and hold their rows.
--   5. get_billed_customer_pay_speeds(): the three maps keyed by a payer hold a primary's own payers.
--   6. list_job_promised_pay_dates(): the dates on the jobs of those payers.
--   7. list_ar_returned_check_payers(integer): the checks that came back on those jobs.
--   8. The read policies of payer_pay_calendars, invoice_payer_acceptances and invoice_due_days, which asked the
--      gate alone, take the rule beside it.
--
-- Dev, master, assistant and controller read as before at every door, and so does the service role. No name,
-- argument or returned shape changes, so the client is safe on either side of this push and nothing is deployed.
-- No table is made, so there is no fence to call. Every statement is safe to run twice.
--
-- Each function below is its newest definition in this repo's migrations, cut whole by a script and changed by named
-- replacements. No copy of the schema could be stood up where this was written, so step 0 asks the database itself.

-- ---------- 0. The guard: each body this file replaces is the one it was written from ----------

-- md5 of prosrc, the text between the function's dollar quotes, before and after this file. A body that is neither
-- stops the push with nothing changed: someone changed that function since, and this file would undo it.
DO $guard$
DECLARE
  r record;
  v_now text;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('public.can_read_payment_promises()', 'cfc43056325386d05584e7b50f10ed85', '0389aea8d4786c41bd69275d0aa3c9f1'),
      ('public.list_job_payment_promises()', '70c2a83ea27bdb3f544cdf9b2d289e74', 'cd5013cf244956d417d0b658a04d76fa'),
      ('public.list_payment_promise_records()', '7285d81db53f2742bf3f6b08f19b9bff', '5c85a2dbea02d60d935c5bea586b3173'),
      ('public.get_billed_customer_pay_speeds()', '1c1010aba28619988576cb023aaec1c6', '55f5cc700c00065c5594abc404065168'),
      ('public.list_job_promised_pay_dates()', '62c4c933b2ed25819d097a56b133c516', 'd29c0719fed8cb68c339d01052479bc7'),
      ('public.list_ar_returned_check_payers(integer)', '0ddc579c0600346b8e7b179bb1e9ae63', 'c205aa052b9aff9e560b82ce2e51efe3')
    ) AS t(fn, before_md5, after_md5)
  LOOP
    SELECT md5(p.prosrc) INTO v_now FROM pg_proc p WHERE p.oid = r.fn::regprocedure;
    IF v_now IS DISTINCT FROM r.before_md5 AND v_now IS DISTINCT FROM r.after_md5 THEN
      RAISE EXCEPTION 'primary_own_payers: % is not the body this file was written from (md5 % here). Nothing was changed. Read docs/migrations/20261129052438_primary_own_payers.md.', r.fn, v_now;
    END IF;
  END LOOP;
END
$guard$;

-- ---------- 1. The rule over payers ----------

-- The payers of the caller's own jobs: the customer and the GC of every job is_job_people says yes to. Empty for
-- anyone who is not a primary, before a job is read. A definer: jobs_ledger is read past the caller's own policies,
-- and the answer is about the caller alone.
CREATE OR REPLACE FUNCTION public.primary_own_payer_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH mine AS MATERIALIZED (
    SELECT j.customer_id, j.gc_customer_id
    FROM public.jobs_ledger j
    WHERE (SELECT public.is_primary())
      AND public.is_job_people(j.id)
  )
  SELECT m.customer_id FROM mine m WHERE m.customer_id IS NOT NULL
  UNION
  SELECT m.gc_customer_id FROM mine m WHERE m.gc_customer_id IS NOT NULL
$$;

COMMENT ON FUNCTION public.primary_own_payer_ids() IS
  'Punch list #400, the rule over payers (v2.8859): the customer and the GC of every job the calling primary is one of the job''s people on (is_job_people). Empty for anyone who is not a primary. The pay speeds and the promise reads hold a primary to these payers.';

REVOKE EXECUTE ON FUNCTION public.primary_own_payer_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.primary_own_payer_ids() TO authenticated, service_role;

-- The jobs a primary reads who pays when on: their own, and every job one of their own jobs' payers pays for. A
-- primary's own job with no customer on it is among them. Empty for anyone who is not a primary.
CREATE OR REPLACE FUNCTION public.primary_payer_job_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH mine AS MATERIALIZED (
    SELECT j.id, j.customer_id, j.gc_customer_id
    FROM public.jobs_ledger j
    WHERE (SELECT public.is_primary())
      AND public.is_job_people(j.id)
  ),
  payers AS MATERIALIZED (
    SELECT m.customer_id AS payer_id FROM mine m WHERE m.customer_id IS NOT NULL
    UNION
    SELECT m.gc_customer_id FROM mine m WHERE m.gc_customer_id IS NOT NULL
  )
  SELECT m.id FROM mine m
  UNION
  SELECT j.id
  FROM public.jobs_ledger j
  WHERE (SELECT public.is_primary())
    AND (j.customer_id IN (SELECT y.payer_id FROM payers y) OR j.gc_customer_id IN (SELECT y.payer_id FROM payers y))
$$;

COMMENT ON FUNCTION public.primary_payer_job_ids() IS
  'Punch list #400, the rule over payers (v2.8859): the calling primary''s own jobs (is_job_people) and every job that one of those jobs'' payers pays for. Empty for anyone who is not a primary. The promised dates, the promises and the returned-check payers hold a primary to these jobs.';

REVOKE EXECUTE ON FUNCTION public.primary_payer_job_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.primary_payer_job_ids() TO authenticated, service_role;

-- One payer, for a row policy: is the caller a primary with a job of their own that this customer pays for? It
-- reads that payer's jobs alone and stops at the first one, so a policy can ask it row by row.
CREATE OR REPLACE FUNCTION public.primary_reads_payer(p_payer_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_payer_id IS NOT NULL
     AND (SELECT public.is_primary())
     AND EXISTS (
       SELECT 1
       FROM public.jobs_ledger j
       WHERE (j.customer_id = p_payer_id OR j.gc_customer_id = p_payer_id)
         AND public.is_job_people(j.id)
     )
$$;

COMMENT ON FUNCTION public.primary_reads_payer(uuid) IS
  'Punch list #400, the rule over payers (v2.8859): true when the caller is a primary and this customer is the customer or the GC of a job they are one of the job''s people on (is_job_people). False for anyone who is not a primary. The read policy of payer_pay_calendars asks it.';

REVOKE EXECUTE ON FUNCTION public.primary_reads_payer(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.primary_reads_payer(uuid) TO authenticated, service_role;

-- One bill, for a row policy: the bill's job is the caller's own, or one of their own jobs' payers pays for it.
CREATE OR REPLACE FUNCTION public.primary_reads_invoice_payer(p_invoice_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (SELECT public.is_primary())
     AND EXISTS (
       SELECT 1
       FROM public.jobs_ledger_invoices i
       JOIN public.jobs_ledger j ON j.id = i.job_id
       WHERE i.id = p_invoice_id
         AND (
           public.is_job_people(j.id)
           OR public.primary_reads_payer(j.customer_id)
           OR public.primary_reads_payer(j.gc_customer_id)
         )
     )
$$;

COMMENT ON FUNCTION public.primary_reads_invoice_payer(uuid) IS
  'Punch list #400, the rule over payers (v2.8859): true when the caller is a primary and this bill is on a job of their own (is_job_people) or on a job one of their own jobs'' payers pays for. False for anyone who is not a primary. The read policies of invoice_payer_acceptances and invoice_due_days ask it.';

REVOKE EXECUTE ON FUNCTION public.primary_reads_invoice_payer(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.primary_reads_invoice_payer(uuid) TO authenticated, service_role;

-- ---------- 2. can_read_payment_promises(): the role comes out of the whole-company gate ----------

-- Its newest definition (20261009235900) with ONE change: 'primary' leaves the role list. Every reader behind it is
-- restated below with the rule over payers, or already falls through to is_job_people (list_job_payment_promises_for
-- and list_paid_claims), so a primary keeps the promises and claims on their own jobs.
CREATE OR REPLACE FUNCTION public.can_read_payment_promises()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT public.is_dev()
      OR public.is_assistant()
      OR EXISTS (
           SELECT 1 FROM public.users u
           WHERE u.id = (SELECT auth.uid()) AND u.role IN ('master_technician', 'controller')
         );
$function$;

-- ---------- 3. list_job_payment_promises(): every live promise, or a primary's own payers' ----------

-- Its newest definition (20261019080000) with TWO changes: the gate lets a primary in, and a caller the whole-company
-- gate does not name reads a promise only on a job of their own jobs' payers, or filed under one of those payers.
CREATE OR REPLACE FUNCTION public.list_job_payment_promises()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
SELECT CASE WHEN NOT (public.can_read_payment_promises() OR public.is_primary()) THEN NULL ELSE
  COALESCE(
    (SELECT jsonb_agg(
              jsonb_build_object(
                'id', e.id,
                'jobId', e.job_id,
                'customerId', e.customer_id,
                'promisedYmd', to_char(e.promised_date, 'YYYY-MM-DD'),
                'saidBy', e.said_by,
                'heardByName', CASE WHEN e.heard_by IS NULL THEN NULL ELSE COALESCE(NULLIF(trim(u.name), ''), 'office') END,
                'channel', e.channel,
                'source', e.source,
                'note', e.note,
                'createdAt', e.created_at
              ) ORDER BY e.created_at DESC)
       FROM public.job_payment_promises e
       LEFT JOIN public.users u ON u.id = e.heard_by
       WHERE e.voided_at IS NULL AND e.kind = 'promise'
         AND ((SELECT public.can_read_payment_promises())
              OR e.job_id IN (SELECT pj FROM public.primary_payer_job_ids() pj)
              OR e.customer_id IN (SELECT po FROM public.primary_own_payer_ids() po))),
    '[]'::jsonb
  )
END;
$$;

-- ---------- 4. list_payment_promise_records(): the same rows ----------

-- Its newest definition (20261019080000) with the same TWO changes.
CREATE OR REPLACE FUNCTION public.list_payment_promise_records()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
SELECT CASE WHEN NOT (public.can_read_payment_promises() OR public.is_primary()) THEN NULL ELSE
  COALESCE(
    (SELECT jsonb_agg(
              jsonb_build_object(
                'id', e.id,
                'jobId', e.job_id,
                'customerId', e.customer_id,
                'promisedYmd', to_char(e.promised_date, 'YYYY-MM-DD'),
                'createdAt', e.created_at,
                'source', e.source,
                'billedTotal', COALESCE((
                  SELECT SUM(i.amount) FROM public.jobs_ledger_invoices i
                  WHERE i.job_id = e.job_id
                    AND i.status IN ('billed', 'paid')
                    AND COALESCE(i.billed_at, i.created_at) <= e.created_at
                ), 0),
                'payments', COALESCE((
                  SELECT jsonb_agg(jsonb_build_object('paidOn', to_char(p.paid_on, 'YYYY-MM-DD'), 'amount', p.amount) ORDER BY p.paid_on)
                  FROM public.jobs_ledger_payments p
                  WHERE p.job_id = e.job_id AND p.paid_on IS NOT NULL
                ), '[]'::jsonb)
              ) ORDER BY e.created_at)
       FROM public.job_payment_promises e
       WHERE e.voided_at IS NULL AND e.kind = 'promise'
         AND ((SELECT public.can_read_payment_promises())
              OR e.job_id IN (SELECT pj FROM public.primary_payer_job_ids() pj)
              OR e.customer_id IN (SELECT po FROM public.primary_own_payer_ids() po))),
    '[]'::jsonb
  )
END;
$$;

-- ---------- 5. get_billed_customer_pay_speeds(): the maps keyed by a payer ----------

-- Its newest definition (20261026121000) with FOUR changes: two CTEs (who, own) and one WHERE on each of the three
-- maps keyed by a payer: customers, customerTypes and receipts. The company's median, the two segments and the data
-- quality counts name no payer and stay whole: a bill whose payer has no history is dated from them.
CREATE OR REPLACE FUNCTION public.get_billed_customer_pay_speeds()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
WITH gate AS (
  SELECT public.is_dev()
      OR public.is_assistant()
      OR EXISTS (
           SELECT 1 FROM public.users u
           WHERE u.id = (SELECT auth.uid())
             AND u.role IN ('master_technician', 'controller', 'primary')
         )
      OR (auth.role() = 'service_role' AND auth.uid() IS NULL)
      AS ok
),
who AS (
  SELECT (SELECT public.is_primary()) AS scoped
),
own AS MATERIALIZED (
  SELECT po AS payer_id FROM public.primary_own_payer_ids() po
),
samples AS (
  SELECT * FROM public.pay_speed_samples()
),
quarantined AS (
  SELECT count(*)::int AS n
  FROM public.jobs_ledger_payments p
  JOIN public.jobs_ledger_invoices i ON i.id = p.invoice_id
  JOIN public.jobs_ledger j ON j.id = i.job_id
  WHERE p.invoice_id IS NOT NULL
    AND p.paid_on IS NOT NULL
    AND COALESCE((i.billed_at AT TIME ZONE 'America/Chicago')::date, i.estimated_bill_date) IS NOT NULL
    AND (j.customer_id IS NOT NULL OR j.gc_customer_id IS NOT NULL)
    AND p.paid_on >= (public.app_today() - INTERVAL '12 months')::date
    AND p.paid_on >= (SELECT COALESCE((SELECT NULLIF(value_text, '')::date FROM public.app_settings WHERE key = 'pay_speed_no_count_date_v1'), DATE '0001-01-01'))
    AND NOT EXISTS (SELECT 1 FROM public.pay_speed_exclusions x WHERE x.payment_id = p.id)
    AND (
      p.paid_on <= COALESCE((i.billed_at AT TIME ZONE 'America/Chicago')::date, i.estimated_bill_date)
      AND p.payment_type ILIKE 'hcp%'
      AND COALESCE(p.note, '') NOT LIKE '%hcp-paydate-corrected%'
      AND COALESCE(p.note, '') NOT LIKE '%hcp-payments-split%'
    )
),
quality AS (
  SELECT
    (SELECT count(*)::int FROM public.jobs_ledger_payments p
      WHERE p.paid_on IS NOT NULL
        AND p.paid_on >= (public.app_today() - INTERVAL '12 months')::date
    AND p.paid_on >= (SELECT COALESCE((SELECT NULLIF(value_text, '')::date FROM public.app_settings WHERE key = 'pay_speed_no_count_date_v1'), DATE '0001-01-01'))) AS payments_12mo,
    (SELECT count(*)::int FROM samples) AS measurable,
    (SELECT count(*)::int FROM public.jobs_ledger_payments p
      WHERE p.invoice_id IS NULL
        AND p.paid_on IS NOT NULL
        AND p.paid_on >= (public.app_today() - INTERVAL '12 months')::date
    AND p.paid_on >= (SELECT COALESCE((SELECT NULLIF(value_text, '')::date FROM public.app_settings WHERE key = 'pay_speed_no_count_date_v1'), DATE '0001-01-01'))
        AND NOT EXISTS (SELECT 1 FROM public.pay_speed_exclusions x WHERE x.payment_id = p.id)) AS unlinked,
    (SELECT count(*)::int FROM public.jobs_ledger_invoices i
      WHERE i.status IN ('billed', 'paid')
        AND i.billed_at IS NULL
        AND i.estimated_bill_date IS NULL) AS undated_invoices,
    (SELECT n FROM quarantined) AS quarantined,
    (SELECT count(*)::int FROM public.jobs_ledger_payments p
      JOIN public.pay_speed_exclusions x ON x.payment_id = p.id
      WHERE p.paid_on IS NOT NULL
        AND p.paid_on >= (public.app_today() - INTERVAL '12 months')::date
    AND p.paid_on >= (SELECT COALESCE((SELECT NULLIF(value_text, '')::date FROM public.app_settings WHERE key = 'pay_speed_no_count_date_v1'), DATE '0001-01-01'))) AS excluded
),
per_customer AS (
  SELECT
    payer_id AS customer_id,
    round(percentile_cont(0.5) WITHIN GROUP (ORDER BY gap_days))::int AS median_days,
    count(*)::int AS n
  FROM samples
  WHERE payer_id IS NOT NULL
  GROUP BY payer_id
),
company AS (
  SELECT
    round(percentile_cont(0.5) WITHIN GROUP (ORDER BY gap_days))::int AS median_days,
    count(*)::int AS n
  FROM samples
),
segments AS (
  SELECT
    c.customer_type AS seg,
    round(percentile_cont(0.5) WITHIN GROUP (ORDER BY s.gap_days))::int AS median_days,
    count(*)::int AS n
  FROM samples s
  JOIN public.customers c ON c.id = s.payer_id
  WHERE c.customer_type IN ('residential', 'commercial')
  GROUP BY c.customer_type
),
typed_customers AS (
  SELECT id, customer_type
  FROM public.customers
  WHERE customer_type IN ('residential', 'commercial')
),
recent_samples AS (
  SELECT
    payer_id AS customer_id,
    job_id,
    job_name,
    job_address,
    billed_on,
    paid_on,
    gap_days,
    row_number() OVER (
      PARTITION BY payer_id
      ORDER BY paid_on DESC, billed_on DESC
    ) AS rn
  FROM samples
  WHERE payer_id IS NOT NULL
),
receipts AS (
  SELECT
    customer_id,
    jsonb_agg(
      jsonb_build_object(
        'billedYmd', to_char(billed_on, 'YYYY-MM-DD'),
        'paidYmd', to_char(paid_on, 'YYYY-MM-DD'),
        'gapDays', gap_days,
        'jobId', job_id,
        'jobName', job_name,
        'address', job_address
      )
      ORDER BY paid_on DESC, billed_on DESC
    ) AS arr
  FROM recent_samples
  WHERE rn <= 12
  GROUP BY customer_id
)
SELECT CASE WHEN NOT (SELECT ok FROM gate) THEN NULL ELSE
  jsonb_build_object(
    'company',
    (SELECT CASE WHEN n > 0
              THEN jsonb_build_object('medianDays', median_days, 'samples', n)
              ELSE NULL END
       FROM company),
    'customers',
    COALESCE(
      (SELECT jsonb_object_agg(
                customer_id::text,
                jsonb_build_object('medianDays', median_days, 'samples', n))
         FROM per_customer
        WHERE NOT (SELECT scoped FROM who) OR customer_id IN (SELECT payer_id FROM own)),
      '{}'::jsonb
    ),
    'segments',
    jsonb_build_object(
      'residential',
      (SELECT jsonb_build_object('medianDays', median_days, 'samples', n)
         FROM segments WHERE seg = 'residential'),
      'commercial',
      (SELECT jsonb_build_object('medianDays', median_days, 'samples', n)
         FROM segments WHERE seg = 'commercial')
    ),
    'customerTypes',
    COALESCE(
      (SELECT jsonb_object_agg(id::text, customer_type) FROM typed_customers
        WHERE NOT (SELECT scoped FROM who) OR id IN (SELECT payer_id FROM own)),
      '{}'::jsonb
    ),
    'receipts',
    COALESCE(
      (SELECT jsonb_object_agg(customer_id::text, arr) FROM receipts
        WHERE NOT (SELECT scoped FROM who) OR customer_id IN (SELECT payer_id FROM own)),
      '{}'::jsonb
    ),
    'quality',
    (SELECT jsonb_build_object(
       'payments12mo', payments_12mo,
       'measurable', measurable,
       'unlinked', unlinked,
       'undatedInvoices', undated_invoices,
       'quarantined', quarantined,
       'excluded', excluded
     ) FROM quality)
  )
END;
$function$;

-- ---------- 6. list_job_promised_pay_dates(): the dates on a primary's own payers' jobs ----------

-- Its newest definition (20261026121000) with ONE change: the WHERE.
CREATE OR REPLACE FUNCTION public.list_job_promised_pay_dates()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
WITH gate AS (
  SELECT public.is_dev()
      OR public.is_assistant()
      OR EXISTS (
           SELECT 1 FROM public.users u
           WHERE u.id = (SELECT auth.uid())
             AND u.role IN ('master_technician', 'primary')
         )
      OR (auth.role() = 'service_role' AND auth.uid() IS NULL)
      AS ok
)
SELECT CASE WHEN NOT (SELECT ok FROM gate) THEN NULL ELSE
  COALESCE(
    (SELECT jsonb_object_agg(
              p.job_id::text,
              jsonb_build_object(
                'promisedYmd', to_char(p.promised_date, 'YYYY-MM-DD'),
                'markedByName', CASE
                  WHEN p.marked_by IS NULL AND ev.source = 'customer' THEN 'customer'
                  ELSE COALESCE(NULLIF(trim(u.name), ''), 'office')
                END,
                'source', CASE WHEN p.marked_by IS NULL AND ev.source = 'customer' THEN 'customer' ELSE 'office' END,
                'markedAt', p.marked_at
              ))
       FROM public.job_promised_pay_dates p
       LEFT JOIN public.users u ON u.id = p.marked_by
       LEFT JOIN LATERAL (
         SELECT e.source
         FROM public.job_payment_promises e
         WHERE e.job_id = p.job_id AND e.promised_date = p.promised_date AND e.voided_at IS NULL
         ORDER BY e.created_at DESC
         LIMIT 1
       ) ev ON true
       WHERE NOT (SELECT public.is_primary())
          OR p.job_id IN (SELECT pj FROM public.primary_payer_job_ids() pj)),
    '{}'::jsonb
  )
END;
$$;

-- ---------- 7. list_ar_returned_check_payers(integer): the checks that came back on those jobs ----------

-- Its newest definition (20261002001000) with ONE change: the WHERE on its last SELECT.
CREATE OR REPLACE FUNCTION public.list_ar_returned_check_payers(p_since_days integer DEFAULT 365)
 RETURNS TABLE(
   mercury_transaction_id uuid,
   came_back_at timestamptz,
   job_id uuid,
   job_customer_id uuid,
   job_gc_customer_id uuid,
   job_bill_to_party text,
   invoice_bill_to_party text,
   invoice_bill_to_email text
 )
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'list_ar_returned_check_payers: not authenticated';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.id = auth.uid()
      AND u.role IN ('dev', 'master_technician', 'assistant', 'controller', 'primary')
  ) THEN
    RAISE EXCEPTION 'list_ar_returned_check_payers: not authorized';
  END IF;

  RETURN QUERY
  WITH cases AS (
    SELECT r.mercury_transaction_id AS tx_id, r.replaced_by_mercury_transaction_id AS replaced_by,
           coalesce(public._ar_try_timestamptz(t.raw->>'failedAt'), r.opened_at, r.updated_at) AS came_back_at,
           t.amount, t.raw, t.created_at, r.source
    FROM public.mercury_transaction_ar_returned r
    JOIN public.mercury_transactions t ON t.id = r.mercury_transaction_id
    WHERE r.returned
      AND coalesce(r.source, '') IN ('bank', 'rejected')
      AND coalesce(public._ar_try_timestamptz(t.raw->>'failedAt'), r.opened_at, r.updated_at) > now() - make_interval(days => greatest(1, least(coalesce(p_since_days, 365), 3650)))
  ), touched AS (
    SELECT c.tx_id, c.came_back_at, p.job_id, p.invoice_id
    FROM cases c
    JOIN public.jobs_ledger_payments p ON p.mercury_transaction_id = c.tx_id
    UNION
    SELECT c.tx_id, c.came_back_at, (a.row_data->>'job_id')::uuid, (a.row_data->>'invoice_id')::uuid
    FROM cases c
    JOIN public.deleted_records_archive a
      ON a.table_name = 'jobs_ledger_payments' AND a.restored_at IS NULL
     AND (a.row_data->>'mercury_transaction_id') = c.tx_id::text
    UNION
    -- The new check that replaced it pays the same customer (Poolcorp, Dudley: never left on a job).
    SELECT c.tx_id, c.came_back_at, p.job_id, p.invoice_id
    FROM cases c
    JOIN public.jobs_ledger_payments p ON p.mercury_transaction_id = c.replaced_by
    WHERE c.replaced_by IS NOT NULL
    UNION
    SELECT c.tx_id, c.came_back_at, rp.job_id, rp.invoice_id
    FROM cases c
    CROSS JOIN LATERAL (
      SELECT p.job_id, p.invoice_id
      FROM public.jobs_ledger_payments p
      WHERE p.mercury_transaction_id IS NULL
        AND p.amount > 0
        AND abs(p.amount - c.amount) < 0.005
        AND p.paid_on BETWEEN (coalesce(public._ar_try_timestamptz(c.raw->>'failedAt'), c.created_at) AT TIME ZONE 'America/Chicago')::date - CASE WHEN c.source = 'rejected' THEN 3 ELSE 14 END
                          AND (coalesce(public._ar_try_timestamptz(c.raw->>'failedAt'), c.created_at) AT TIME ZONE 'America/Chicago')::date + 10
      ORDER BY p.paid_on, p.id
      LIMIT 1
    ) rp
    WHERE NOT EXISTS (SELECT 1 FROM public.jobs_ledger_payments lp WHERE lp.mercury_transaction_id = c.tx_id)
      AND NOT EXISTS (
        SELECT 1 FROM public.deleted_records_archive a2
        WHERE a2.table_name = 'jobs_ledger_payments' AND a2.restored_at IS NULL
          AND (a2.row_data->>'mercury_transaction_id') = c.tx_id::text
      )
  )
  SELECT tc.tx_id, tc.came_back_at, j.id, j.customer_id, j.gc_customer_id, j.bill_to_party, i.bill_to_party, i.bill_to_email
  FROM touched tc
  JOIN public.jobs_ledger j ON j.id = tc.job_id
  LEFT JOIN public.jobs_ledger_invoices i ON i.id = tc.invoice_id
  WHERE NOT (SELECT public.is_primary())
     OR j.id IN (SELECT pj FROM public.primary_payer_job_ids() pj)
  ORDER BY tc.came_back_at DESC, tc.tx_id, j.id;
END;
$function$;

-- ---------- 8. The three tables that asked the gate alone ----------

-- A payer's pay calendar, the day a payer accepted a bill and a bill's own due day were read by whoever the gate
-- named. With the role out of the gate a primary would read none, their own job's among them, so each policy takes
-- the rule beside the gate. The gate is asked once a statement; the rule is asked for a row only when the gate says
-- no. Writes are not touched: they go through functions behind can_write_payment_promises().
DROP POLICY IF EXISTS payer_pay_calendars_select_billed_money ON public.payer_pay_calendars;
CREATE POLICY payer_pay_calendars_select_billed_money ON public.payer_pay_calendars
  FOR SELECT TO authenticated
  USING ((SELECT public.can_read_payment_promises()) OR public.primary_reads_payer(payer_customer_id));

DROP POLICY IF EXISTS invoice_payer_acceptances_select_billed_money ON public.invoice_payer_acceptances;
CREATE POLICY invoice_payer_acceptances_select_billed_money ON public.invoice_payer_acceptances
  FOR SELECT TO authenticated
  USING ((SELECT public.can_read_payment_promises()) OR public.primary_reads_invoice_payer(invoice_id));

DROP POLICY IF EXISTS invoice_due_days_select_billed_money ON public.invoice_due_days;
CREATE POLICY invoice_due_days_select_billed_money ON public.invoice_due_days
  FOR SELECT TO authenticated
  USING ((SELECT public.can_read_payment_promises()) OR public.primary_reads_invoice_payer(invoice_id));

-- ---------- 9. The comments say who reads now ----------

COMMENT ON FUNCTION public.can_read_payment_promises() IS
  'The whole-company gate on who pays when: dev, master_technician and the assistant-like roles (assistant, controller). Since v2.8859 (punch list #400) a primary is not named: they read the payers of their own jobs through primary_own_payer_ids() and primary_payer_job_ids(), which each reader behind this gate asks.';

COMMENT ON FUNCTION public.list_job_payment_promises() IS
  'All live (non-voided) payment promises, newest first; a paid claim (kind paid_claim) is not among them. Whole for dev/master/assistant-like. Since v2.8859 a primary reads the promises on their own jobs and on the jobs of their own jobs'' payers (punch list #400). NULL for anyone else.';

COMMENT ON FUNCTION public.list_payment_promise_records() IS
  'Per live promise (kind promise; a paid claim is no promise to keep): what was billed on the job at promise time and the job''s payment dates/amounts, the inputs for the client''s kept/late/broken read. Whole for dev/master/assistant-like. Since v2.8859 a primary reads the records on their own jobs and on the jobs of their own jobs'' payers (punch list #400). NULL for anyone else.';
