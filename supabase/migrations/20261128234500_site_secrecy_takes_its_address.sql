SET lock_timeout = '3s';

-- Punch list #439, piece 4: a development's site also takes the jobs at its address (run 9's finding 36; the
-- person's call of 2026-11-28, relayed: "Should a secret site also take the jobs at its address? ... yes").
--
-- 20261127052337_site_secrecy.sql made a site a development or an address. A development's site reached the jobs
-- whose own development is that one, and never read an address. So a job at the same address that nobody put in the
-- development stayed open, and so did a new job made there with no development picked on its form. The development's
-- page already counts those jobs at its head, *N not in* the development, by the addresses its members share
-- (memberAddressKeys, src/lib/developments/overview.ts). This file gives the database the same idea of the place.
--
-- From here a development's site reaches:
--   a) the jobs in the development, as before, and
--   b) the jobs whose own address is one of the development's addresses: the cleaned key of any job or bid in the
--      development, with every key a Same place answer joins to it. A job in another development counts too: the
--      place is what is secret.
-- Only a key that opens on a street number is a development's address. A member written *TBD*, a city alone or a lot
-- with no number would otherwise shut every job in the company written the same way. Such a job is still reached
-- when it is in the development.
--
-- What it makes or restates:
--   1. site_secrecy_development_keys(uuid): new, internal. The address keys of a development's site.
--   2. site_secrecy_sync(uuid, uuid): restated. A development's site reads those keys beside its members.
--   3. site_secrecy_preview(uuid, text): restated. It counts the same jobs, and answers how many of them are outside
--      the development, as outside_jobs, so the panel can say so before the press.
--   4. site_secrecy_on_job_change(): restated. A job that is, or was, in a development whose site is on brings that
--      whole site in line, since its address may be one the site reaches others by. Any other job is brought in line
--      alone, as before. The trigger itself is not remade: no lock is taken on jobs_ledger.
--   5. site_secrecy_on_answer_change(): restated. A Same place answer brings every site in line, not the address
--      sites alone, since a development's keys follow the answers too. The trigger itself is not remade.
--   6. site_secrecy_on_bid_change() and its trigger on bids: new. A bid's address is one of its development's
--      addresses, so a bid put in, taken out, deleted or readdressed brings its development's site in line. It reads
--      one small table and stops while no site is on for the bid's development.
--
-- What it does not change. Nothing reads differently for a signed-in user: the nine functions of the gate are not
-- restated, since they read job_required_papers' rows and not how a row came to be there. An address's site reaches
-- what it reached. turn_on and turn_off are as they were: they call the sync. No table is made, so no fence call.
-- No row is written by this file: a site that is on when it is pushed is brought in line by its next job change,
-- its next answer, or one more press of Turn on with the same paper.
--
-- Every statement is safe to run twice. Doc: docs/migrations/20261128234500_site_secrecy_takes_its_address.md.

-- ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
-- 1) A development's addresses. The cleaned key of every job and bid in it that opens on a street number, and every
-- key the Same place answers make one place with one of those. Empty for a development with no such member.
CREATE OR REPLACE FUNCTION public.site_secrecy_development_keys(p_development_id uuid)
RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
  WITH own AS (
    SELECT public.address_key(j.job_address) AS k
    FROM public.jobs_ledger j
    WHERE p_development_id IS NOT NULL AND j.development_id = p_development_id
    UNION
    SELECT public.address_key(b.address) AS k
    FROM public.bids b
    WHERE p_development_id IS NOT NULL AND b.development_id = p_development_id
  ), numbered AS (
    SELECT o.k FROM own o WHERE o.k ~ '^[0-9]+ [a-z0-9]'
  )
  SELECT coalesce(array_agg(DISTINCT x.k), '{}'::text[])
  FROM numbered n
  CROSS JOIN LATERAL unnest(public.site_secrecy_keys(n.k)) AS x(k);
$$;

COMMENT ON FUNCTION public.site_secrecy_development_keys(uuid) IS
  'Punch list #439, internal: the address keys of a development''s site. The cleaned key (address_key) of every job and bid in the development that opens on a street number, with every key a Same place answer joins to one of them. A development''s secrecy reaches a job at one of these keys though the job is not in the development. Granted to nobody.';
REVOKE ALL ON FUNCTION public.site_secrecy_development_keys(uuid) FROM PUBLIC, anon, authenticated, service_role;

-- ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
-- 2) From 20261127052337_site_secrecy.sql. Changed: a development's site has keys too, and a job whose address is
-- one of them is at the site. Everything else is as it was: a row taken off earlier comes back with its signatures,
-- a job that already requires the same Contract Book paper by itself keeps its own row, and it returns how many rows
-- it put on.
CREATE OR REPLACE FUNCTION public.site_secrecy_sync(p_site_secrecy_id uuid, p_job_id uuid DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_site public.site_secrecy%ROWTYPE;
  v_keys text[];
  v_job uuid;
  v_at uuid[];
  v_added integer := 0;
  v_rows integer;
BEGIN
  SELECT * INTO v_site FROM public.site_secrecy s WHERE s.id = p_site_secrecy_id;
  IF NOT FOUND OR v_site.turned_off_at IS NOT NULL THEN
    RETURN 0;
  END IF;
  v_keys := CASE
    WHEN v_site.address_key IS NOT NULL THEN public.site_secrecy_keys(v_site.address_key)
    ELSE public.site_secrecy_development_keys(v_site.development_id)
  END;

  SELECT coalesce(array_agg(j.id), '{}'::uuid[]) INTO v_at
  FROM public.jobs_ledger j
  WHERE (p_job_id IS NULL OR j.id = p_job_id)
    AND (
      (v_site.development_id IS NOT NULL AND j.development_id = v_site.development_id)
      OR (btrim(coalesce(j.job_address, '')) <> '' AND public.address_key(j.job_address) = ANY (v_keys))
    );

  -- A job that left the site: its row comes off. Every signed copy stays, and still counts for the site.
  UPDATE public.job_required_papers r
    SET removed_at = now(), removed_by = auth.uid()
  WHERE r.site_secrecy_id = v_site.id AND r.removed_at IS NULL
    AND (p_job_id IS NULL OR r.job_id = p_job_id)
    AND NOT (r.job_id = ANY (v_at));

  FOREACH v_job IN ARRAY v_at LOOP
    IF EXISTS (SELECT 1 FROM public.job_required_papers r WHERE r.job_id = v_job AND r.site_secrecy_id = v_site.id AND r.removed_at IS NULL) THEN
      CONTINUE;
    END IF;
    -- A job that already requires this Contract Book paper by itself keeps its own row.
    IF v_site.book_document_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.job_required_papers r
      WHERE r.job_id = v_job AND r.book_document_id = v_site.book_document_id AND r.removed_at IS NULL
    ) THEN
      CONTINUE;
    END IF;
    -- The newest row of this site taken off this job earlier comes back, with its signatures.
    UPDATE public.job_required_papers r
      SET removed_at = NULL, removed_by = NULL
    WHERE r.id = (
      SELECT o.id FROM public.job_required_papers o
      WHERE o.job_id = v_job AND o.site_secrecy_id = v_site.id AND o.removed_at IS NOT NULL
      ORDER BY o.removed_at DESC, o.id LIMIT 1
    );
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows = 0 THEN
      INSERT INTO public.job_required_papers (
        job_id, book_document_id, paper_name, body_html, body_format, canonical_document_url, form_template_id,
        required_by, required_at, site_secrecy_id
      ) VALUES (
        v_job, v_site.book_document_id, v_site.paper_name, v_site.body_html, v_site.body_format,
        v_site.canonical_document_url, v_site.form_template_id, auth.uid(), clock_timestamp(), v_site.id
      );
    END IF;
    v_added := v_added + 1;
  END LOOP;
  RETURN v_added;
END;
$$;

COMMENT ON FUNCTION public.site_secrecy_sync(uuid, uuid) IS
  'Punch list #439, internal: bring a site''s rows in line with its jobs, or with one job. A development''s site reaches the jobs in the development and the jobs whose address is one of the development''s addresses (site_secrecy_development_keys). An address''s site reaches the jobs at its key and at every key a Same place answer joins to it. A job that left the site loses its row and keeps its signatures; one that comes back gets the same row. Returns how many rows it put on. Granted to nobody.';
