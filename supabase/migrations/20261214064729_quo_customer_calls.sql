SET lock_timeout = '3s';

CREATE OR REPLACE FUNCTION public.log_call(
  p_contact_id uuid,
  p_said text,
  p_day date DEFAULT NULL,
  p_day_words text DEFAULT NULL,
  p_job_kind text DEFAULT NULL,
  p_job_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me uuid := public.follow_up_press('log a call');
  v_said text := btrim(coalesce(p_said, ''));
  v_words text := nullif(btrim(coalesce(p_day_words, '')), '');
  v_name text;
  v_first text;
  v_id uuid;
BEGIN
  IF v_said = '' THEN
    RAISE EXCEPTION 'Write what they said first.' USING ERRCODE = 'P0001';
  END IF;
  IF p_day IS NOT NULL AND v_words IS NOT NULL THEN
    RAISE EXCEPTION 'A day is a date or the words typed, not both.' USING ERRCODE = 'P0001';
  END IF;
  IF v_words IS NOT NULL AND length(v_words) > 80 THEN
    RAISE EXCEPTION 'Keep the day to 80 letters.' USING ERRCODE = 'P0001';
  END IF;
  PERFORM 1 FROM public.contacts WHERE id = p_contact_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That conversation is not there.' USING ERRCODE = 'P0001';
  END IF;
  PERFORM public.contact_job_check(p_job_kind, p_job_id);
  -- The line names them as the thread does, by first name: a title ("Dr. Priya Raman") is skipped, and a number
  -- nobody has named stays whole.
  v_name := btrim(coalesce(public.contact_display_name(p_contact_id), ''));
  v_first := CASE
    WHEN v_name = '' THEN 'them'
    WHEN v_name ~ '\d' THEN v_name
    WHEN split_part(v_name, ' ', 1) ~ '\.$' AND split_part(v_name, ' ', 2) <> '' THEN split_part(v_name, ' ', 2)
    ELSE split_part(v_name, ' ', 1)
  END;
  INSERT INTO public.messages (contact_id, channel, direction, who_user_id, who_text, body, bid_id, project_id, jobs_ledger_id)
  VALUES (
    p_contact_id, 'call', 'out', v_me, public.follow_up_user_name(v_me),
    'Called ' || v_first || '. They said: ' || v_said,
    CASE WHEN p_job_kind = 'bid' THEN p_job_id END,
    CASE WHEN p_job_kind = 'project' THEN p_job_id END,
    CASE WHEN p_job_kind = 'pipeline' THEN p_job_id END)
  RETURNING id INTO v_id;
  IF p_day IS NOT NULL OR v_words IS NOT NULL THEN
    INSERT INTO public.message_promises (message_id, kind, state, day, day_words, decided_by, decided_at)
    VALUES (v_id, 'said', 'written', p_day, v_words, v_me, clock_timestamp());
  END IF;
  RETURN v_id;
END;
$$;
COMMENT ON FUNCTION public.log_call(uuid,text,date,text,text,uuid) IS
  'Log a call and its promise. Only a deliberate task selection settles a commitment.';
-- Older webhooks can run during the rollout. A provider event is never a task selection.
CREATE OR REPLACE FUNCTION public.call_tasks_close_by_call(p_contact uuid, p_message uuid)
RETURNS integer LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$ SELECT 0 $$;
REVOKE ALL ON FUNCTION public.call_tasks_close_by_call(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.call_tasks_close_by_call(uuid,uuid) TO service_role;
COMMENT ON FUNCTION public.call_tasks_close_by_call(uuid,uuid) IS 'Compatibility only. Never closes a task.';
COMMENT ON TABLE public.call_tasks IS 'Open calls by person, step and job. The office closes one selected task at a time.';

-- Keep the existing unique open (person, step, job) key. A switch from missed
-- to voicemail, an attachment update, or a replay must never reopen a task.
CREATE OR REPLACE FUNCTION public.quo_ring_task() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.quo_id IS NULL OR NEW.history OR NEW.direction <> 'in' OR NEW.channel NOT IN ('missed','voicemail')
    OR (TG_OP = 'UPDATE' AND OLD.channel IN ('missed','voicemail')) THEN RETURN NEW; END IF;
  -- Serialize callback writers while allowing concurrent message foreign key checks.
  PERFORM 1 FROM public.contacts WHERE id = NEW.contact_id FOR NO KEY UPDATE;
  INSERT INTO public.call_tasks(contact_id,step_key,jobs_ledger_id,bid_id,project_id,due_on,what,made_at)
  VALUES (NEW.contact_id, 'quo_callback:' || coalesce(NEW.mailbox,'unknown'), NEW.jobs_ledger_id, NEW.bid_id, NEW.project_id,
    public.app_today(), CASE WHEN NEW.channel='voicemail' THEN 'Return voicemail' ELSE 'Return missed call' END, NEW.at)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.quo_ring_task() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS quo_ring_task ON public.messages;
CREATE TRIGGER quo_ring_task AFTER INSERT OR UPDATE OF channel ON public.messages
FOR EACH ROW WHEN (NEW.channel IN ('missed','voicemail') AND NEW.quo_id IS NOT NULL)
EXECUTE FUNCTION public.quo_ring_task();

-- A technician sees only a short status for this job. The contact comes from
-- the job on the server and cannot be supplied by the caller.
CREATE OR REPLACE FUNCTION public.quo_field_callback(p_job uuid, p_ask boolean DEFAULT false)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  who uuid := auth.uid();
  person uuid;
  customer uuid;
  t public.call_tasks%ROWTYPE;
BEGIN
  IF who IS NULL OR public.caller_is_archived() OR NOT coalesce(public.messages_tech_on_job(p_job),false) THEN
    RAISE EXCEPTION 'Only a technician on this job can ask for a call.' USING ERRCODE='42501';
  END IF;
  IF p_ask AND (public.is_read_only() OR public.is_digital_twin()) THEN
    RAISE EXCEPTION 'This account cannot request a call.' USING ERRCODE='42501';
  END IF;
  SELECT customer_id INTO customer FROM public.jobs_ledger WHERE id=p_job FOR SHARE;
  IF customer IS NULL THEN RETURN 'unavailable'; END IF;
  IF p_ask THEN
    person := public.contact_for_job(p_job);
    PERFORM 1 FROM public.contacts WHERE id=person AND customer_id=customer FOR NO KEY UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Check the customer on this job.'; END IF;
  ELSE
    SELECT id INTO person FROM public.contacts WHERE customer_id=customer AND kind='customer' AND name IS NULL LIMIT 1;
  END IF;
  SELECT * INTO t FROM public.call_tasks WHERE contact_id=person AND jobs_ledger_id=p_job
    AND step_key='quo_callback:team' ORDER BY done_at NULLS FIRST, made_at DESC LIMIT 1;
  IF t.id IS NOT NULL AND t.done_at IS NULL THEN
    IF p_ask AND t.made_by IS NULL THEN
      UPDATE public.call_tasks SET made_by=who, what='Field request · ' || t.what WHERE id=t.id AND done_at IS NULL;
    END IF;
    RETURN 'pending';
  END IF;
  IF NOT p_ask THEN RETURN CASE WHEN t.done_how IN ('called','call') THEN 'called' WHEN t.done_how='skipped' THEN 'closed' ELSE 'ready' END; END IF;
  INSERT INTO public.call_tasks(contact_id,step_key,jobs_ledger_id,due_on,what,made_by)
  VALUES(person,'quo_callback:team',p_job,public.app_today(),'Field request · Call the customer',who) ON CONFLICT DO NOTHING;
  RETURN 'pending';
END;
$$;
REVOKE ALL ON FUNCTION public.quo_field_callback(uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.quo_field_callback(uuid,boolean) TO authenticated;

-- Search the whole retained history, including numbers and unassigned callers.
-- No recordings, transcripts or message bodies leave the database in this list.
CREATE OR REPLACE FUNCTION public.quo_call_log(p_filter jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  q text := lower(trim(left(coalesce(p_filter->>'q',''),120)));
  digits text := regexp_replace(q,'[^0-9]','','g');
  since_at timestamptz := (p_filter->>'since')::timestamptz;
  before_at timestamptz := (p_filter->>'before')::timestamptz;
  cursor_at timestamptz := (p_filter->>'at')::timestamptz;
  cursor_id uuid := (p_filter->>'id')::uuid;
BEGIN
  IF auth.uid() IS NULL OR public.caller_is_archived() OR NOT coalesce(public.is_master_or_dev(),false)
     OR public.is_read_only() OR public.is_digital_twin() THEN
    RAISE EXCEPTION 'Only the owner or a developer can open the call log.' USING ERRCODE='42501';
  END IF;
  RETURN (SELECT coalesce(jsonb_agg(r ORDER BY r.at DESC, r.id DESC),'[]'::jsonb)
    FROM (
      SELECT m.id,m.at,m.contact_id,coalesce(nullif(public.contact_display_name(c.id),''),ch.value,'Unknown caller') AS name,
        ch.value AS phone,m.direction,m.channel,m.mailbox,m.who_text AS handler,
        m.duration_seconds AS seconds, m.quo_id IS NULL AS manual, m.jobs_ledger_id AS job_id,
        concat_ws(' ',nullif(j.hcp_number,''),nullif(j.click_number,''),j.job_name) AS job
      FROM public.messages m
      JOIN public.contacts c ON c.id=m.contact_id
      LEFT JOIN public.contact_channels ch ON ch.id=m.channel_id AND ch.contact_id=m.contact_id
      LEFT JOIN public.jobs_ledger j ON j.id=m.jobs_ledger_id
      WHERE m.channel IN ('call','missed','voicemail') AND m.direction IN ('in','out')
        AND (since_at IS NULL OR m.at>=since_at) AND (before_at IS NULL OR m.at<before_at)
        AND (cursor_at IS NULL OR (m.at,m.id)<(cursor_at,cursor_id))
        AND (p_filter->>'direction' IS NULL OR m.direction=p_filter->>'direction')
        AND (p_filter->>'line' IS NULL OR m.mailbox=p_filter->>'line')
        AND (p_filter->>'kind' IS NULL OR m.channel=p_filter->>'kind')
        AND (q='' OR strpos(lower(concat_ws(' ',public.contact_display_name(c.id),ch.value,m.who_text,j.job_name,j.click_number,j.hcp_number,m.mailbox)),q)>0
          OR (digits<>'' AND q !~ '[a-z]' AND strpos(regexp_replace(ch.value,'[^0-9]','','g'),digits)>0))
      ORDER BY m.at DESC, m.id DESC LIMIT 51
    ) r);
END;
$$;
REVOKE ALL ON FUNCTION public.quo_call_log(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.quo_call_log(jsonb) TO authenticated;
CREATE INDEX IF NOT EXISTS messages_phone_log_at ON public.messages(at DESC,id DESC) WHERE channel IN ('call','missed','voicemail');


-- Dashboard and Messages use the same tasks. A field request cannot expose
-- office notes to the technician. The read runs under the caller's RLS.
CREATE OR REPLACE FUNCTION public.quo_attention(p_job uuid DEFAULT NULL, p_contact uuid DEFAULT NULL, p_since timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR public.caller_is_archived() OR NOT coalesce(public.gc_office_team(),false) THEN
    RAISE EXCEPTION 'Only the office can review callbacks.' USING ERRCODE='42501';
  END IF;
  RETURN jsonb_build_object(
    'tasks', (SELECT coalesce(jsonb_agg(r ORDER BY r.made_at, r.id),'[]'::jsonb) FROM (
      SELECT t.id,t.what,t.contact_id,t.made_at,t.due_on,t.jobs_ledger_id AS job_id,t.step_key,
        public.contact_display_name(c.id) AS name, u.name AS owner, maker.name AS requester,
        coalesce(j.job_name,t.bid_id::text,t.project_id::text) AS job,
        concat_ws(' ',j.hcp_number,j.click_number) AS number
      FROM public.call_tasks t JOIN public.contacts c ON c.id=t.contact_id
      LEFT JOIN public.users u ON u.id=c.has_user_id
      LEFT JOIN public.users maker ON maker.id=t.made_by
      LEFT JOIN public.jobs_ledger j ON j.id=t.jobs_ledger_id
      WHERE t.done_at IS NULL AND (p_job IS NULL OR t.jobs_ledger_id=p_job)
        AND (p_contact IS NULL OR t.contact_id=p_contact)
        AND (p_job IS NOT NULL OR p_contact IS NOT NULL OR starts_with(t.step_key,'quo_callback:'))
      ORDER BY t.made_at,t.id
    ) r),
    'failed', (SELECT coalesce(jsonb_agg(r ORDER BY r.at DESC),'[]'::jsonb) FROM (
      SELECT m.id,m.at,m.mailbox,m.contact_id,public.contact_display_name(m.contact_id) AS name
      FROM public.messages m WHERE m.channel='text' AND m.direction='out' AND m.delivery IN ('failed','undelivered')
        AND NOT m.history AND (p_job IS NULL OR m.jobs_ledger_id=p_job)
        AND (p_contact IS NULL OR m.contact_id=p_contact)
        AND m.at>=now()-interval '7 days'
        AND NOT EXISTS (SELECT 1 FROM public.messages d WHERE d.contact_id=m.contact_id
          AND d.channel_id IS NOT DISTINCT FROM m.channel_id AND d.mailbox IS NOT DISTINCT FROM m.mailbox
          AND d.jobs_ledger_id IS NOT DISTINCT FROM m.jobs_ledger_id AND d.bid_id IS NOT DISTINCT FROM m.bid_id
          AND d.project_id IS NOT DISTINCT FROM m.project_id AND d.direction='out' AND d.channel='text'
          AND d.delivery='delivered' AND d.body=m.body AND d.at>m.at)
    ) r),
    'week', CASE WHEN p_since IS NOT NULL THEN (
      SELECT jsonb_build_object('missed',count(*) FILTER (WHERE direction='in' AND channel IN ('missed','voicemail')),
        'outgoing',count(*) FILTER (WHERE direction='out' AND channel='call'),
        'returned',(SELECT count(*) FROM public.call_tasks WHERE made_at>=p_since AND starts_with(step_key,'quo_callback:') AND done_how='called'),
        'team',max(at) FILTER (WHERE mailbox='team' AND quo_id IS NOT NULL),
        'bids',max(at) FILTER (WHERE mailbox='bids' AND quo_id IS NOT NULL))
      FROM public.messages WHERE at>=p_since AND channel IN ('call','missed','voicemail','text') AND NOT history
    ) END
  );
END;
$$;
REVOKE ALL ON FUNCTION public.quo_attention(uuid,uuid,timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.quo_attention(uuid,uuid,timestamptz) TO authenticated;
CREATE INDEX IF NOT EXISTS messages_failed_text_at ON public.messages(at DESC) WHERE channel='text' AND direction='out' AND delivery IN ('failed','undelivered');
