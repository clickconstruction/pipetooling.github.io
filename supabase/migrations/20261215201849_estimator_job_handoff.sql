SET lock_timeout = '3s';

-- No new permissions on ledger, payroll, clock, customers or historical notes.
CREATE SCHEMA IF NOT EXISTS job_handoff_private;
REVOKE ALL ON SCHEMA job_handoff_private FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE IF NOT EXISTS job_handoff_private.estimator_links (
  job_id uuid REFERENCES public.jobs_ledger(id) ON DELETE CASCADE,
  estimator uuid REFERENCES public.users(id) ON DELETE CASCADE,
  through_day date NOT NULL, PRIMARY KEY(job_id,estimator)
);
CREATE TABLE IF NOT EXISTS job_handoff_private.site_entry (
  job_id uuid PRIMARY KEY REFERENCES public.jobs_ledger(id) ON DELETE CASCADE,
  revision uuid NOT NULL DEFAULT gen_random_uuid(),
  vault_id uuid NOT NULL UNIQUE,
  entrance text NOT NULL, through_day date NOT NULL
);
-- The note stays in the ordinary job thread. Only IDs recorded here reach the new view.
CREATE TABLE IF NOT EXISTS job_handoff_private.handoff_event (
  actor uuid NOT NULL, request_id uuid NOT NULL, job_id uuid NOT NULL,
  action text NOT NULL, subject uuid, created_at timestamptz NOT NULL DEFAULT now(),
  note_id uuid REFERENCES public.jobs_ledger_thread_notes(id) ON DELETE SET NULL,
  PRIMARY KEY(actor,request_id)
);
CREATE INDEX IF NOT EXISTS handoff_event_job ON job_handoff_private.handoff_event(job_id,created_at DESC);
CREATE INDEX IF NOT EXISTS handoff_event_note ON job_handoff_private.handoff_event(note_id) WHERE note_id IS NOT NULL;
ALTER TABLE job_handoff_private.estimator_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_handoff_private.site_entry ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_handoff_private.handoff_event ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON job_handoff_private.estimator_links,job_handoff_private.site_entry,job_handoff_private.handoff_event
  FROM PUBLIC, anon, authenticated, service_role;
