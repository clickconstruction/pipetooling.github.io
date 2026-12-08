SET lock_timeout = '3s';

-- v2.9561 — A job takes more than one change order (punch list #491, call K1; docs/migrations/20261208214500_change_orders_many_on_a_job.md).
--
-- estimates_job_ledger_id_unique (the baseline) held a job to ONE estimates row by job_ledger_id. A change order is
-- an estimates row too, so a second change order could not go on a job, and a job made from an estimate could not
-- take its first: apply_estimate_to_job answered "duplicate key value violates unique constraint". The owner's call
-- (2026-12-08): lift the rule for change orders alone.
--
--   1. Two indexes in, one out. A job still holds one estimate that is not a change order
--      (estimates_job_one_estimate, unique). Change orders are held to no count. A plain index
--      (idx_estimates_job_ledger_id) keeps the reads by job that the old unique index served.
--   2. The combine (migrate_job_ledger_costs_and_delete) restated from its newest body
--      (20261129053604_combine_carries_in_kind.sql), with one block changed. It unlinked EVERY estimates row on the
--      source job when both jobs held one, which would send a change order that is on the job back to Signed. Now
--      the source's change orders always move to the kept job, a change order written for the source and not on it
--      yet is the kept job's, and only an estimate that is not a change order is unlinked, when the kept job has one
--      of its own. Nothing else in the body changes.
--
-- Not changed: apply_estimate_to_job (it sets job_ledger_id by UPDATE and never read the index), the trigger
-- estimates_fill_contract_job, and draft_estimate_line_from_message, which still starts its estimate apart from a
-- job that holds any estimates row.
--
-- The new indexes are made before the old one is dropped, so a read by job never runs without one. CREATE INDEX
-- holds writes to estimates while it builds, a table of a few hundred rows. No table is made, so there is no fence
-- to call. CREATE OR REPLACE keeps the function's owner and grants. Safe to run twice. The client reads nothing
-- this adds, so it is safe on either side of the push.

-- ---------- 1. The indexes ----------

CREATE UNIQUE INDEX IF NOT EXISTS estimates_job_one_estimate
  ON public.estimates (job_ledger_id)
  WHERE job_ledger_id IS NOT NULL AND doc_kind <> 'change_order';

COMMENT ON INDEX public.estimates_job_one_estimate IS
  'A job holds one estimate that is not a change order. Change orders on a job are held to no count (punch list #491, 20261208214500).';

CREATE INDEX IF NOT EXISTS idx_estimates_job_ledger_id
  ON public.estimates (job_ledger_id)
  WHERE job_ledger_id IS NOT NULL;

DROP INDEX IF EXISTS public.estimates_job_ledger_id_unique;

-- ---------- 2. The guard: the body this file replaces is the one it was written from ----------

-- md5 of prosrc, the text between the function's dollar quotes, before and after this file. A body that is neither
-- stops the push with nothing changed (the indexes above roll back with it): someone changed the combine since.
DO $guard$
DECLARE
  v_now text;
BEGIN
  SELECT md5(p.prosrc) INTO v_now FROM pg_proc p
   WHERE p.oid = 'public.migrate_job_ledger_costs_and_delete(uuid, uuid, boolean)'::regprocedure;
  IF v_now IS DISTINCT FROM 'a42e4faee016b38483251eb8c63059a0' AND v_now IS DISTINCT FROM '51db22bed2bbcb50a4249911710d7b86' THEN
    RAISE EXCEPTION 'change_orders_many_on_a_job: migrate_job_ledger_costs_and_delete is not the body this file was written from (md5 % here). Nothing was changed. Read docs/migrations/20261208214500_change_orders_many_on_a_job.md.', v_now;
  END IF;
END
$guard$;

-- ---------- 3. The combine, with a job's change orders carried ----------

CREATE OR REPLACE FUNCTION public.migrate_job_ledger_costs_and_delete(p_from uuid, p_to uuid, p_allow_billed boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  r RECORD;
  v_trip_home uuid;
  v_to_amt numeric(18, 4);
  v_to_pct numeric(5, 2);
  v_sum_pct numeric(5, 2);
  v_new jsonb;
  v_blocked_reason text;
  v_from_master uuid;
  v_to_master uuid;
  v_src_name text;
  v_src_number text;
  v_src_status text;
  v_src_pct numeric;
  v_tgt_status text;
  v_tgt_pct numeric;
  v_src_label text;
  v_note_body text;
  v_estimate_unlinked boolean := false;
  v_collide text;
  v_actor_name text;
  v_src_part uuid;
  v_tgt_part uuid;
  v_in_kind_lines integer := 0;
  v_in_kind_deal text := 'none';
  v_src_deal uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_authenticated', 'error', 'Not authenticated');
  END IF;

  IF p_from IS NULL OR p_to IS NULL OR p_from = p_to THEN
    RETURN jsonb_build_object('ok', false, 'code', 'invalid_args', 'error', 'Invalid source or target job');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.jobs_ledger WHERE id = p_from)
     OR NOT EXISTS (SELECT 1 FROM public.jobs_ledger WHERE id = p_to) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found', 'error', 'Job not found');
  END IF;

  -- Same visibility as "Devs, masters, assistants can delete jobs ledger" (20260228140000_assistants_delete_jobs_ledger.sql)
  IF NOT (
    EXISTS (
      SELECT 1 FROM public.users
      WHERE id = auth.uid() AND role IN ('dev', 'master_technician', 'assistant', 'controller')
    )
    AND EXISTS (
      SELECT 1 FROM public.jobs_ledger jl
      WHERE jl.id = p_from
      AND (
        jl.master_user_id = auth.uid()
        OR public.is_dev()
        OR public.is_office_or_estimator()
        OR public.is_office_or_estimator()
        OR public.assistants_share_master(auth.uid(), jl.master_user_id)
      )
    )
    AND EXISTS (
      SELECT 1 FROM public.jobs_ledger jl
      WHERE jl.id = p_to
      AND (
        jl.master_user_id = auth.uid()
        OR public.is_dev()
        OR public.is_office_or_estimator()
        OR public.is_office_or_estimator()
        OR public.assistants_share_master(auth.uid(), jl.master_user_id)
      )
    )
  ) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_authorized', 'error', 'Not authorized to migrate these jobs');
  END IF;

  SELECT jl.master_user_id INTO v_from_master FROM public.jobs_ledger jl WHERE jl.id = p_from;
  SELECT jl.master_user_id INTO v_to_master FROM public.jobs_ledger jl WHERE jl.id = p_to;

  -- Snapshot both sides' identity and progress before anything moves: the note
  -- and the return payload are the only record of the source's status/pct once
  -- the row is deleted.
  SELECT jl.job_name,
         COALESCE(NULLIF(trim(jl.hcp_number), ''), NULLIF(trim(jl.click_number), ''), '—'),
         jl.status, jl.pct_complete
    INTO v_src_name, v_src_number, v_src_status, v_src_pct
    FROM public.jobs_ledger jl WHERE jl.id = p_from;
  SELECT jl.status, jl.pct_complete INTO v_tgt_status, v_tgt_pct
    FROM public.jobs_ledger jl WHERE jl.id = p_to;

  -- Billing guard on source: do not bypass invoices, payments, collect-payment flows, or advanced job billing status.
  -- Skipped when p_allow_billed = true (reassign-and-delete from the Delete-job modal): the source job's own
  -- invoices/payments are intentionally allowed to cascade-delete with it; only costs/labor/revenue move.
  IF NOT p_allow_billed THEN
    SELECT CASE
      WHEN (jl.status IS DISTINCT FROM 'working' AND jl.status IS DISTINCT FROM 'ready_to_bill') THEN
        'Job billing status must be Working or Ready to bill before migrate-delete.'
      WHEN COALESCE(jl.payments_made, 0) <> 0 THEN 'Clear or resolve recorded payments on this job before migrate-delete.'
      WHEN EXISTS (SELECT 1 FROM public.jobs_ledger_invoices i WHERE i.job_id = p_from) THEN 'Remove or resolve invoices on this job before migrate-delete.'
      WHEN EXISTS (SELECT 1 FROM public.jobs_ledger_payments p WHERE p.job_id = p_from) THEN 'Remove or resolve payments on this job before migrate-delete.'
      WHEN EXISTS (SELECT 1 FROM public.job_collect_payment_flows c WHERE c.job_id = p_from) THEN 'Finish or cancel the in-app collect payment flow for this job before migrate-delete.'
      ELSE NULL
    END INTO v_blocked_reason
    FROM public.jobs_ledger jl
    WHERE jl.id = p_from;

    IF v_blocked_reason IS NOT NULL THEN
      RETURN jsonb_build_object(
        'ok', false,
        'code', 'billing_blocked',
        'error', v_blocked_reason
      );
    END IF;
  END IF;

  -- One live work order per sub on a job (step_commitments_job_person_live_uniq). A sub both jobs hold a live
  -- order for has no merge rule a combine should pick, so the combine holds and says so, as it does for a supply
  -- allocation past 100%. Cancel one order, then combine.
  SELECT string_agg(DISTINCT s.display_name, ', ' ORDER BY s.display_name) INTO v_collide
  FROM public.step_commitments s
  JOIN public.step_commitments t
    ON t.job_id = p_to AND t.person_id = s.person_id
   AND t.step_id IS NULL AND t.labor_job_id IS NULL AND t.status <> 'cancelled'
  WHERE s.job_id = p_from AND s.step_id IS NULL AND s.labor_job_id IS NULL AND s.status <> 'cancelled';
  IF v_collide IS NOT NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'work_order_collision',
      'error', format('Both jobs hold a live work order for %s. Cancel one of them, then combine.', v_collide)
    );
  END IF;

  -- One open agreement per job (job_contracts_one_live_per_job_idx: a draft or a sent one). A sent agreement's link
  -- is in the customer's hands and must not die by a rule, so two open agreements hold the combine (v2.6458).
  IF EXISTS (SELECT 1 FROM public.job_contracts c WHERE c.job_id = p_from AND c.status IN ('draft', 'sent'))
     AND EXISTS (SELECT 1 FROM public.job_contracts c WHERE c.job_id = p_to AND c.status IN ('draft', 'sent')) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'agreement_collision',
      'error', 'Both jobs hold an open agreement. Void one of them, then combine.'
    );
  END IF;

  -- Pay applications are numbered per job (job_pay_applications_job_number_live_uniq), and the numbers are on paper
  -- the GC holds, so no rule should renumber either run: two jobs with live applications hold the combine (v2.6458).
  IF EXISTS (SELECT 1 FROM public.job_pay_applications a WHERE a.job_id = p_from AND a.deleted_at IS NULL)
     AND EXISTS (SELECT 1 FROM public.job_pay_applications a WHERE a.job_id = p_to AND a.deleted_at IS NULL) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'pay_application_collision',
      'error', 'Both jobs hold pay applications. Delete one job''s applications, then combine.'
    );
  END IF;

  SELECT coalesce(u.name, '') INTO v_actor_name FROM public.users u WHERE u.id = auth.uid();

  BEGIN
    PERFORM 1 FROM public.jobs_ledger WHERE id = p_from FOR UPDATE;
    PERFORM 1 FROM public.jobs_ledger WHERE id = p_to FOR UPDATE;

    -- Mercury splits: UNIQUE (mercury_transaction_id, job_id) — merge amounts into target when both exist.
    FOR r IN
      SELECT id, mercury_transaction_id, amount
      FROM public.mercury_transaction_job_allocations
      WHERE job_id = p_from
    LOOP
      SELECT m.amount INTO v_to_amt
      FROM public.mercury_transaction_job_allocations m
      WHERE m.mercury_transaction_id = r.mercury_transaction_id AND m.job_id = p_to;

      IF v_to_amt IS NULL THEN
        UPDATE public.mercury_transaction_job_allocations
        SET job_id = p_to
        WHERE id = r.id;
      ELSE
        UPDATE public.mercury_transaction_job_allocations
        SET amount = v_to_amt + r.amount
        WHERE mercury_transaction_id = r.mercury_transaction_id AND job_id = p_to;
        DELETE FROM public.mercury_transaction_job_allocations WHERE id = r.id;
      END IF;
    END LOOP;

    -- Supply invoice allocations: PRIMARY KEY (invoice_id, job_id) — merge pct; cap at 100 per invoice line.
    FOR r IN
      SELECT invoice_id, pct
      FROM public.supply_house_invoice_job_allocations
      WHERE job_id = p_from
    LOOP
      SELECT a.pct INTO v_to_pct
      FROM public.supply_house_invoice_job_allocations a
      WHERE a.invoice_id = r.invoice_id AND a.job_id = p_to;

      IF v_to_pct IS NULL THEN
        UPDATE public.supply_house_invoice_job_allocations
        SET job_id = p_to
        WHERE invoice_id = r.invoice_id AND job_id = p_from;
      ELSE
        v_sum_pct := v_to_pct + r.pct;
        IF v_sum_pct > 100 THEN
          RETURN jsonb_build_object(
            'ok', false,
            'code', 'supply_alloc_overflow',
            'error',
            format('Merging supply invoice allocations would exceed 100%% for invoice %s.', r.invoice_id)
          );
        END IF;
        UPDATE public.supply_house_invoice_job_allocations
        SET pct = v_sum_pct
        WHERE invoice_id = r.invoice_id AND job_id = p_to;
        DELETE FROM public.supply_house_invoice_job_allocations
        WHERE invoice_id = r.invoice_id AND job_id = p_from;
      END IF;
    END LOOP;

    -- Crew grid: replace source job id with target; collapse duplicate job ids; renormalize percentages to 100.
    FOR r IN
      SELECT work_date, person_name, job_assignments
      FROM public.people_crew_jobs
      WHERE EXISTS (
        SELECT 1
        FROM jsonb_array_elements(job_assignments) AS e
        WHERE (e->>'job_id')::uuid = p_from
      )
    LOOP
      SELECT COALESCE(
        (
          WITH elems AS (
            SELECT
              CASE
                WHEN (e->>'job_id')::uuid = p_from THEN p_to
                ELSE (e->>'job_id')::uuid
              END AS jid,
              COALESCE((e->>'pct')::numeric, 0) AS pct
            FROM jsonb_array_elements(r.job_assignments) AS e
          ),
          collapsed AS (
            SELECT jid, SUM(pct) AS sp FROM elems GROUP BY jid
          ),
          tot AS (
            SELECT COALESCE(SUM(sp), 0)::numeric AS t FROM collapsed
          ),
          scaled AS (
            SELECT
              c.jid,
              CASE
                WHEN tot.t > 0 THEN ROUND((c.sp * (100.0 / tot.t))::numeric, 6)
                ELSE 0::numeric
              END AS pct
            FROM collapsed c
            CROSS JOIN tot
          )
          SELECT jsonb_agg(
            jsonb_build_object('job_id', scaled.jid::text, 'pct', scaled.pct)
            ORDER BY scaled.jid
          )
          FROM scaled
        ),
        '[]'::jsonb
      )
      INTO v_new;

      UPDATE public.people_crew_jobs
      SET job_assignments = v_new
      WHERE work_date = r.work_date AND person_name = r.person_name;
    END LOOP;

    UPDATE public.jobs_tally_parts SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.jobs_ledger_materials SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.clock_sessions SET job_ledger_id = p_to WHERE job_ledger_id = p_from;
    UPDATE public.job_schedule_blocks SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.jobs_ledger_fixtures SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.reports SET job_ledger_id = p_to WHERE job_ledger_id = p_from;
    -- A report's photos go where the report goes. Left behind, the source's delete took them, and a question one of them
    -- answered read unanswered again (report_photos_mirror_checklist_answers_delete).
    UPDATE public.report_photos SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.inspections SET job_ledger_id = p_to WHERE job_ledger_id = p_from;
    UPDATE public.jobs_ledger_thread_notes SET job_id = p_to WHERE job_id = p_from;
    -- Migrated status events keep telling the SOURCE job's story — tag them so
    -- history consumers can tell them apart from the target's native events.
    UPDATE public.job_status_events SET job_id = p_to, source_job_id = p_from WHERE job_id = p_from;
    -- A change order on the source job follows it to the target: a job holds any number of them
    -- (20261208214500). Its trigger carries contract_job_id along.
    UPDATE public.estimates SET job_ledger_id = p_to WHERE job_ledger_id = p_from AND doc_kind = 'change_order';
    -- A change order written for the source job and not on it yet is the target's now. Left alone, the
    -- source's delete would empty the column (ON DELETE SET NULL) and the row would fall off the job's list.
    UPDATE public.estimates SET contract_job_id = p_to WHERE contract_job_id = p_from AND job_ledger_id IS NULL;
    -- The estimate that made the source job follows it to the target — unless the
    -- target was made from an estimate of its own. estimates_job_one_estimate
    -- allows one estimate per job, so that move would fail the whole call
    -- ("duplicate key value violates unique constraint") and both jobs would stay.
    -- The source's estimate then keeps its own record and drops its job link,
    -- exactly as a plain delete leaves it (the FK is ON DELETE SET NULL).
    -- Only estimates are left on the source here: its change orders moved above.
    IF EXISTS (SELECT 1 FROM public.estimates e WHERE e.job_ledger_id = p_from AND e.doc_kind <> 'change_order')
       AND EXISTS (SELECT 1 FROM public.estimates e WHERE e.job_ledger_id = p_to AND e.doc_kind <> 'change_order') THEN
      UPDATE public.estimates SET job_ledger_id = NULL WHERE job_ledger_id = p_from;
      v_estimate_unlinked := true;
    ELSE
      UPDATE public.estimates SET job_ledger_id = p_to WHERE job_ledger_id = p_from;
    END IF;
    UPDATE public.estimator_requests SET job_ledger_id = p_to WHERE job_ledger_id = p_from;
    UPDATE public.dispatch_requests SET job_ledger_id = p_to WHERE job_ledger_id = p_from;
    UPDATE public.stripe_oob_payment_reverts SET job_id = p_to WHERE job_id = p_from;

    UPDATE public.salary_work_schedule_templates
    SET job_ledger_id = p_to WHERE job_ledger_id = p_from;
    UPDATE public.salary_work_schedule_templates
    SET segment_b_job_ledger_id = p_to WHERE segment_b_job_ledger_id = p_from;

    UPDATE public.salary_work_schedule_day_overrides
    SET job_ledger_id = p_to WHERE job_ledger_id = p_from;
    UPDATE public.salary_work_schedule_day_overrides
    SET segment_b_job_ledger_id = p_to WHERE segment_b_job_ledger_id = p_from;

    INSERT INTO public.jobs_ledger_team_members (job_id, user_id)
    SELECT p_to, jtm.user_id
    FROM public.jobs_ledger_team_members jtm
    WHERE jtm.job_id = p_from
    ON CONFLICT (job_id, user_id) DO NOTHING;

    DELETE FROM public.jobs_ledger_team_members WHERE job_id = p_from;

    -- Every other row that names the source and went with its delete (punch list #252, v2.6423). Each table is a
    -- plain move, or the merge its own unique key asks for. The money and legal rows follow after the one-per-job
    -- rows (v2.6458). What is let go on purpose: the thread-note stats cache (the notes' move above recomputes the
    -- target's row), the drive-time cache between two jobs, and the paid-job mail queue, each a cache or a log about
    -- a card that is going.

    -- The job's history and its records: a plain move. An activity event keeps the job it told of in its detail,
    -- as a moved status event keeps source_job_id.
    UPDATE public.job_activity_events
      SET job_id = p_to, detail = detail || jsonb_build_object('combined_from_job_id', p_from::text)
      WHERE job_id = p_from;
    UPDATE public.job_pct_events SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.job_followup_reviews SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.job_test_reports SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.job_share_links SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.job_photo_notes SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.job_hazmat_incidents SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.hours_statements SET job_ledger_id = p_to WHERE job_ledger_id = p_from;
    UPDATE public.material_po_generator_entries SET job_ledger_id = p_to WHERE job_ledger_id = p_from;
    UPDATE public.nudge_sent SET jobs_ledger_id = p_to WHERE jobs_ledger_id = p_from;
    UPDATE public.drive_links SET jobs_ledger_id = p_to WHERE jobs_ledger_id = p_from;
    UPDATE public.email_tag_threads SET jobs_ledger_id = p_to WHERE jobs_ledger_id = p_from;
    UPDATE public.supply_house_job_accounts SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.supply_house_invoice_move_requests SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.step_commitments SET job_id = p_to WHERE job_id = p_from;
    -- The job that made an as-built set (plan_sets.job_id is ON DELETE SET NULL, so a delete forgot it).
    UPDATE public.plan_sets SET job_id = p_to WHERE job_id = p_from;

    -- Materials on site: places, cages and boxes, the ledger, the boxes' moves and photos, by the one rule the dev
    -- seat's move uses too (on_site_carry_job, 20261109160000): a same-name place becomes one, the source's Unsorted
    -- folds into the target's, a live label the target already holds takes a numbered label.
    PERFORM public.on_site_carry_job(p_from, p_to);

    -- Messages. A contact's link the target already has stands once, and keeps the star if the source's had it.
    -- An open skip, an open call or an open hold the target already has for the same contact and step stands once,
    -- a hold until the later of the two days. Sends, done calls and undone skips are history and move.
    FOR r IN
      SELECT s.id AS src_id, s.is_default, t.id AS tgt_id
      FROM public.contact_jobs s
      JOIN public.contact_jobs t ON t.contact_id = s.contact_id AND t.jobs_ledger_id = p_to
      WHERE s.jobs_ledger_id = p_from
    LOOP
      DELETE FROM public.contact_jobs WHERE id = r.src_id;
      IF r.is_default THEN
        UPDATE public.contact_jobs SET is_default = true WHERE id = r.tgt_id;
      END IF;
    END LOOP;
    UPDATE public.contact_jobs SET jobs_ledger_id = p_to WHERE jobs_ledger_id = p_from;
    DELETE FROM public.contact_step_skips s
      WHERE s.jobs_ledger_id = p_from AND s.undone_at IS NULL
        AND EXISTS (
          SELECT 1 FROM public.contact_step_skips t
          WHERE t.jobs_ledger_id = p_to AND t.undone_at IS NULL AND t.contact_id = s.contact_id AND t.step_key = s.step_key
        );
    UPDATE public.contact_step_skips SET jobs_ledger_id = p_to WHERE jobs_ledger_id = p_from;
    UPDATE public.nudge_holds t
      SET until_on = GREATEST(t.until_on, s.until_on)
      FROM public.nudge_holds s
      WHERE t.jobs_ledger_id = p_to AND t.released_at IS NULL
        AND s.jobs_ledger_id = p_from AND s.released_at IS NULL
        AND s.contact_id = t.contact_id AND s.step_key = t.step_key;
    DELETE FROM public.nudge_holds s
      WHERE s.jobs_ledger_id = p_from AND s.released_at IS NULL
        AND EXISTS (
          SELECT 1 FROM public.nudge_holds t
          WHERE t.jobs_ledger_id = p_to AND t.released_at IS NULL AND t.contact_id = s.contact_id AND t.step_key = s.step_key
        );
    UPDATE public.nudge_holds SET jobs_ledger_id = p_to WHERE jobs_ledger_id = p_from;
    DELETE FROM public.call_tasks s
      WHERE s.jobs_ledger_id = p_from AND s.done_at IS NULL
        AND EXISTS (
          SELECT 1 FROM public.call_tasks t
          WHERE t.jobs_ledger_id = p_to AND t.done_at IS NULL AND t.contact_id = s.contact_id
            AND coalesce(t.step_key, '') = coalesce(s.step_key, '')
        );
    UPDATE public.call_tasks SET jobs_ledger_id = p_to WHERE jobs_ledger_id = p_from;
    -- The tick to save every photo to Drive: the target's stands, else the source's comes over.
    UPDATE public.photo_saves SET jobs_ledger_id = p_to
      WHERE jobs_ledger_id = p_from AND NOT EXISTS (SELECT 1 FROM public.photo_saves WHERE jobs_ledger_id = p_to);

    -- Who hears about the job: a watcher the target lacks is added with their picks, as the team is.
    INSERT INTO public.job_watchers (job_id, user_id, hear_progress, hear_done, hear_dates, source, created_by)
    SELECT p_to, w.user_id, w.hear_progress, w.hear_done, w.hear_dates, w.source, w.created_by
    FROM public.job_watchers w
    WHERE w.job_id = p_from
    ON CONFLICT (job_id, user_id) DO NOTHING;
    DELETE FROM public.job_watchers WHERE job_id = p_from;

    -- Supply houses. One account per job and house: an open account on the source opens the target's row when the
    -- target's is not open; otherwise the target's stands. One word per job and house: the later word stands.
    UPDATE public.job_supply_house_accounts t
      SET status = s.status, account_ref = s.account_ref, opened_via = s.opened_via,
          opened_by = s.opened_by, opened_at = s.opened_at,
          rep_contact_id = coalesce(t.rep_contact_id, s.rep_contact_id)
      FROM public.job_supply_house_accounts s
      WHERE t.job_id = p_to AND s.job_id = p_from AND s.supply_house_id = t.supply_house_id
        AND s.status = 'open' AND t.status <> 'open';
    DELETE FROM public.job_supply_house_accounts s
      WHERE s.job_id = p_from
        AND EXISTS (SELECT 1 FROM public.job_supply_house_accounts t WHERE t.job_id = p_to AND t.supply_house_id = s.supply_house_id);
    UPDATE public.job_supply_house_accounts SET job_id = p_to WHERE job_id = p_from;
    DELETE FROM public.job_supply_house_words t
      WHERE t.job_id = p_to
        AND EXISTS (
          SELECT 1 FROM public.job_supply_house_words s
          WHERE s.job_id = p_from AND s.supply_house_id = t.supply_house_id AND s.noted_at > t.noted_at
        );
    DELETE FROM public.job_supply_house_words s
      WHERE s.job_id = p_from
        AND EXISTS (SELECT 1 FROM public.job_supply_house_words t WHERE t.job_id = p_to AND t.supply_house_id = s.supply_house_id);
    UPDATE public.job_supply_house_words SET job_id = p_to WHERE job_id = p_from;

    -- The Team board's Looks right marks: one per person, day and kind; the target's stands.
    DELETE FROM public.team_board_acks s
      WHERE s.job_ledger_id = p_from
        AND EXISTS (
          SELECT 1 FROM public.team_board_acks t
          WHERE t.job_ledger_id = p_to AND t.kind = s.kind AND t.work_date = s.work_date AND t.person_user_id = s.person_user_id
        );
    UPDATE public.team_board_acks SET job_ledger_id = p_to, target_key = 'job:' || p_to::text WHERE job_ledger_id = p_from;

    -- The hours target: one open per job. The target's number stands; the source's open row comes over closed,
    -- stamped by the person combining, so its history is kept.
    IF EXISTS (SELECT 1 FROM public.job_expected_hours WHERE job_id = p_to AND cleared_at IS NULL) THEN
      UPDATE public.job_expected_hours
        SET cleared_at = now(), cleared_by = auth.uid(), cleared_by_name = v_actor_name
        WHERE job_id = p_from AND cleared_at IS NULL;
    END IF;
    UPDATE public.job_expected_hours SET job_id = p_to WHERE job_id = p_from;

    -- Plans. A job has one plan part. The target with none takes the source's part and names it; the target with
    -- its own keeps it, and the source's sets join it as older sets, the target's current set standing.
    SELECT id INTO v_src_part FROM public.plan_parts WHERE job_id = p_from;
    IF v_src_part IS NOT NULL THEN
      SELECT id INTO v_tgt_part FROM public.plan_parts WHERE job_id = p_to;
      IF v_tgt_part IS NULL THEN
        UPDATE public.plan_parts SET job_id = p_to WHERE id = v_src_part;
        UPDATE public.jobs_ledger SET plan_part_id = v_src_part WHERE id = p_to AND plan_part_id IS NULL;
      ELSE
        UPDATE public.plan_sets SET part_id = v_tgt_part WHERE part_id = v_src_part;
        DELETE FROM public.plan_parts WHERE id = v_src_part;
      END IF;
    END IF;

    -- One row per job, kept as the target's when it has one: the labor baseline, the budget, the property owner.
    UPDATE public.job_baselines SET job_id = p_to
      WHERE job_id = p_from AND NOT EXISTS (SELECT 1 FROM public.job_baselines WHERE job_id = p_to);
    UPDATE public.job_budgets SET job_id = p_to
      WHERE job_id = p_from AND NOT EXISTS (SELECT 1 FROM public.job_budgets WHERE job_id = p_to);
    UPDATE public.job_property_owners SET job_id = p_to
      WHERE job_id = p_from AND NOT EXISTS (SELECT 1 FROM public.job_property_owners WHERE job_id = p_to);

    -- The money and legal rows (the owner's word, 2026-11-03; punch list #252 PR 2, v2.6458). Bills and payments
    -- stay under the billing guard above: a source with either is refused unless p_allow_billed, where they go with
    -- the source by design. Everything else that tells the money's or the paper's story moves, or merges as its own
    -- key asks.

    -- The trace of a payment moved off or onto the source keeps naming a job that exists.
    UPDATE public.jobs_ledger_payment_events SET from_job_id = p_to WHERE from_job_id = p_from;
    UPDATE public.jobs_ledger_payment_events SET to_job_id = p_to WHERE to_job_id = p_from;
    -- Promises, paid claims and the chase call log: the record of what the payer said and when we asked.
    UPDATE public.job_payment_promises SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.job_payment_chase_touches SET job_id = p_to WHERE job_id = p_from;
    -- The promised pay date: one per job, and the one marked later stands. The move keeps the date, so the log
    -- trigger (job_promised_pay_dates_log_promise) writes no second promise.
    DELETE FROM public.job_promised_pay_dates t
      WHERE t.job_id = p_to
        AND EXISTS (SELECT 1 FROM public.job_promised_pay_dates s WHERE s.job_id = p_from AND s.marked_at > t.marked_at);
    DELETE FROM public.job_promised_pay_dates s
      WHERE s.job_id = p_from AND EXISTS (SELECT 1 FROM public.job_promised_pay_dates t WHERE t.job_id = p_to);
    UPDATE public.job_promised_pay_dates SET job_id = p_to WHERE job_id = p_from;

    -- Lien paper: notices, affidavits, waivers and demand letters are the record of what went out. A waiver made
    -- on a bid names no job and is not here. A move changes no state, so the activity triggers write nothing.
    UPDATE public.job_lien_filings SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.job_lien_releases SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.job_demand_letters SET job_id = p_to WHERE job_id = p_from;
    -- The Lien desk's items: one live per job and kind (job_lien_desk_items_live_uniq: not voided, not sent or
    -- missed). A live item of a kind the target already holds live is set aside: it comes over voided and the
    -- target's stands. Every desk reader skips a voided item, so the target's job activity names the draft, its
    -- kind and its months (v2.6460); the row stays for a dev to restore. Nothing the desk tracks is lost: it works
    -- a job's due months out from the job's bills and work, and the notices on file and the missed months move as
    -- history. Sent, missed and voided items move as they are.
    INSERT INTO public.job_activity_events (job_id, event_type, occurred_at, actor_user_id, summary, detail, financial)
    SELECT p_to, 'job_combined', now(), auth.uid(),
           CASE s.kind
             WHEN 'affidavit' THEN 'Lien affidavit'
             WHEN 'retainage_53_057' THEN 'Retainage notice'
             ELSE 'Lien notice'
           END || ' draft set aside in the combine — from Job #' || v_src_number
           || coalesce(' · ' || (
                SELECT string_agg(to_char(to_date(m.ym || '-01', 'YYYY-MM-DD'), 'Mon YYYY'), ', ' ORDER BY m.ym)
                FROM unnest(s.months) AS m(ym)
                WHERE m.ym ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'
              ), ''),
           jsonb_build_object(
             'source_id', s.id::text || ':set_aside',
             'desk_item_id', s.id::text,
             'kind', s.kind,
             'months', to_jsonb(s.months),
             'combined_from_job_id', p_from::text
           ),
           true
    FROM public.job_lien_desk_items s
    WHERE s.job_id = p_from AND s.voided_at IS NULL AND s.status NOT IN ('sent', 'missed')
      AND EXISTS (
        SELECT 1 FROM public.job_lien_desk_items t
        WHERE t.job_id = p_to AND t.kind = s.kind AND t.voided_at IS NULL AND t.status NOT IN ('sent', 'missed')
      );
    UPDATE public.job_lien_desk_items s
      SET voided_at = now()
      WHERE s.job_id = p_from AND s.voided_at IS NULL AND s.status NOT IN ('sent', 'missed')
        AND EXISTS (
          SELECT 1 FROM public.job_lien_desk_items t
          WHERE t.job_id = p_to AND t.kind = s.kind AND t.voided_at IS NULL AND t.status NOT IN ('sent', 'missed')
        );
    UPDATE public.job_lien_desk_items SET job_id = p_to WHERE job_id = p_from;
    -- The claim correction: one per job; the target's stands, else the source's moves.
    UPDATE public.job_lien_claim_corrections SET job_id = p_to
      WHERE job_id = p_from AND NOT EXISTS (SELECT 1 FROM public.job_lien_claim_corrections WHERE job_id = p_to);
    -- A legal matter that named the source names the combined job once.
    INSERT INTO public.legal_matter_jobs (matter_id, job_id)
    SELECT m.matter_id, p_to FROM public.legal_matter_jobs m WHERE m.job_id = p_from
    ON CONFLICT (matter_id, job_id) DO NOTHING;
    DELETE FROM public.legal_matter_jobs WHERE job_id = p_from;
    -- Agreements and pay applications: the collisions were refused above, so these are plain moves. The
    -- pay-application stamp leaves a move's updated_by and updated_at alone (restated above).
    UPDATE public.job_contracts SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.job_pay_applications SET job_id = p_to WHERE job_id = p_from;

    -- The job links the source's delete would have set to null, and the plain-uuid job pointers no key reaches
    -- (punch list #252 PR 3, v2.6492). Each row stood after a combine with a job on it that no longer existed: a text
    -- or an email fell to the person, a sub sheet read unlinked, a mail piece lost its job. A plain move each; none
    -- has a key that asks for a merge.

    -- Messages: every text, call, email, team note and event tied to the source is tied to the target. A line's job is
    -- its own column (messages_one_job: at most one of a bid, a project, a Pipeline job), and the contact links merged
    -- above. A prepared text (Today's sends) goes the same way, open or sent.
    UPDATE public.messages SET jobs_ledger_id = p_to WHERE jobs_ledger_id = p_from;
    UPDATE public.nudge_offers SET jobs_ledger_id = p_to WHERE jobs_ledger_id = p_from;
    -- Certified mail: the envelopes sent for the job and their USPS trail. mail_pieces_touch stamps updated_at only.
    UPDATE public.mail_pieces SET job_id = p_to WHERE job_id = p_from;
    -- Sub labor sheets: the sheet is on the target, and its number text, the display text every rollup still matches
    -- by, reads the target's number; the source's own stays on the target as a prior number. A write that sets both
    -- at once is one people_labor_jobs_link_job_ledger leaves alone; a target with no number keeps the text.
    UPDATE public.people_labor_jobs s
      SET job_ledger_id = p_to,
          job_number = coalesce(left(coalesce(NULLIF(btrim(jl.hcp_number), ''), NULLIF(btrim(jl.click_number), '')), 10), s.job_number)
      FROM public.jobs_ledger jl
      WHERE s.job_ledger_id = p_from AND jl.id = p_to;
    -- A development's History line kept about the job; the file index rows whose home was the job (the sweep keeps
    -- them current from here); a bid's submittal package made for the job.
    UPDATE public.development_history_entries SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.file_index SET jobs_ledger_id = p_to WHERE jobs_ledger_id = p_from;
    UPDATE public.bid_submittals SET job_ledger_id = p_to WHERE job_ledger_id = p_from;
    -- Records for an owner: the job the window was opened on, and the source among the jobs the packet covered, once
    -- and in its place. The row's stamp then reads the person combining.
    UPDATE public.lien_owner_record_requests SET seed_job_id = p_to WHERE seed_job_id = p_from;
    UPDATE public.lien_owner_record_requests q
      SET job_ids = (
        SELECT coalesce(array_agg(d.j ORDER BY d.ord), '{}'::uuid[])
        FROM (
          SELECT CASE WHEN u.x = p_from THEN p_to ELSE u.x END AS j, min(u.ord) AS ord
          FROM unnest(q.job_ids) WITH ORDINALITY AS u(x, ord)
          GROUP BY 1
        ) d)
      WHERE p_from = ANY (q.job_ids);
    -- A partner's profit-share posting names the job the share came from; a partnership's farm job.
    UPDATE public.person_offsets SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.partnerships SET farm_job_ledger_id = p_to WHERE farm_job_ledger_id = p_from;
    -- Why a bank deposit's Income label was set. Its payment is the billing guard's; under p_allow_billed the payment
    -- goes with the source and the label keeps naming the job that stands.
    UPDATE public.mercury_transaction_ar_income_labels SET job_id = p_to WHERE job_id = p_from;
    -- A try-out verdict's day job.
    UPDATE public.team_prospect_trial_verdicts SET job_ledger_id = p_to WHERE job_ledger_id = p_from;
    -- GC mode's three Pipeline-job pointers: a project's billing job, the job a trade our own crew runs on, the
    -- general conditions job. The first two are guarded against a person's plain write, so the combine's own goes
    -- under each guard's flag for its one statement, as gc_link_crew_job's does.
    PERFORM set_config('gc.combine_write', 'on', true);
    UPDATE public.gc_projects SET billing_job_id = p_to WHERE billing_job_id = p_from;
    PERFORM set_config('gc.combine_write', '', true);
    PERFORM set_config('gc.crew_job_write', 'on', true);
    UPDATE public.gc_trade_packages SET job_ledger_id = p_to WHERE job_ledger_id = p_from;
    PERFORM set_config('gc.crew_job_write', '', true);
    UPDATE public.gc_project_money SET general_conditions_job_id = p_to WHERE general_conditions_job_id = p_from;
    -- The pointers with no key at all: the AR cases on the job's payments (a dispute, a returned check), a rating ask
    -- about the job, the watcher emails that went out (the hour's fold then reads the source's too, which is right:
    -- the watcher heard), the schedule's change log. History a reader joins by job.
    UPDATE public.ar_stripe_cases SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.ar_unbanked_check_cases SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.customer_ratings SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.job_watcher_notices SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.schedule_block_events SET job_id = p_to WHERE job_id = p_from;
    -- The Charges window's rows (punch list #254, made after the card's catalog read and on the cascade): the office's
    -- adjustments and the statements of charges, each numbered SC-<job number>-<n>, a paper like an hours statement.
    UPDATE public.job_charge_adjustments SET job_id = p_to WHERE job_id = p_from;
    UPDATE public.job_charge_statements SET job_ledger_id = p_to WHERE job_ledger_id = p_from;
    -- Let go on purpose: job_status_events.source_job_id and the bid tables' migrated_from_job_id name the job a move
    -- came from, by design, and the move to a bid deletes its job, so a combine never meets a live one.

    -- The source's numbers stay on the target as prior numbers (2026-10-31, the owner: the House Call Pro
    -- numbers from the old system must not be lost in a combine): its HCP #, its C#, and the prior numbers
    -- it carried itself, each once, after the target's own.
    UPDATE public.jobs_ledger AS jl_to
    SET prior_numbers = (
      SELECT COALESCE(array_agg(n ORDER BY ord), '{}')
      FROM (
        SELECT n, min(ord) AS ord
        FROM unnest(
          jl_to.prior_numbers
          || CASE WHEN NULLIF(trim(jl_from.hcp_number), '') IS NOT NULL THEN ARRAY['HCP ' || trim(jl_from.hcp_number)] ELSE '{}'::text[] END
          || CASE WHEN NULLIF(trim(jl_from.click_number), '') IS NOT NULL THEN ARRAY['C# ' || trim(jl_from.click_number)] ELSE '{}'::text[] END
          || jl_from.prior_numbers
        ) WITH ORDINALITY AS u(n, ord)
        WHERE n IS NOT NULL AND n <> ''
        GROUP BY n
      ) d
    )
    FROM public.jobs_ledger AS jl_from
    WHERE jl_to.id = p_to AND jl_from.id = p_from;

    -- Add source job revenue to target job total before removing source row.
    UPDATE public.jobs_ledger AS jl_to
    SET revenue = COALESCE(jl_to.revenue, 0) + COALESCE(jl_from.revenue, 0)
    FROM public.jobs_ledger AS jl_from
    WHERE jl_to.id = p_to AND jl_from.id = p_from;

    -- Visible record of the combine on the target's activity thread, authored
    -- by the operator. Body format is a contract with jobCombineNote.ts
    -- (compose/parse) — change them together.
    v_src_label := CASE v_src_status
      WHEN 'waiting' THEN 'Waiting'
      WHEN 'working' THEN 'Working'
      WHEN 'ready_to_bill' THEN 'Ready to bill'
      WHEN 'billed' THEN 'Billed'
      WHEN 'paid' THEN 'Paid'
      ELSE NULLIF(trim(COALESCE(v_src_status, '')), '')
    END;
    v_note_body := format('Combined "%s" (Job #%s) into this job', COALESCE(v_src_name, ''), v_src_number);
    IF v_src_label IS NOT NULL THEN
      v_note_body := v_note_body || ' — source was ' || v_src_label;
      IF v_src_pct IS NOT NULL THEN
        v_note_body := v_note_body || ' at ' || rtrim(to_char(v_src_pct, 'FM999999990.##'), '.') || '%';
      END IF;
    END IF;
    INSERT INTO public.jobs_ledger_thread_notes (job_id, author_user_id, body)
    VALUES (p_to, auth.uid(), v_note_body);

    -- Trips (v2.7884): a trip the source job holds by itself (trips.job_id, a job with no development) goes to the
    -- kept job's home. That is the kept job's development when it is in one, with the kept job named as the job the
    -- trip's work goes on, and the kept job itself when it is in none. One trip at a time, in the order of their
    -- numbers, so each takes its number at the new home in turn (trips_take_number). Without this the trip went
    -- with the source job's delete.
    SELECT j.development_id INTO v_trip_home FROM public.jobs_ledger j WHERE j.id = p_to;
    FOR r IN
      SELECT t.id FROM public.trips t
      WHERE t.job_id = p_from AND t.development_id IS NULL
      ORDER BY t.trip_number NULLS LAST, t.created_at, t.id
    LOOP
      IF v_trip_home IS NOT NULL THEN
        UPDATE public.trips SET development_id = v_trip_home, job_id = NULL WHERE id = r.id;
        INSERT INTO public.trip_jobs (trip_id, job_id) VALUES (r.id, p_to)
          ON CONFLICT (trip_id, job_id) DO NOTHING;
      ELSE
        UPDATE public.trips SET job_id = p_to WHERE id = r.id;
      END IF;
    END LOOP;
    -- A site's trip that also carries the source job in its own job column keeps its site and its number.
    UPDATE public.trips SET job_id = p_to WHERE job_id = p_from;

    -- Trips (v2.7861): the jobs a trip's work goes on (trip_jobs) follow the job. Without this the link went with
    -- the source job's delete, and the trip no longer named the work's job. A trip that already names the target
    -- keeps one link.
    INSERT INTO public.trip_jobs (trip_id, job_id)
      SELECT tj.trip_id, p_to FROM public.trip_jobs tj WHERE tj.job_id = p_from
      ON CONFLICT (trip_id, job_id) DO NOTHING;
    DELETE FROM public.trip_jobs WHERE job_id = p_from;

    -- In kind (punch list #301, v2.8869): what was given and counts on the source job as material counts on the kept
    -- job. in_kind_lines.cost_job_id is ON DELETE SET NULL, so a line fell back to overhead when its job was combined
    -- away, and the kept job's cost never showed it. A line taken back moves too: it is the record of where it stood.
    UPDATE public.in_kind_lines SET cost_job_id = p_to WHERE cost_job_id = p_from;
    GET DIAGNOSTICS v_in_kind_lines = ROW_COUNT;
    -- The deal that pays the source job pays the kept job, by the rule in_kind_arrangement_set_jobs keeps: the deal is
    -- open, and the kept job is its customer's, as the customer or as the GC. A kept job with a deal of its own keeps
    -- it, and a kept job of another customer takes none: the source's place on the deal then goes with the job.
    SELECT s.in_kind_arrangement_id INTO v_src_deal FROM public.jobs_ledger s WHERE s.id = p_from;
    IF v_src_deal IS NOT NULL THEN
      UPDATE public.jobs_ledger t SET in_kind_arrangement_id = v_src_deal
      WHERE t.id = p_to
        AND t.in_kind_arrangement_id IS NULL
        AND EXISTS (
          SELECT 1 FROM public.in_kind_arrangements a
          WHERE a.id = v_src_deal
            AND a.ended_at IS NULL
            AND a.customer_id IS NOT NULL
            AND (a.customer_id = t.customer_id OR a.customer_id = t.gc_customer_id)
        );
      IF FOUND THEN
        v_in_kind_deal := 'carried';
      ELSIF EXISTS (SELECT 1 FROM public.jobs_ledger t WHERE t.id = p_to AND t.in_kind_arrangement_id = v_src_deal) THEN
        v_in_kind_deal := 'same';
      ELSE
        v_in_kind_deal := 'left';
      END IF;
    END IF;

    DELETE FROM public.common_jobs WHERE job_id = p_from;

    DELETE FROM public.jobs_ledger WHERE id = p_from;

    RETURN jsonb_build_object(
      'ok', true,
      'from_master_user_id', v_from_master,
      'to_master_user_id', v_to_master,
      'note_body', v_note_body,
      'estimate_unlinked', v_estimate_unlinked,
      'source', jsonb_build_object(
        'job_name', v_src_name, 'number', v_src_number,
        'status', v_src_status, 'pct_complete', v_src_pct
      ),
      'target', jsonb_build_object('status', v_tgt_status, 'pct_complete', v_tgt_pct),
      'in_kind', jsonb_build_object('lines_moved', v_in_kind_lines, 'arrangement', v_in_kind_deal)
    );
  EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('ok', false, 'code', 'migrate_failed', 'error', SQLERRM);
  END;
END;
$function$;
