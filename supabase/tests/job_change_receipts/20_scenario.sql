-- Punch list #494, PR 3: job_change_receipts (migration *_job_change_receipts). The receipt of a change on a job:
-- the sender keeps one row a person with the service key, and a second run adds nothing; a signed-in person writes
-- nothing but I saw it on their own row, and the time is the table's; a person reads their own rows, the office and
-- the estimators read every row, and nobody else reads any; a person in training reads and presses nothing; a job
-- shut by a paper holds its rows from the person who owes it until they sign; an archived person reads nothing.
-- Made-up names only. Fixtures are written as postgres, reads run as each user, everything rolls back. It raises on
-- its first failed assertion and ends with "job_change_receipts PASSED". See scripts/pgtest-job-change-receipts.sh.
-- Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA jcr;
CREATE FUNCTION jcr.id(p text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-0000-0000-0000004940' || p)::uuid $$;
CREATE FUNCTION jcr.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION jcr.refused(label text, stmt text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
  EXCEPTION WHEN OTHERS THEN
    IF position(want IN SQLERRM) = 0 THEN RAISE EXCEPTION E'% was refused for another reason.\n--- got ---\n%\n--- want it to hold ---\n%', label, SQLERRM, want; END IF;
    RAISE NOTICE 'ok: % (%)', label, SQLERRM;
    RETURN;
  END;
  RAISE EXCEPTION '% was allowed', label;
END $$;
CREATE FUNCTION jcr.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
CREATE FUNCTION jcr.signed_out() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
END $$;
-- The caller's read of one job's receipts as one line: how many rows, then whose, in name order.
CREATE FUNCTION jcr.reads(p_job uuid) RETURNS text LANGUAGE sql AS $$
  SELECT count(*)::text || '|' || coalesce(string_agg(u.name, ', ' ORDER BY u.name), '')
  FROM public.job_change_receipts r JOIN public.users u ON u.id = r.user_id
  WHERE r.job_id = p_job
$$;
-- How many rows one statement changed.
CREATE FUNCTION jcr.changed(stmt text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n bigint;
BEGIN
  EXECUTE stmt;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n::text;
END $$;
GRANT USAGE ON SCHEMA jcr TO authenticated, anon, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA jcr TO authenticated, anon, service_role;

-- Dana is the office and Marcus the job's master. Priya estimates. Hector, Otis and Tia help on the job, and Tia is
-- in training. Nell helps on no job. Pat is a primary and the job's account manager.
INSERT INTO auth.users (id, email) VALUES
  (jcr.id('01'), 'dana@jobchangereceipts.test'), (jcr.id('02'), 'marcus@jobchangereceipts.test'), (jcr.id('03'), 'priya@jobchangereceipts.test'),
  (jcr.id('04'), 'hector@jobchangereceipts.test'), (jcr.id('05'), 'otis@jobchangereceipts.test'), (jcr.id('06'), 'tia@jobchangereceipts.test'),
  (jcr.id('07'), 'nell@jobchangereceipts.test'), (jcr.id('08'), 'pat@jobchangereceipts.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin, is_sample, archived_at, login_attached_at) VALUES
  (jcr.id('01'), 'dana@jobchangereceipts.test', 'Dana Office Jcr', 'assistant', false, false, false, NULL, now()),
  (jcr.id('02'), 'marcus@jobchangereceipts.test', 'Marcus Master Jcr', 'master_technician', false, false, false, NULL, now()),
  (jcr.id('03'), 'priya@jobchangereceipts.test', 'Priya Estimator Jcr', 'estimator', false, false, false, NULL, now()),
  (jcr.id('04'), 'hector@jobchangereceipts.test', 'Hector Helper Jcr', 'helpers', false, false, false, NULL, now()),
  (jcr.id('05'), 'otis@jobchangereceipts.test', 'Otis Helper Jcr', 'helpers', false, false, false, NULL, now()),
  (jcr.id('06'), 'tia@jobchangereceipts.test', 'Tia Trainee Jcr', 'helpers', true, false, false, NULL, now()),
  (jcr.id('07'), 'nell@jobchangereceipts.test', 'Nell Nowhere Jcr', 'helpers', false, false, false, NULL, now()),
  (jcr.id('08'), 'pat@jobchangereceipts.test', 'Pat Primary Jcr', 'primary', false, false, false, NULL, now())
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only,
    is_digital_twin = EXCLUDED.is_digital_twin, is_sample = EXCLUDED.is_sample, archived_at = EXCLUDED.archived_at,
    login_attached_at = EXCLUDED.login_attached_at;
INSERT INTO public.people (id, master_user_id, kind, name, account_user_id) VALUES
  (jcr.id('21'), jcr.id('02'), 'assistant', 'Dana Office Jcr', jcr.id('01')),
  (jcr.id('22'), jcr.id('02'), 'master_technician', 'Marcus Master Jcr', jcr.id('02')),
  (jcr.id('23'), jcr.id('02'), 'estimator', 'Priya Estimator Jcr', jcr.id('03')),
  (jcr.id('24'), jcr.id('02'), 'helper', 'Hector Helper Jcr', jcr.id('04')),
  (jcr.id('25'), jcr.id('02'), 'helper', 'Otis Helper Jcr', jcr.id('05')),
  (jcr.id('26'), jcr.id('02'), 'helper', 'Tia Trainee Jcr', jcr.id('06')),
  (jcr.id('27'), jcr.id('02'), 'helper', 'Nell Nowhere Jcr', jcr.id('07')),
  (jcr.id('28'), jcr.id('02'), 'primary', 'Pat Primary Jcr', jcr.id('08'));

INSERT INTO public.service_types (id, name) VALUES (jcr.id('f9'), 'Job Change Receipts Bed Work');
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, job_name, hcp_number, account_manager_user_id, account_manager_relationship) VALUES
  (jcr.id('41'), jcr.id('02'), jcr.id('f9'), 'Cedar Bluff Lofts', 'J494', jcr.id('08'), 'primary'),
  (jcr.id('42'), jcr.id('02'), jcr.id('f9'), 'Marsh water heater', 'J495', jcr.id('08'), 'primary');
INSERT INTO public.jobs_ledger_team_members (job_id, user_id) VALUES
  (jcr.id('41'), jcr.id('04')), (jcr.id('41'), jcr.id('05')), (jcr.id('41'), jcr.id('06'))
  ON CONFLICT DO NOTHING;
INSERT INTO public.contract_templates (id, name) VALUES (jcr.id('60'), 'Job change receipts bed packet');
INSERT INTO public.contract_template_documents (id, template_id, document_name, book_body_html, book_body_format) VALUES
  (jcr.id('62'), jcr.id('60'), 'Site rules', '<p>No photos past the gate.</p>', 'html');

-- 0 · What a signed-in caller may do with the table, and the fences on it.
SELECT jcr.same('a signed-in caller reads the table and writes one column of it, and nobody signed out touches it',
  has_table_privilege('authenticated', 'public.job_change_receipts', 'SELECT')::text
  || has_table_privilege('authenticated', 'public.job_change_receipts', 'INSERT')::text
  || has_table_privilege('authenticated', 'public.job_change_receipts', 'UPDATE')::text
  || has_table_privilege('authenticated', 'public.job_change_receipts', 'DELETE')::text
  || has_column_privilege('authenticated', 'public.job_change_receipts', 'seen_at', 'UPDATE')::text
  || has_column_privilege('authenticated', 'public.job_change_receipts', 'body', 'UPDATE')::text
  || has_column_privilege('authenticated', 'public.job_change_receipts', 'push', 'UPDATE')::text
  || has_table_privilege('anon', 'public.job_change_receipts', 'SELECT')::text,
  'truefalsefalsefalsetruefalsefalsefalse');
SELECT jcr.same('the table''s own policies: one read, one write',
  (SELECT string_agg(policyname || ' ' || cmd, ', ' ORDER BY policyname) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'job_change_receipts' AND permissive = 'PERMISSIVE'),
  'job_change_receipts_saw_it UPDATE, job_change_receipts_select SELECT');
SELECT jcr.same('the fences reached it: training mode, the twins, the archived seal and the papers lock',
  (SELECT string_agg(policyname, ', ' ORDER BY policyname) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'job_change_receipts' AND permissive = 'RESTRICTIVE'),
  'archived_fence, digital_twin_write_fence_delete, digital_twin_write_fence_insert, digital_twin_write_fence_update, job_papers_fence, read_only_users_cannot_delete, read_only_users_cannot_insert, read_only_users_cannot_update');
SELECT jcr.same('and the statement block of training mode',
  (SELECT count(*)::text FROM pg_trigger WHERE tgrelid = 'public.job_change_receipts'::regclass AND tgname = 'read_only_block_stmt'), '1');
SELECT jcr.same('a deleted job, project or account takes its receipts with it',
  (SELECT string_agg(confrelid::regclass::text || ' ' || confdeltype::text, ', ' ORDER BY confrelid::regclass::text) FROM pg_constraint WHERE conrelid = 'public.job_change_receipts'::regclass AND contype = 'f'),
  'jobs_ledger c, projects c, users c');

-- 1 · The sender keeps the rows with the service key: Hector was sent to, Otis held for his hours, and no device of
--     Tia's took it. A second run of the same change adds nothing.
SELECT jcr.signed_out();
SET LOCAL ROLE service_role;
INSERT INTO public.job_change_receipts (job_id, change_kind, change_id, user_id, title, body, push) VALUES
  (jcr.id('41'), 'change_order_signed', 'co-1', jcr.id('04'), 'Cedar Bluff Lofts · the work changed', 'Add a floor drain. Signed by the customer.', 'sent'),
  (jcr.id('41'), 'change_order_signed', 'co-1', jcr.id('05'), 'Cedar Bluff Lofts · the work changed', 'Add a floor drain. Signed by the customer.', 'held'),
  (jcr.id('41'), 'change_order_signed', 'co-1', jcr.id('06'), 'Cedar Bluff Lofts · the work changed', 'Add a floor drain. Signed by the customer.', 'no_device')
  ON CONFLICT (change_kind, change_id, user_id) DO NOTHING;
SELECT jcr.same('the sender keeps one row a person', jcr.reads(jcr.id('41')), '3|Hector Helper Jcr, Otis Helper Jcr, Tia Trainee Jcr');
SELECT jcr.same('a second run of the same change adds nothing',
  jcr.changed($q$INSERT INTO public.job_change_receipts (job_id, change_kind, change_id, user_id, title, body, push)
    VALUES ('00000000-0000-0000-0000-000000494041', 'change_order_signed', 'co-1', '00000000-0000-0000-0000-000000494004', 'Cedar Bluff Lofts · the work changed', 'Said again.', 'no_device')
    ON CONFLICT (change_kind, change_id, user_id) DO NOTHING$q$), '0');
SELECT jcr.same('a second change on the job is its own rows',
  jcr.changed($q$INSERT INTO public.job_change_receipts (job_id, change_kind, change_id, user_id, title, body, push)
    VALUES ('00000000-0000-0000-0000-000000494041', 'rfi_answered', 'rfi-9', '00000000-0000-0000-0000-000000494004', 'Cedar Bluff Lofts · your question is answered', 'RFI-009: Use the east chase.', 'sent')$q$), '1');
SELECT jcr.refused('a kind the app does not know',
  $q$INSERT INTO public.job_change_receipts (job_id, change_kind, change_id, user_id, title, push) VALUES ('00000000-0000-0000-0000-000000494041', 'something_else', 'x', '00000000-0000-0000-0000-000000494004', 'T', 'sent')$q$, 'job_change_receipts_kind_known');
SELECT jcr.refused('a push word the app does not know',
  $q$INSERT INTO public.job_change_receipts (job_id, change_kind, change_id, user_id, title, push) VALUES ('00000000-0000-0000-0000-000000494041', 'day_moved', 'x', '00000000-0000-0000-0000-000000494004', 'T', 'lost')$q$, 'job_change_receipts_push_known');
SELECT jcr.refused('a row with no words',
  $q$INSERT INTO public.job_change_receipts (job_id, change_kind, change_id, user_id, title, push) VALUES ('00000000-0000-0000-0000-000000494041', 'day_moved', 'x', '00000000-0000-0000-0000-000000494004', '  ', 'sent')$q$, 'job_change_receipts_title_said');
SELECT jcr.refused('a row that names no change',
  $q$INSERT INTO public.job_change_receipts (job_id, change_kind, change_id, user_id, title, push) VALUES ('00000000-0000-0000-0000-000000494041', 'day_moved', ' ', '00000000-0000-0000-0000-000000494004', 'T', 'sent')$q$, 'job_change_receipts_change_named');
RESET ROLE;

-- 2 · Who reads. A person reads their own rows. The office and the estimators read every row. Nobody else reads any.
SELECT jcr.as_user(jcr.id('04'));
SET LOCAL ROLE authenticated;
SELECT jcr.same('Hector reads his own two rows and nobody else''s', jcr.reads(jcr.id('41')), '2|Hector Helper Jcr, Hector Helper Jcr');
RESET ROLE;
SELECT jcr.as_user(jcr.id('01'));
SET LOCAL ROLE authenticated;
SELECT jcr.same('Dana in the office reads every row', jcr.reads(jcr.id('41')), '4|Hector Helper Jcr, Hector Helper Jcr, Otis Helper Jcr, Tia Trainee Jcr');
RESET ROLE;
SELECT jcr.as_user(jcr.id('03'));
SET LOCAL ROLE authenticated;
SELECT jcr.same('Priya the estimator reads every row', (SELECT count(*)::text FROM public.job_change_receipts), '4');
RESET ROLE;
SELECT jcr.as_user(jcr.id('07'));
SET LOCAL ROLE authenticated;
SELECT jcr.same('Nell, who was told nothing, reads nothing', (SELECT count(*)::text FROM public.job_change_receipts), '0');
RESET ROLE;
SELECT jcr.as_user(jcr.id('08'));
SET LOCAL ROLE authenticated;
SELECT jcr.same('Pat the primary was told nothing and reads nothing', (SELECT count(*)::text FROM public.job_change_receipts), '0');
RESET ROLE;
SELECT jcr.signed_out();
SET LOCAL ROLE anon;
SELECT jcr.refused('nobody signed out reads the table', 'SELECT count(*) FROM public.job_change_receipts', 'permission denied');
RESET ROLE;

-- 3 · I saw it. The one write a signed-in person has, on their own row, at the table's own time, once.
SELECT jcr.as_user(jcr.id('04'));
SET LOCAL ROLE authenticated;
SELECT jcr.same('Hector presses I saw it on the change order',
  jcr.changed($q$UPDATE public.job_change_receipts SET seen_at = '2001-01-01T00:00:00Z' WHERE user_id = auth.uid() AND change_id = 'co-1'$q$), '1');
SELECT jcr.same('the time is the table''s, not the one he sent',
  (SELECT (seen_at = now())::text FROM public.job_change_receipts WHERE user_id = auth.uid() AND change_id = 'co-1'), 'true');
SELECT jcr.same('his other change is still unseen', (SELECT count(*)::text FROM public.job_change_receipts WHERE seen_at IS NULL), '1');
SELECT jcr.same('a second press runs', jcr.changed($q$UPDATE public.job_change_receipts SET seen_at = '2002-02-02T00:00:00Z' WHERE user_id = auth.uid() AND change_id = 'co-1'$q$), '1');
SELECT jcr.same('and keeps the first time', (SELECT (seen_at = now())::text FROM public.job_change_receipts WHERE user_id = auth.uid() AND change_id = 'co-1'), 'true');
SELECT jcr.same('a press to take it back runs', jcr.changed($q$UPDATE public.job_change_receipts SET seen_at = NULL WHERE user_id = auth.uid() AND change_id = 'co-1'$q$), '1');
SELECT jcr.same('and takes nothing back', (SELECT (seen_at = now())::text FROM public.job_change_receipts WHERE user_id = auth.uid() AND change_id = 'co-1'), 'true');
SELECT jcr.same('he presses for nobody else', jcr.changed($q$UPDATE public.job_change_receipts SET seen_at = now() WHERE user_id <> auth.uid()$q$), '0');
SELECT jcr.refused('he cannot change the words he was told', $q$UPDATE public.job_change_receipts SET body = 'Nothing changed.' WHERE user_id = auth.uid()$q$, 'permission denied');
SELECT jcr.refused('he cannot say what became of his push', $q$UPDATE public.job_change_receipts SET push = 'sent' WHERE user_id = auth.uid()$q$, 'permission denied');
SELECT jcr.refused('he cannot write a receipt',
  $q$INSERT INTO public.job_change_receipts (job_id, change_kind, change_id, user_id, title, push) VALUES ('00000000-0000-0000-0000-000000494041', 'day_moved', 'm-1', auth.uid(), 'T', 'sent')$q$, 'permission denied');
SELECT jcr.refused('he cannot delete one', 'DELETE FROM public.job_change_receipts WHERE user_id = auth.uid()', 'permission denied');
RESET ROLE;
SELECT jcr.as_user(jcr.id('01'));
SET LOCAL ROLE authenticated;
SELECT jcr.same('the office presses for nobody',
  jcr.changed($q$UPDATE public.job_change_receipts SET seen_at = now() WHERE user_id = '00000000-0000-0000-0000-000000494005'$q$), '0');
SELECT jcr.same('Otis is still unseen', (SELECT (seen_at IS NULL)::text FROM public.job_change_receipts WHERE user_id = jcr.id('05')), 'true');
SELECT jcr.same('the office reads who has seen it: one of four', (SELECT count(*) FILTER (WHERE seen_at IS NOT NULL)::text || ' of ' || count(*)::text FROM public.job_change_receipts WHERE job_id = jcr.id('41')), '1 of 4');
RESET ROLE;

-- 4 · A person in training reads their row and presses nothing.
SELECT jcr.as_user(jcr.id('06'));
SET LOCAL ROLE authenticated;
SELECT jcr.same('Tia in training reads her own row', jcr.reads(jcr.id('41')), '1|Tia Trainee Jcr');
DO $$ BEGIN
  UPDATE public.job_change_receipts SET seen_at = now() WHERE user_id = auth.uid();
EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'ok: training mode refuses the press (%)', SQLERRM;
END $$;
RESET ROLE;
SELECT jcr.same('and her row is still unseen', (SELECT (seen_at IS NULL)::text FROM public.job_change_receipts WHERE user_id = jcr.id('06')), 'true');

-- 5 · The sender, with the service key, may write a time itself: the stamp is for signed-in callers.
SELECT jcr.signed_out();
SET LOCAL ROLE service_role;
-- The write and its read are two statements: a read inside the statement that writes sees the row as it was.
SELECT jcr.same('the service key writes a time',
  jcr.changed($q$UPDATE public.job_change_receipts SET seen_at = '2026-12-09T20:13:00Z' WHERE user_id = '00000000-0000-0000-0000-000000494006'$q$), '1');
SELECT jcr.same('and it is the time it was handed',
  (SELECT (seen_at = '2026-12-09T20:13:00Z'::timestamptz)::text FROM public.job_change_receipts WHERE user_id = jcr.id('06')), 'true');
RESET ROLE;

-- 6 · Papers before a job opens. Dana requires a paper on the job. Otis owes it: his row waits unread and unpressed
--     until he signs. The office, which owes it too, still reads every row.
SELECT jcr.as_user(jcr.id('01'));
SET LOCAL ROLE authenticated;
SELECT jcr.same('Dana requires the site rules on the job', public.job_papers_require(jcr.id('41'), ARRAY[jcr.id('62')])::text, '1');
SELECT jcr.same('Dana still reads every row', (SELECT count(*)::text FROM public.job_change_receipts WHERE job_id = jcr.id('41')), '4');
RESET ROLE;
SELECT jcr.as_user(jcr.id('05'));
SET LOCAL ROLE authenticated;
SELECT jcr.same('the job is shut to Otis, and his row is held from him', public.job_shut_to_me(jcr.id('41'))::text || '|' || jcr.reads(jcr.id('41')), 'true|0|');
SELECT jcr.same('and he cannot press what he cannot read', jcr.changed($q$UPDATE public.job_change_receipts SET seen_at = now() WHERE user_id = auth.uid()$q$), '0');
SELECT jcr.same('Otis starts the site rules', (public.job_paper_start((SELECT (m->'papers'->0->>'id')::uuid FROM (SELECT public.job_papers_mine(jcr.id('41')) AS m) x)) IS NOT NULL)::text, 'true');
SELECT jcr.same('a started paper opens nothing', jcr.reads(jcr.id('41')), '0|');
RESET ROLE;

-- 6a · A change on a GC project names the project and no job (20261210012000). No paper is owed to a project, so
--      Otis reads that row and presses it while the job is still shut to him. A row names a job or a project.
SELECT jcr.signed_out();
INSERT INTO public.customers (id, master_user_id, name) VALUES (jcr.id('70'), jcr.id('02'), 'Jcr Project Customer');
INSERT INTO public.projects (id, name, customer_id) VALUES (jcr.id('71'), 'Birch Row Annex', jcr.id('70'));
SET LOCAL ROLE service_role;
INSERT INTO public.job_change_receipts (project_id, change_kind, change_id, user_id, title, body, push) VALUES
  (jcr.id('71'), 'change_order_signed', 'gc-co-1', jcr.id('05'), 'Birch Row Annex · the work changed', 'Add a roof drain. Accepted by the office.', 'sent');
SELECT jcr.refused('a row that names no job and no project',
  $q$INSERT INTO public.job_change_receipts (change_kind, change_id, user_id, title, push) VALUES ('day_moved', 'x', '00000000-0000-0000-0000-000000494004', 'T', 'sent')$q$, 'job_change_receipts_job_or_project');
RESET ROLE;
SELECT jcr.as_user(jcr.id('05'));
SET LOCAL ROLE authenticated;
SELECT jcr.same('the job is still shut to Otis, and he reads his row on the project',
  public.job_shut_to_me(jcr.id('41'))::text || '|' || (SELECT count(*)::text FROM public.job_change_receipts WHERE project_id = jcr.id('71')), 'true|1');
SELECT jcr.same('and he presses I saw it on it', jcr.changed($q$UPDATE public.job_change_receipts SET seen_at = now() WHERE user_id = auth.uid() AND job_id IS NULL$q$), '1');
RESET ROLE;
-- The project's row is taken away again, so the steps below read the job's rows alone, as they always have.
SELECT jcr.signed_out();
DELETE FROM public.job_change_receipts WHERE project_id = jcr.id('71');
UPDATE public.person_contract_documents SET status = 'signed', signed_at = public.app_today() WHERE person_id = jcr.id('25') AND job_id = jcr.id('41');
SELECT jcr.as_user(jcr.id('05'));
SET LOCAL ROLE authenticated;
SELECT jcr.same('signed, Otis reads his row again, still unseen', public.job_shut_to_me(jcr.id('41'))::text || '|' || jcr.reads(jcr.id('41')) || '|' || (SELECT (seen_at IS NULL)::text FROM public.job_change_receipts), 'false|1|Otis Helper Jcr|true');
SELECT jcr.same('and presses I saw it', jcr.changed($q$UPDATE public.job_change_receipts SET seen_at = now() WHERE user_id = auth.uid()$q$), '1');
SELECT jcr.same('with the table''s own time', (SELECT (seen_at = now())::text FROM public.job_change_receipts), 'true');
RESET ROLE;

-- 7 · A person who left reads nothing, their own rows included. The archive is written with no sign-in, as the
--     archive flow writes it: the guard on users refuses the column to a signed-in caller.
SELECT jcr.signed_out();
UPDATE public.users SET archived_at = now() WHERE id = jcr.id('05');
SELECT jcr.as_user(jcr.id('05'));
SET LOCAL ROLE authenticated;
SELECT jcr.same('archived, Otis reads none of his rows', (SELECT count(*)::text FROM public.job_change_receipts), '0');
RESET ROLE;
SELECT jcr.signed_out();

DO $$ BEGIN RAISE NOTICE 'job_change_receipts PASSED'; END $$;
ROLLBACK;
