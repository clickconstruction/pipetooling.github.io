SET lock_timeout = '3s';
-- Keep office assignments out of the firm portal's explicit column list and shared meta.
ALTER TABLE public.legal_matter_entries
  ADD COLUMN IF NOT EXISTS action_owner_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS action_kind text CHECK (action_kind IN ('statutory','contractual','internal')),
  ADD COLUMN IF NOT EXISTS reminder_days integer CHECK (reminder_days IN (1,3,7,14,30));

CREATE INDEX IF NOT EXISTS legal_open_plans_by_day ON public.legal_matter_entries (occurred_on, id)
  WHERE kind = 'plan' AND voided_at IS NULL AND meta->>'done_at' IS NULL;

-- Match the office roster. A leaver or role change puts work back in triage.
CREATE OR REPLACE FUNCTION public.legal_action_eligible(u public.users, person boolean)
RETURNS boolean LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT COALESCE(u.archived_at IS NULL AND NOT u.is_sample AND NOT u.is_walk_tester
    AND NOT u.is_digital_twin AND u.login_attached_at IS NOT NULL
    AND (u.role = 'dev' OR (NOT person AND u.role IN ('assistant','controller','master_technician'))), false);
$$;
REVOKE ALL ON FUNCTION public.legal_action_eligible(public.users,boolean) FROM PUBLIC, anon, authenticated;

-- One transaction. Older callers keep the original plan signatures.
CREATE OR REPLACE FUNCTION public.legal_action_save(
  p_matter_id uuid, p_entry_id uuid, p_on date, p_body text, p_notes text,
  p_owner_id uuid, p_kind text, p_days integer, p_deadline_key text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  m public.legal_matters%ROWTYPE;
  result jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.legal_office_can_read() OR NOT EXISTS
    (SELECT FROM public.users u WHERE u.id = auth.uid() AND u.archived_at IS NULL)
  THEN RETURN jsonb_build_object('error','Not authorized'); END IF;
  SELECT * INTO m FROM public.legal_matters
    WHERE id = p_matter_id AND (kind = 'account' OR public.is_dev()) FOR SHARE;
  IF NOT FOUND OR m.closed_at IS NOT NULL OR m.stage = 'written_down' THEN
    RETURN jsonb_build_object('error','Open an active matter to plan a step.');
  END IF;
  IF NOT EXISTS (SELECT FROM public.users u WHERE u.id = p_owner_id AND public.legal_action_eligible(u,m.kind = 'person')) THEN
    RETURN jsonb_build_object('error','Choose an active office owner with access to this matter.');
  END IF;
  IF p_on IS NULL OR COALESCE(trim(p_body),'') = '' OR COALESCE(p_kind,'') NOT IN ('statutory','contractual','internal')
    OR COALESCE(p_days,0) NOT IN (1,3,7,14,30) THEN
    RETURN jsonb_build_object('error','Check the day, step, date type and reminder.');
  END IF;
  IF p_entry_id IS NULL THEN
    result := public.legal_plan_add(m.id,p_on,p_body,p_notes,'office',p_deadline_key);
  ELSE
    PERFORM 1 FROM public.legal_matter_entries WHERE id = p_entry_id AND matter_id = m.id
      AND kind = 'plan' AND voided_at IS NULL AND meta->>'done_at' IS NULL FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('error','This step is no longer open. Refresh the list.'); END IF;
    result := public.legal_plan_update(p_entry_id,p_on,p_body,p_notes,'office',p_deadline_key);
  END IF;
  IF result ? 'error' THEN RETURN result; END IF;
  UPDATE public.legal_matter_entries SET action_owner_id = p_owner_id, action_kind = p_kind, reminder_days = p_days
    WHERE id = (result->>'entry_id')::uuid AND matter_id = m.id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Planned step could not be assigned'; END IF;
  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.legal_action_save(uuid,uuid,date,text,text,uuid,text,integer,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.legal_action_save(uuid,uuid,date,text,text,uuid,text,integer,text) TO authenticated;

-- Compute once per read, independent of browser timezone. Summary has counts only.
-- An aggregate avoids a silent PostgREST row cap on the cross-matter list.
CREATE OR REPLACE FUNCTION public.legal_action_feed(p_summary boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  actor uuid := auth.uid();
  dev boolean := public.is_dev();
  today date := public.app_today();
  result jsonb;
BEGIN
  IF actor IS NULL OR NOT public.legal_office_can_read() OR NOT EXISTS
    (SELECT FROM public.users u WHERE u.id = actor AND u.archived_at IS NULL)
  THEN RETURN jsonb_build_object('error','Not authorized'); END IF;
  WITH steps AS (
    SELECT e.id, m.id AS matter_id, m.payer_name, m.payer_key, m.kind = 'person' AS personal,
      e.body, e.meta->>'notes' AS notes, e.meta->>'deadline_key' AS deadline_key,
      e.occurred_on AS due, e.action_kind, COALESCE(e.reminder_days,7) AS days,
      u.id AS owner_id, u.name AS owner_name, e.occurred_on - today AS remaining
    FROM public.legal_matter_entries e JOIN public.legal_matters m ON m.id = e.matter_id
    LEFT JOIN public.users u ON u.id = e.action_owner_id AND public.legal_action_eligible(u,m.kind = 'person')
    WHERE e.kind = 'plan' AND e.voided_at IS NULL AND e.meta->>'done_at' IS NULL
      AND m.closed_at IS NULL AND m.stage <> 'written_down' AND (m.kind = 'account' OR dev)
  )
  SELECT jsonb_build_object('today',today,
    'count',count(*) FILTER (WHERE remaining <= days),
    'overdue',count(*) FILTER (WHERE remaining < 0),
    'todayCount',count(*) FILTER (WHERE remaining = 0),
    'unassigned',count(*) FILTER (WHERE owner_id IS NULL),
    'items',CASE WHEN p_summary THEN NULL ELSE COALESCE(jsonb_agg(to_jsonb(s) ORDER BY due,id),'[]'::jsonb) END)
  INTO result FROM steps s WHERE NOT p_summary OR ((owner_id = actor OR owner_id IS NULL) AND remaining <= days);
  IF NOT p_summary THEN
    result := result || jsonb_build_object('matters', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.payer_name, 'personal', m.kind = 'person')
        ORDER BY m.payer_name,m.id),'[]'::jsonb)
      FROM public.legal_matters m WHERE m.closed_at IS NULL AND m.stage <> 'written_down'
        AND (m.kind = 'account' OR dev)
    ));
  END IF;
  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.legal_action_feed(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.legal_action_feed(boolean) TO authenticated;