REVOKE ALL ON FUNCTION public.site_secrecy_sync(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;

-- ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
-- 3) From 20261127052337_site_secrecy.sql. Changed: a development's site counts the jobs at its addresses too, and
-- the answer says how many of the jobs are outside the development. The people are counted as before, over the jobs
-- it now reaches: the office, and those jobs' crews, a sub left out.
CREATE OR REPLACE FUNCTION public.site_secrecy_preview(p_development_id uuid, p_address text)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_key text;
  v_keys text[];
  v_jobs uuid[];
  v_outside integer;
  v_people integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_office_staff() THEN
    RAISE EXCEPTION 'Only the office turns on secrecy for a site.' USING ERRCODE = '42501';
  END IF;
  IF (p_development_id IS NULL) = (coalesce(btrim(p_address), '') = '') THEN
    RAISE EXCEPTION 'Name one site: a development, or an address.' USING ERRCODE = 'P0001';
  END IF;
  IF p_development_id IS NULL THEN
    v_key := public.address_key(p_address);
    IF v_key = '' THEN
      RAISE EXCEPTION 'That address has nothing to match a job by.' USING ERRCODE = 'P0001';
    END IF;
    v_keys := public.site_secrecy_keys(v_key);
  ELSE
    v_keys := public.site_secrecy_development_keys(p_development_id);
  END IF;

  SELECT coalesce(array_agg(j.id), '{}'::uuid[]),
         count(*) FILTER (WHERE p_development_id IS NOT NULL AND j.development_id IS DISTINCT FROM p_development_id)::integer
    INTO v_jobs, v_outside
  FROM public.jobs_ledger j
  WHERE (p_development_id IS NOT NULL AND j.development_id = p_development_id)
     OR (btrim(coalesce(j.job_address, '')) <> '' AND public.address_key(j.job_address) = ANY (v_keys));

  SELECT count(*) INTO v_people FROM (
    SELECT u.id
    FROM public.users u
    WHERE u.role::text IN ('dev', 'master_technician', 'assistant', 'controller')
      AND u.archived_at IS NULL AND u.login_attached_at IS NOT NULL
      AND NOT u.is_digital_twin AND NOT u.is_sample AND NOT u.is_walk_tester
    UNION
    SELECT c.user_id FROM (
      SELECT m.user_id FROM public.jobs_ledger_team_members m WHERE m.job_id = ANY (v_jobs)
      UNION
      SELECT b.assignee_user_id FROM public.job_schedule_blocks b
      WHERE b.job_id = ANY (v_jobs) AND b.work_date >= date_trunc('week', public.app_today())::date - 7
    ) c
    JOIN public.users cu ON cu.id = c.user_id
    WHERE cu.archived_at IS NULL AND NOT cu.is_digital_twin AND cu.role::text <> 'subcontractor'
  ) asked;

  RETURN jsonb_build_object(
    'jobs', coalesce(cardinality(v_jobs), 0),
    'people', v_people,
    'address_key', v_key,
    'outside_jobs', CASE WHEN p_development_id IS NOT NULL THEN coalesce(v_outside, 0) END
  );
END;
$$;

COMMENT ON FUNCTION public.site_secrecy_preview(uuid, text) IS
  'Punch list #439, piece 4: what turning secrecy on for a site would reach, {jobs, people, address_key, outside_jobs}. For a development: the jobs in it and the jobs at one of its addresses, with outside_jobs the count of those not in the development. For an address: the jobs at it. People are the office and those jobs'' crews; a sub is an outside company and is not counted. Name a development or an address, never both. Office only. Writes nothing.';
REVOKE EXECUTE ON FUNCTION public.site_secrecy_preview(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.site_secrecy_preview(uuid, text) TO authenticated, service_role;

-- ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
-- 4) From 20261127052337_site_secrecy.sql. Changed: a job that is, or was, in a development whose site is on brings
-- that whole site in line, since the job's address may be one the site reaches other jobs by. It still reads nothing
-- while no site is on, and never refuses a job's save. The trigger site_secrecy_job_sync is as it was made: after an
-- insert, and after an update that names job_address or development_id.
CREATE OR REPLACE FUNCTION public.site_secrecy_on_job_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_site record;
  v_old_development uuid;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.job_address IS NOT DISTINCT FROM OLD.job_address AND NEW.development_id IS NOT DISTINCT FROM OLD.development_id THEN
      RETURN NULL;
    END IF;
    v_old_development := OLD.development_id;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.site_secrecy s WHERE s.turned_off_at IS NULL) THEN
    RETURN NULL;
  END IF;
  BEGIN
    FOR v_site IN SELECT s.id, s.development_id FROM public.site_secrecy s WHERE s.turned_off_at IS NULL LOOP
      IF v_site.development_id IS NOT NULL
         AND (v_site.development_id = NEW.development_id OR v_site.development_id = v_old_development) THEN
        -- One of the development's own jobs changed: the site's addresses may have, so every job is looked at.
        PERFORM public.site_secrecy_sync(v_site.id, NULL);
      ELSE
        PERFORM public.site_secrecy_sync(v_site.id, NEW.id);
      END IF;
    END LOOP;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'site_secrecy: job % was not brought in line: %', NEW.id, SQLERRM;
  END;
  RETURN NULL;
