SET lock_timeout = '3s';

-- Finding 1081 (punch list #494): the note a change order leaves on its job carries no amount.
--
-- apply_estimate_to_job leaves one note on the job's thread when the office puts a signed estimate or change order
-- on it. Since 20260820030000 that note read "Change order #52 applied: +$2,450.00 — <what changed>". The thread's
-- notes are read by the job's crew (jobs_ledger_thread_notes_select, the field branch through helper_on_job), so a
-- helper on the job read the price of the change in stored words. A teammate reads no money.
--
--   1. apply_estimate_to_job restated from 20261208213000_change_order_lines.sql by script, with one change: the
--      note reads "Change order #52 applied — <what changed>", with no amount. Its checks, its lines, its net, the
--      job's revenue and its answer are as they were. The amount is still on the paper itself, which the crew
--      cannot open.
--   2. The notes already stored in the old words lose their amount, by the same shape the function wrote: a note
--      that starts "Change order #N applied: +$…" or "Estimate #N applied: -$…". A note a person typed is not of
--      that shape and is not touched.
--
-- No CREATE TABLE. Idempotent: CREATE OR REPLACE, and the UPDATE finds nothing the second time. The UPDATE reaches a
-- handful of rows and fires the note count's trigger once for each.

CREATE OR REPLACE FUNCTION public.apply_estimate_to_job(p_estimate_id uuid, p_job_ledger_id uuid, p_fixtures jsonb DEFAULT '[]'::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  e public.estimates%ROWTYPE;
  j public.jobs_ledger%ROWTYPE;
  fixture_el jsonb;
  fname text;
  fcount numeric;
  fprice numeric(12, 2);
  fdesc text;
  fseq int;
  v_seq_base int := 0;
  v_fixture_inserts int := 0;
  v_net numeric(12, 2) := 0;
  v_row_ext numeric(12, 2);
  v_len int;
  idx int;
  v_doc_label text;
  v_body text;
BEGIN
  SELECT * INTO e FROM public.estimates WHERE id = p_estimate_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'estimate not found';
  END IF;

  -- Idempotent: already applied/linked → return the existing link.
  IF e.job_ledger_id IS NOT NULL THEN
    RETURN e.job_ledger_id;
  END IF;

  IF e.status IS DISTINCT FROM 'customer_accepted' THEN
    RAISE EXCEPTION 'estimate must be customer_accepted';
  END IF;

  IF NOT (
    (public.user_can_access_estimate(e) AND (NOT public.is_primary() OR public.primary_can_access_estimate(e.id)))
    OR public.superintendent_can_access_estimate(e)
  ) THEN
    RAISE EXCEPTION 'not authorized to apply this estimate';
  END IF;

  SELECT * INTO j FROM public.jobs_ledger WHERE id = p_job_ledger_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'job not found';
  END IF;

  -- one company (v2.2967): a change order applies to any job the caller can reach; no owner guard.

  SELECT COALESCE(MAX(f.sequence_order) + 1, 0)
  INTO v_seq_base
  FROM public.jobs_ledger_fixtures f
  WHERE f.job_id = p_job_ledger_id;

  IF p_fixtures IS NOT NULL AND jsonb_typeof(p_fixtures) = 'array' THEN
    v_len := jsonb_array_length(p_fixtures);
    idx := 0;
    WHILE idx < v_len LOOP
      BEGIN
        fixture_el := p_fixtures->idx;
        idx := idx + 1;

        fname := NULLIF(trim(COALESCE(fixture_el->>'name', '')), '');
        IF fname IS NULL THEN
          CONTINUE;
        END IF;

        fcount := NULL;
        IF fixture_el ? 'count' AND fixture_el->>'count' IS NOT NULL AND btrim(fixture_el->>'count') != '' THEN
          fcount := (fixture_el->>'count')::numeric;
        END IF;
        IF fcount IS NULL OR fcount <= 0 THEN
          fcount := 1;
        END IF;

        fprice := NULL;
        IF fixture_el ? 'line_unit_price' AND fixture_el->>'line_unit_price' IS NOT NULL AND btrim(fixture_el->>'line_unit_price') != '' THEN
          fprice := round((fixture_el->>'line_unit_price')::numeric, 2);
        END IF;

        fdesc := NULLIF(trim(COALESCE(fixture_el->>'line_description', '')), '');

        fseq := 0;
        IF fixture_el ? 'sequence_order' AND fixture_el->>'sequence_order' IS NOT NULL AND btrim(fixture_el->>'sequence_order') != '' THEN
          fseq := (fixture_el->>'sequence_order')::int;
        END IF;

        INSERT INTO public.jobs_ledger_fixtures (
          job_id,
          name,
          count,
          line_unit_price,
          line_description,
          sequence_order,
          source_estimate_id
        ) VALUES (
          p_job_ledger_id,
          fname,
          fcount,
          fprice,
          fdesc,
          v_seq_base + fseq,
          p_estimate_id
        );

        v_fixture_inserts := v_fixture_inserts + 1;
        v_row_ext := round(fcount * COALESCE(fprice, 0::numeric), 2);
        v_net := round(v_net + v_row_ext, 2);
      EXCEPTION
        WHEN OTHERS THEN
          CONTINUE;
      END;
    END LOOP;
  END IF;

  -- No usable line items → the accepted total IS the net.
  IF v_fixture_inserts = 0 THEN
    v_net := round(COALESCE(e.total_cents, 0)::numeric / 100.0, 2);
  END IF;

  UPDATE public.jobs_ledger
  SET revenue = round(COALESCE(revenue, 0::numeric) + v_net, 2)
  WHERE id = p_job_ledger_id;

  UPDATE public.estimates
  SET job_ledger_id = p_job_ledger_id
  WHERE id = p_estimate_id
    AND job_ledger_id IS NULL;

  -- Best-effort activity note; never fails the apply. It names the paper and the change, never an amount: the job's
  -- crew reads these notes, and a teammate reads no money (finding 1081).
  BEGIN
    v_doc_label := CASE WHEN e.doc_kind = 'change_order' THEN 'Change order' ELSE 'Estimate' END;
    v_body := v_doc_label || ' #' || e.estimate_number::text || ' applied'
      || CASE
           WHEN NULLIF(trim(COALESCE(e.change_order_fields->>'description_of_change', '')), '') IS NOT NULL
             THEN ' — ' || trim(e.change_order_fields->>'description_of_change')
           WHEN NULLIF(trim(COALESCE(e.title, '')), '') IS NOT NULL
             THEN ' — ' || trim(e.title)
           ELSE ''
         END;
    v_body := left(v_body, 2000);
    INSERT INTO public.jobs_ledger_thread_notes (job_id, author_user_id, body)
    VALUES (p_job_ledger_id, auth.uid(), v_body);
  EXCEPTION
    WHEN OTHERS THEN
      NULL;
  END;

  RETURN p_job_ledger_id;
END;
$function$;

COMMENT ON FUNCTION public.apply_estimate_to_job(uuid, uuid, jsonb) IS
  'Applies a customer_accepted estimate/change order to an EXISTING job: appends p_fixtures rows to jobs_ledger_fixtures (sequenced after existing, each naming its source estimate), moves jobs_ledger.revenue by the signed net (credits subtract; no rows -> estimate total), sets estimates.job_ledger_id, best-effort posts the "Change order #N applied - desc" thread note, which carries no amount since the job''s crew reads it (finding 1081). Idempotent: already-linked estimates return their link untouched.';

UPDATE public.jobs_ledger_thread_notes
SET body = regexp_replace(body, '^((Change order|Estimate) #[0-9]+ applied): [+-]\$[0-9,]+\.[0-9]{2}', '\1')
WHERE body ~ '^(Change order|Estimate) #[0-9]+ applied: [+-]\$[0-9,]+\.[0-9]{2}';