DO $policies$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['estimator_links','site_entry','handoff_event'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS handoff_private ON job_handoff_private.%I',t);
    EXECUTE format('CREATE POLICY handoff_private ON job_handoff_private.%I FOR ALL USING (false) WITH CHECK (false)',t);
  END LOOP;
END $policies$;

CREATE OR REPLACE FUNCTION job_handoff_private.retire_site_entry() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  DELETE FROM vault.secrets WHERE id=OLD.vault_id;
  RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION job_handoff_private.retire_site_entry() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS retire_site_entry ON job_handoff_private.site_entry;
CREATE TRIGGER retire_site_entry AFTER DELETE ON job_handoff_private.site_entry
  FOR EACH ROW EXECUTE FUNCTION job_handoff_private.retire_site_entry();

-- Never carry an entrance or an office delegation across a site change or closed/reopened job.
CREATE OR REPLACE FUNCTION job_handoff_private.reset_job_handoff() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  DELETE FROM job_handoff_private.site_entry WHERE job_id=OLD.id;
  DELETE FROM job_handoff_private.estimator_links WHERE job_id=OLD.id;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION job_handoff_private.reset_job_handoff() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS reset_job_handoff ON public.jobs_ledger;
CREATE TRIGGER reset_job_handoff AFTER UPDATE OF job_address,customer_address_id,customer_id,status,billing_only
ON public.jobs_ledger FOR EACH ROW WHEN (
  OLD.job_address IS DISTINCT FROM NEW.job_address OR OLD.customer_address_id IS DISTINCT FROM NEW.customer_address_id
  OR OLD.customer_id IS DISTINCT FROM NEW.customer_id OR NEW.billing_only
  OR (OLD.status IS DISTINCT FROM NEW.status AND NEW.status NOT IN ('waiting','working'))
) EXECUTE FUNCTION job_handoff_private.reset_job_handoff();

-- Authorization always checks the civil day, even if cleanup is delayed.
DO $schedule$
BEGIN
  IF EXISTS (SELECT FROM pg_extension WHERE extname='pg_cron') THEN
    PERFORM cron.schedule('retire-job-entries','17 * * * *',
      'DELETE FROM job_handoff_private.site_entry WHERE through_day < public.app_today();
       DELETE FROM job_handoff_private.estimator_links WHERE through_day < public.app_today();');
  END IF;
END $schedule$;

CREATE OR REPLACE FUNCTION job_handoff_private.estimator_job_allowed(p_job uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog,pg_temp AS $$
  SELECT public.is_job_people(p_job) OR EXISTS (
    SELECT FROM job_handoff_private.estimator_links l WHERE l.estimator=auth.uid() AND l.job_id=p_job
    AND l.through_day >= public.app_today()
  )
$$;
REVOKE ALL ON FUNCTION job_handoff_private.estimator_job_allowed(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.estimator_jobs(p_query text DEFAULT '',p_history boolean DEFAULT false,
  p_offset int DEFAULT 0,p_bid uuid DEFAULT NULL,p_customer uuid DEFAULT NULL,p_development uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  IF auth.uid() IS NULL OR public.caller_is_archived() OR public.is_digital_twin() OR public.is_read_only()
    OR NOT EXISTS (SELECT FROM public.users WHERE id=auth.uid() AND role='estimator') THEN
    RAISE EXCEPTION 'My jobs is unavailable for this account.' USING ERRCODE='42501';
  END IF;
  RETURN (SELECT coalesce(jsonb_agg(rows),'[]'::jsonb) FROM (
    SELECT j.id,coalesce(nullif(trim(j.hcp_number),''),j.click_number) AS number,
      j.job_name AS name,j.job_address AS address,j.customer_name AS customer,
      j.status IN ('working','waiting') AS active,j.status='working' AS working
    FROM public.jobs_ledger j LEFT JOIN public.bids b ON b.id=j.bid_id
    WHERE NOT j.billing_only AND j.job_name !~* '^\s*zz' AND coalesce(j.customer_name,'') !~* '^\s*zz'
      AND (j.status NOT IN ('working','waiting'))=p_history
      AND (p_bid IS NULL OR j.bid_id=p_bid)
      AND (p_customer IS NULL OR p_customer IN (j.customer_id,j.gc_customer_id))
      AND (p_development IS NULL OR j.development_id=p_development)
      AND (trim(coalesce(p_query,''))='' OR
        strpos(lower(concat_ws(' ',j.job_name,j.job_address,j.customer_name,'J'||j.hcp_number,
          'J'||j.click_number,b.bid_number,b.gc_contact_name)),lower(trim(p_query)))>0
        OR EXISTS (SELECT FROM public.estimates e WHERE e.job_ledger_id=j.id AND e.status='customer_accepted'
          AND e.doc_kind IS DISTINCT FROM 'change_order' AND lower('E'||e.estimate_number)=lower(trim(p_query))))
      AND job_handoff_private.estimator_job_allowed(j.id) AND NOT public.job_shut_to_me(j.id)
    ORDER BY j.created_at DESC NULLS LAST,j.id LIMIT 26 OFFSET greatest(0,p_offset)
  ) rows);
END $$;
REVOKE ALL ON FUNCTION public.estimator_jobs(text,boolean,int,uuid,uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.estimator_jobs(text,boolean,int,uuid,uuid,uuid) TO authenticated;

-- Only a currently assigned team member or a worker dispatched for today can reveal.
-- The note policy intentionally has broader historical reach and is unchanged here.
CREATE OR REPLACE FUNCTION public.job_handoff(p_job uuid,p_action text DEFAULT 'read',p_data jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE
  actor_id uuid := auth.uid(); seat text; office boolean; estimating boolean;
  j public.jobs_ledger%ROWTYPE; entry job_handoff_private.site_entry%ROWTYPE;
  d date := public.app_today(); active boolean; who uuid; until_day date; request uuid;
  msg text; note uuid; sid uuid; result jsonb; next_day date; next_time time;
BEGIN
  IF actor_id IS NULL OR public.caller_is_archived() OR public.is_digital_twin() OR public.is_read_only()
    OR public.job_shut_to_me(p_job) THEN RETURN NULL; END IF;
  SELECT role::text INTO seat FROM public.users WHERE id=actor_id;
  IF seat IS NULL THEN RETURN NULL; END IF;
  office := seat IN ('dev','master_technician','assistant','controller');
  estimating := seat='estimator';
  IF p_action='read' THEN
    SELECT * INTO j FROM public.jobs_ledger WHERE id=p_job;
  ELSE
    SELECT * INTO j FROM public.jobs_ledger WHERE id=p_job FOR UPDATE;
  END IF;
  IF j.id IS NULL OR j.billing_only OR j.job_name ~* '^\s*zz' OR coalesce(j.customer_name,'') ~* '^\s*zz' THEN RETURN NULL; END IF;
  active := j.status IN ('waiting','working');
  IF estimating THEN
    IF NOT job_handoff_private.estimator_job_allowed(p_job) THEN RETURN NULL; END IF;
  ELSIF NOT office THEN
    IF NOT active OR seat NOT IN ('helpers','subcontractor','primary','superintendent')
      OR NOT (EXISTS (SELECT FROM public.jobs_ledger_team_members WHERE user_id=actor_id AND job_id=p_job)
        OR EXISTS (SELECT FROM public.job_schedule_blocks WHERE assignee_user_id=actor_id AND job_id=p_job AND work_date=d))
      THEN RETURN NULL; END IF;
  END IF;

  SELECT * INTO entry FROM job_handoff_private.site_entry WHERE job_id=p_job AND through_day>=d AND active;
  IF p_action='read' THEN
    result := jsonb_build_object('active',active,'today',d,'access',
      CASE WHEN entry.revision IS NOT NULL THEN jsonb_build_object(
        'revision',entry.revision,'entrance',entry.entrance,'until',entry.through_day) END);
    IF office AND active THEN
      result := result || jsonb_build_object('estimators',coalesce((
        SELECT jsonb_agg(jsonb_build_object('id',u.id,'name',u.name,'until',l.through_day) ORDER BY u.name,u.id)
        FROM public.users u LEFT JOIN job_handoff_private.estimator_links l ON l.estimator=u.id
          AND l.job_id=p_job AND l.through_day>=d
        WHERE u.role='estimator' AND u.archived_at IS NULL AND NOT u.read_only AND NOT u.is_digital_twin
        ),'[]'::jsonb));
    END IF;
    IF NOT estimating THEN RETURN result; END IF;

    SELECT b.work_date,b.time_start INTO next_day,next_time FROM public.job_schedule_blocks b
      WHERE b.job_id=p_job AND (b.work_date>d OR (b.work_date=d AND b.time_end>(now() AT TIME ZONE 'America/Chicago')::time))
      AND active ORDER BY b.work_date,b.time_start LIMIT 1;
    RETURN result || jsonb_build_object(
      'id',j.id,'number',coalesce(nullif(trim(j.hcp_number),''),j.click_number),'name',j.job_name,
      'address',j.job_address,'customer',j.customer_name,'working',j.status='working',
      'manager',(SELECT name FROM public.users WHERE id=j.account_manager_user_id),
      'contact',(SELECT gc_contact_name FROM public.bids WHERE id=j.bid_id),
      'service',(SELECT name FROM public.service_types WHERE id=j.service_type_id),
      'bid',(SELECT bid_number FROM public.bids WHERE id=j.bid_id),
      'estimate',(SELECT estimate_number FROM public.estimates WHERE job_ledger_id=j.id
        AND status='customer_accepted' AND doc_kind IS DISTINCT FROM 'change_order' ORDER BY created_at LIMIT 1),
      'nextDay',next_day,'nextTime',to_char(next_time,'FMHH12:MI am'),
      'people',(
        WITH last_work AS (
          SELECT user_id,max(work_date) AS worked FROM public.clock_sessions
          WHERE job_ledger_id=p_job AND work_date<=d AND clocked_out_at IS NOT NULL
            AND rejected_at IS NULL AND revoked_at IS NULL GROUP BY user_id
        ), team AS (SELECT user_id FROM public.jobs_ledger_team_members WHERE job_id=p_job),
        planned AS (SELECT DISTINCT assignee_user_id AS user_id FROM public.job_schedule_blocks
          WHERE job_id=p_job AND work_date=next_day AND time_start=next_time),
        people AS (SELECT user_id FROM team UNION SELECT user_id FROM planned UNION SELECT user_id FROM last_work)
        SELECT coalesce(jsonb_agg(jsonb_build_object('id',u.id,'name',u.name,'last',w.worked,
          'assigned',t.user_id IS NOT NULL,'planned',b.user_id IS NOT NULL)
          ORDER BY (b.user_id IS NOT NULL) DESC,(t.user_id IS NOT NULL) DESC,u.name,u.id),'[]'::jsonb)
          FROM people x JOIN public.users u ON u.id=x.user_id LEFT JOIN last_work w ON w.user_id=x.user_id
          LEFT JOIN team t ON t.user_id=x.user_id LEFT JOIN planned b ON b.user_id=x.user_id
      ),'notes',(SELECT coalesce(jsonb_agg(n),'[]'::jsonb) FROM (
        SELECT a.id,a.created_at AS stamp,u.name,a.body FROM job_handoff_private.handoff_event h
          JOIN public.jobs_ledger_thread_notes a ON a.id=h.note_id AND a.job_id=h.job_id
          LEFT JOIN public.users u ON u.id=a.author_user_id
          WHERE h.job_id=p_job ORDER BY a.created_at DESC,a.id LIMIT 50
      ) n));
  END IF;

  IF NOT active OR p_action IS NULL OR p_action NOT IN ('post','save','remove','reveal','assign','revoke')
    OR (p_action='reveal' AND estimating) OR (p_action IN ('assign','revoke') AND NOT office)
    OR (p_action IN ('save','remove') AND NOT (office OR estimating)) THEN RETURN NULL; END IF;
  request := (p_data->>'request')::uuid;
  IF request IS NULL THEN RETURN NULL; END IF;
  IF EXISTS (SELECT FROM job_handoff_private.handoff_event WHERE actor=actor_id AND request_id=request) THEN
    IF p_action<>'reveal' AND EXISTS (SELECT FROM job_handoff_private.handoff_event
      WHERE actor=actor_id AND request_id=request AND job_id=p_job AND action=p_action) THEN
      RETURN '{"ok":true}'; END IF;
    RETURN NULL;
  END IF;

  IF p_action IN ('save','remove','reveal') THEN
    IF entry.revision IS DISTINCT FROM (p_data->>'revision')::uuid THEN
      RAISE EXCEPTION 'Site access changed. Refresh this job.'; END IF;
    IF p_action='reveal' THEN
      IF entry.revision IS NULL THEN RETURN NULL; END IF;
      SELECT jsonb_build_object('value',decrypted_secret) INTO result FROM vault.decrypted_secrets WHERE id=entry.vault_id;
      IF result IS NULL THEN RETURN NULL; END IF;
    ELSE
      DELETE FROM job_handoff_private.site_entry WHERE job_id=p_job;
      IF p_action='save' THEN
        until_day := (p_data->>'until')::date;
        IF until_day IS NULL OR until_day NOT BETWEEN d AND d+6 OR
          coalesce(p_data->>'entrance','') NOT IN ('Side door','Front door','Gate','Lockbox','Garage','Other entrance')
          OR length(trim(coalesce(p_data->>'value',''))) NOT BETWEEN 1 AND 32 THEN
          RAISE EXCEPTION 'Check the entrance, code and expiration date.'; END IF;
        sid := vault.create_secret(trim(p_data->>'value'),'job_entry_'||gen_random_uuid()::text,'Temporary site entry');
        INSERT INTO job_handoff_private.site_entry(job_id,vault_id,entrance,through_day)
          VALUES(p_job,sid,p_data->>'entrance',until_day);
        msg := 'Site access updated. Check Site access in Job Mode before arrival.';
      ELSE
        IF entry.revision IS NULL THEN RETURN NULL; END IF;
        msg := 'Site access removed. Contact Dispatch for entry.';
      END IF;
    END IF;
  ELSIF p_action IN ('assign','revoke') THEN
    who := (p_data->>'estimator')::uuid;
    IF NOT EXISTS (SELECT FROM public.users WHERE id=who AND role='estimator' AND archived_at IS NULL
      AND NOT read_only AND NOT is_digital_twin) THEN RETURN NULL; END IF;
    IF p_action='assign' THEN
      INSERT INTO job_handoff_private.estimator_links(job_id,estimator,through_day) VALUES (p_job,who,d+6)
        ON CONFLICT(job_id,estimator) DO UPDATE SET through_day=excluded.through_day;
    ELSE
      DELETE FROM job_handoff_private.estimator_links WHERE job_id=p_job AND estimator=who;
    END IF;
  ELSE
    msg := trim(p_data->>'body');
    IF msg IS NULL OR length(msg) NOT BETWEEN 1 AND 600 OR msg !~ '[^[:space:]]' OR
      msg ~* '\m(pin|password|passcode|keypad|combination|lock\s?box|(door|gate|alarm|entry|access)\s*code)\M|\m([0-9][ *#-]?){4,}' THEN
      RAISE EXCEPTION 'Check your note. Keep entry codes in Site access.'; END IF;
  END IF;
  IF msg IS NOT NULL THEN
    INSERT INTO public.jobs_ledger_thread_notes(job_id,author_user_id,body)
      VALUES(p_job,actor_id,msg) RETURNING id INTO note;
  END IF;
  INSERT INTO job_handoff_private.handoff_event(actor,request_id,job_id,action,subject,note_id)
    VALUES(actor_id,request,p_job,p_action,who,note);
  RETURN coalesce(result,'{"ok":true}'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.job_handoff(uuid,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.job_handoff(uuid,text,jsonb) TO authenticated;

SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