END;
$$;

COMMENT ON FUNCTION public.site_secrecy_on_job_change() IS
  'Punch list #439, piece 4: after a job is made, or its address or development changes, each site that is on is brought in line. A job that is or was in a development whose site is on brings that whole site in line, since its address is one the site reaches other jobs by; any other job is brought in line alone. It reads one small table and stops while no site is on. It never refuses the job''s save.';
REVOKE ALL ON FUNCTION public.site_secrecy_on_job_change() FROM PUBLIC, anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
-- 5) From 20261127052337_site_secrecy.sql. Changed: every site that is on is brought in line, where it was the
-- address sites alone. A development's addresses follow the Same place answers too.
CREATE OR REPLACE FUNCTION public.site_secrecy_on_answer_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_site uuid;
BEGIN
  BEGIN
    FOR v_site IN SELECT s.id FROM public.site_secrecy s WHERE s.turned_off_at IS NULL LOOP
      PERFORM public.site_secrecy_sync(v_site, NULL);
    END LOOP;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'site_secrecy: the sites were not brought in line after an answer: %', SQLERRM;
  END;
  RETURN NULL;
END;
$$;

COMMENT ON FUNCTION public.site_secrecy_on_answer_change() IS
  'Punch list #439, piece 4: after a Same place answer is kept, changed or undone, each site that is on is brought in line with every job: an address''s site, and a development''s, whose addresses follow the answers too. It never refuses the answer.';
REVOKE ALL ON FUNCTION public.site_secrecy_on_answer_change() FROM PUBLIC, anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
-- 6) A bid in a development lends the development its address. So a bid put in a development, taken out of it,
-- deleted, or given another address brings that development's site in line. It stops before any work for a bid in
-- no development, and for a development whose secrecy is not on. It never refuses the bid's save.
CREATE OR REPLACE FUNCTION public.site_secrecy_on_bid_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_site uuid;
  v_bid uuid;
  v_old_development uuid;
  v_new_development uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_bid := OLD.id;
    v_old_development := OLD.development_id;
  ELSE
    v_bid := NEW.id;
    v_new_development := NEW.development_id;
    IF TG_OP = 'UPDATE' THEN
      IF NEW.address IS NOT DISTINCT FROM OLD.address AND NEW.development_id IS NOT DISTINCT FROM OLD.development_id THEN
        RETURN NULL;
      END IF;
      v_old_development := OLD.development_id;
    END IF;
  END IF;
  IF v_old_development IS NULL AND v_new_development IS NULL THEN
    RETURN NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.site_secrecy s
    WHERE s.turned_off_at IS NULL AND (s.development_id = v_old_development OR s.development_id = v_new_development)
  ) THEN
    RETURN NULL;
  END IF;
  BEGIN
    FOR v_site IN
      SELECT s.id FROM public.site_secrecy s
      WHERE s.turned_off_at IS NULL AND (s.development_id = v_old_development OR s.development_id = v_new_development)
    LOOP
      PERFORM public.site_secrecy_sync(v_site, NULL);
    END LOOP;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'site_secrecy: the site was not brought in line after bid % changed: %', v_bid, SQLERRM;
  END;
  RETURN NULL;
END;
$$;

COMMENT ON FUNCTION public.site_secrecy_on_bid_change() IS
  'Punch list #439, piece 4: after a bid is made, deleted, readdressed, or put in or taken out of a development, the site of that development is brought in line when its secrecy is on: a bid''s address is one of its development''s addresses. It stops at once for a bid in no development and for a development whose secrecy is off. It never refuses the bid''s save.';
REVOKE ALL ON FUNCTION public.site_secrecy_on_bid_change() FROM PUBLIC, anon, authenticated;

-- CREATE TRIGGER on bids waits for the bid writes in flight, three seconds at most, and lets every read through.
DROP TRIGGER IF EXISTS site_secrecy_bid_sync ON public.bids;
CREATE TRIGGER site_secrecy_bid_sync
  AFTER INSERT OR DELETE OR UPDATE OF address, development_id ON public.bids
  FOR EACH ROW EXECUTE FUNCTION public.site_secrecy_on_bid_change();
