SET lock_timeout = '3s';

-- Private, owner-approved watches. A watch can never add a job or grant a source.
CREATE TABLE IF NOT EXISTS matter_archive_private.watches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  matter_id uuid NOT NULL, job_id uuid NOT NULL, actor uuid NOT NULL, source text NOT NULL,
  enabled boolean NOT NULL DEFAULT true, since_date date NOT NULL,
  due timestamptz NOT NULL DEFAULT now(), lease uuid, checkpoint jsonb NOT NULL DEFAULT '{}',
  checked timestamptz, fault text, hits bigint NOT NULL DEFAULT 0,
  UNIQUE(matter_id,job_id,actor,source)
);
CREATE INDEX IF NOT EXISTS watch_due ON matter_archive_private.watches(due) WHERE enabled;
CREATE TABLE IF NOT EXISTS matter_archive_private.candidates (
  watch_id uuid REFERENCES matter_archive_private.watches NOT NULL,
  ref text NOT NULL, thread text NOT NULL, subject text NOT NULL, sender text NOT NULL,
  snippet text NOT NULL, reason text NOT NULL, state text NOT NULL
    CHECK(state IN ('pending','dismissed','requested','saved','failed')),
  created timestamptz NOT NULL DEFAULT now(), item_id uuid, PRIMARY KEY(watch_id,ref)
);
CREATE TABLE IF NOT EXISTS matter_archive_private.relations (
  parent uuid NOT NULL, related uuid NOT NULL, actor uuid NOT NULL,
  PRIMARY KEY(parent,related), CHECK (parent<>related)
);
CREATE TABLE IF NOT EXISTS matter_archive_private.case_files (
  matter_id uuid NOT NULL, key text NOT NULL, digest text NOT NULL,
  actor uuid NOT NULL, manifest jsonb NOT NULL, imported timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(matter_id,key)
);
CREATE TABLE IF NOT EXISTS matter_archive_private.shelf (
  matter_id uuid NOT NULL, actor uuid NOT NULL, item_id uuid NOT NULL, PRIMARY KEY(matter_id,actor,item_id)
);
DO $secure$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['watches','candidates','relations','case_files','shelf'] LOOP
    EXECUTE format('ALTER TABLE matter_archive_private.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('REVOKE ALL ON matter_archive_private.%I FROM PUBLIC,anon,authenticated,service_role',t);
  END LOOP;
END $secure$;

-- Pause rather than resuming an old subscription silently after a grant is removed.
CREATE OR REPLACE FUNCTION matter_archive_private.stop_watch() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  UPDATE matter_archive_private.watches SET enabled=false,lease=NULL,fault='Access removed'
    WHERE actor=OLD.user_id AND matter_id=OLD.matter_id AND source=OLD.source;
  RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION matter_archive_private.stop_watch() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS stop_watch ON matter_archive_private.grants;
CREATE TRIGGER stop_watch AFTER DELETE ON matter_archive_private.grants
FOR EACH ROW EXECUTE FUNCTION matter_archive_private.stop_watch();

-- Workers have no user session. Resolve the owner exclusively from the existing subscription.
-- Match the open-account, owner, active dev, job payer and delegated-source checks at every lease and write.
CREATE OR REPLACE FUNCTION matter_archive_private.may_scan(w matter_archive_private.watches)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT w.enabled AND EXISTS (
   SELECT FROM public.matter_archive_members a
   JOIN public.users u ON a.user_id=u.id
   JOIN public.legal_matters m ON m.id=a.matter_id
   JOIN matter_archive_private.grants g ON g.user_id=u.id AND g.matter_id=m.id
   JOIN public.users b ON 'gmail:'||lower(btrim(b.email))=g.source AND NOT b.is_digital_twin AND NOT b.is_sample
   WHERE m.id=w.matter_id AND u.id=w.actor AND g.source=w.source AND a.role='owner' AND a.revoked_at IS NULL
   AND u.role='dev' AND u.archived_at IS NULL AND NOT u.read_only AND NOT u.is_sample
   AND NOT u.is_digital_twin AND NOT u.is_walk_tester
   AND matter_scope_private.open_account(m.kind,m.stage,m.closed_at)
   AND (m.customer_id IS NULL AND m.payer_key LIKE 'n:%' OR m.payer_key='c:'||m.customer_id::text)
   AND EXISTS (SELECT FROM public.matter_archive_scope s WHERE s.matter_id=m.id AND s.is_base)
   AND EXISTS (SELECT FROM public.matter_archive_scope s WHERE s.matter_id=m.id AND s.job_id=w.job_id)
   AND NOT EXISTS (SELECT FROM public.matter_archive_scope s LEFT JOIN public.jobs_ledger j ON j.id=s.job_id
       WHERE s.matter_id=m.id AND (j.id IS NULL OR matter_scope_private.payer(j) IS DISTINCT FROM m.payer_key))
   AND (EXISTS (SELECT FROM auth.users v WHERE v.id=u.id AND u.my_mail_on AND v.email_confirmed_at IS NOT NULL
           AND 'gmail:'||lower(v.email)=w.source AND lower(btrim(u.email))=lower(v.email))
     OR EXISTS (SELECT FROM matter_archive_private.external_access x WHERE x.user_id=u.id
       AND x.source=w.source AND x.authorized_by<>x.user_id AND x.expires_at>statement_timestamp()))
 )
$$;
REVOKE ALL ON FUNCTION matter_archive_private.may_scan(matter_archive_private.watches) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.legal_mail_worker(p_action text, p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' AS $$
DECLARE
 w matter_archive_private.watches; j public.jobs_ledger; f jsonb; rec jsonb; h text;
 chosen uuid; tagged text; need text; state_now text; saved_id uuid; total integer:=0;
BEGIN
 IF p_action='lease' THEN
   SELECT * INTO w FROM matter_archive_private.watches WHERE enabled AND due<=now()
     ORDER BY due,id LIMIT 1 FOR UPDATE SKIP LOCKED;
   IF NOT FOUND THEN RETURN '{}'; END IF;
 ELSE
   SELECT * INTO w FROM matter_archive_private.watches WHERE id=(p_input->>'id')::uuid
     AND lease=(p_input->>'lease')::uuid AND due>now() FOR UPDATE;
   IF NOT FOUND THEN RETURN '{"stale":true}'; END IF;
 END IF;
 IF matter_archive_private.may_scan(w) IS NOT TRUE THEN
   UPDATE matter_archive_private.watches SET enabled=false,lease=NULL,fault='Access changed' WHERE id=w.id;
   RETURN '{"stale":true}';
 END IF;
 IF p_action='lease' THEN
   UPDATE matter_archive_private.watches SET lease=gen_random_uuid(),due=now()+interval '3 minutes'
      WHERE id=w.id RETURNING * INTO w;
   SELECT * INTO j FROM public.jobs_ledger WHERE id=w.job_id;
   SELECT c.ref INTO need FROM matter_archive_private.candidates c
     WHERE c.watch_id=w.id AND c.state='requested' ORDER BY c.created LIMIT 1;
   SELECT t.gmail_thread_id INTO tagged FROM public.email_tag_threads t
     JOIN public.users u ON u.id=t.user_id
     WHERE 'gmail:'||lower(btrim(u.email))=w.source AND t.jobs_ledger_id=w.job_id
       AND t.untagging_at IS NULL AND t.person_id IS NULL AND t.gmail_thread_id>coalesce(w.checkpoint->>'tag','')
       AND NOT coalesce((w.checkpoint->>'searching')::boolean,false) AND (w.checkpoint->>'current' IS NULL OR t.gmail_thread_id=w.checkpoint->>'current')
     ORDER BY t.gmail_thread_id LIMIT 1;
   RETURN jsonb_build_object('id',w.id,'lease',w.lease,'job_id',w.job_id,'source',w.source,
     'since',w.since_date,'checkpoint',w.checkpoint,'linked',tagged,'requested',need,
     'title',j.job_name,'address',j.job_address,'numbers',array[j.click_number,j.hcp_number]||j.prior_numbers);
 ELSIF p_action='known' THEN
   RETURN jsonb_build_object('known',ARRAY(SELECT c.ref FROM matter_archive_private.candidates c
     WHERE c.watch_id=w.id AND c.ref IN (SELECT jsonb_array_elements_text(p_input->'refs')) AND c.state<>'requested'
       AND (c.state<>'pending' OR p_input->>'linked' IS DISTINCT FROM 'true')));
 ELSIF p_action='fail' THEN
   UPDATE matter_archive_private.watches SET lease=NULL,due=now()+interval '15 minutes',
     fault='Mailbox scan interrupted. Check access or retry.' WHERE id=w.id;
   RETURN '{"paused":true}';
 ELSIF p_action<>'finish' OR p_action IS NULL OR jsonb_typeof(p_input->'rows') IS DISTINCT FROM 'array'
   OR jsonb_array_length(p_input->'rows')>10 OR jsonb_typeof(p_input->'checkpoint') IS DISTINCT FROM 'object'
   THEN RAISE EXCEPTION 'Invalid worker request'; END IF;
 FOR f IN SELECT value FROM jsonb_array_elements(p_input->'rows') LOOP
   IF coalesce(f->>'ref','') !~ '^[0-9a-fA-F]+$' THEN RAISE EXCEPTION 'Invalid mail id'; END IF;
   SELECT c.state INTO state_now FROM matter_archive_private.candidates c WHERE c.watch_id=w.id AND c.ref=f->>'ref';
   IF state_now IN ('dismissed','saved','failed') THEN CONTINUE; END IF;
   saved_id:=NULL;
   IF f ? 'record' THEN
     rec:=matter_archive_private.normalize(f->'record');
     IF rec->>'source' IS DISTINCT FROM w.source OR (rec->>'job_id')::uuid IS DISTINCT FROM w.job_id
       OR rec->>'source_id' IS DISTINCT FROM f->>'ref' OR rec->>'channel'<>'email' OR rec->>'fidelity'<>'original'
       OR (f->>'reason' IS DISTINCT FROM 'Linked job thread' AND f->>'reason' IS DISTINCT FROM 'Job number and site'
           AND state_now IS DISTINCT FROM 'requested') THEN RAISE EXCEPTION 'Invalid capture'; END IF;
     IF state_now='pending' AND f->>'reason' IS DISTINCT FROM 'Linked job thread' THEN CONTINUE; END IF;
     rec:=rec||'{"provenance":"scheduled_gmail"}'::jsonb;
     h:=encode(sha256(convert_to(rec::text,'UTF8')),'hex');
     SELECT id INTO saved_id FROM matter_archive_private.items i WHERE i.matter_id=w.matter_id AND i.job_id=w.job_id
       AND i.source=w.source AND i.summary->>'source_id'=f->>'ref' AND i.record_data->>'original_sha256'=rec->>'original_sha256'
       AND NOT EXISTS (SELECT FROM jsonb_array_elements(i.summary->'files') x WHERE x->>'available'='false') LIMIT 1;
     IF saved_id IS NULL THEN
       INSERT INTO matter_archive_private.items(matter_id,job_id,source,sent_at,digest,summary,record_data,captured_by)
       VALUES(w.matter_id,w.job_id,w.source,(rec->>'sent_at')::timestamptz,h,
              matter_archive_private.preview(rec),rec,w.actor) ON CONFLICT DO NOTHING RETURNING id INTO saved_id;
       IF saved_id IS NULL THEN SELECT id INTO saved_id FROM matter_archive_private.items WHERE matter_id=w.matter_id AND digest=h; END IF;
     END IF;
   END IF;
   INSERT INTO matter_archive_private.candidates(watch_id,ref,thread,subject,sender,snippet,reason,state,item_id)
   VALUES(w.id,f->>'ref',coalesce(f->>'thread',''),left(coalesce(f->>'subject',''),300),left(coalesce(f->>'sender',''),250),
     left(coalesce(f->>'snippet',''),500),left(coalesce(f->>'reason','Review'),100),
     CASE WHEN saved_id IS NOT NULL THEN 'saved' WHEN f ? 'failed' THEN 'failed' ELSE 'pending' END,saved_id)
   ON CONFLICT(watch_id,ref) DO UPDATE SET state=excluded.state,item_id=excluded.item_id,reason=excluded.reason
      WHERE candidates.state='requested' OR (candidates.state='pending' AND excluded.state='saved');
   total:=total+1;
 END LOOP;
 UPDATE matter_archive_private.watches SET lease=NULL, checkpoint=p_input->'checkpoint', hits=hits+total, fault=NULL,
   checked=CASE WHEN p_input->>'more'='true' THEN checked ELSE now() END,
   due=CASE WHEN p_input->>'more'='true' OR EXISTS (SELECT FROM matter_archive_private.candidates c
          WHERE c.watch_id=w.id AND c.state='requested') THEN now() ELSE now()+interval '15 minutes' END
 WHERE id=w.id;
 RETURN jsonb_build_object('processed',total);
END $$;
REVOKE ALL ON FUNCTION public.legal_mail_worker(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.legal_mail_worker(text,jsonb) TO service_role;

-- Intake of an external case is a private merge, never a second payer account or an accounting import.
-- Original manifests are immutable and can be retrieved even after a case file is taken off the working list.
CREATE OR REPLACE FUNCTION matter_archive_private.merge_file(m uuid, doc jsonb, jobs uuid[], apply_now boolean)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE
 k text:=doc->>'case_id'; r jsonb; item jsonb; batch jsonb:='[]'; inventory jsonb:='[]';
 d text:=encode(sha256(convert_to(doc::text,'UTF8')),'hex'); old_hash text; result jsonb;
BEGIN
 IF coalesce(k,'') !~ '^[A-Za-z0-9._-]{1,80}$' OR octet_length(doc::text)>4000000
    OR jsonb_typeof(doc->'records') IS DISTINCT FROM 'array'
    OR jsonb_array_length(doc->'records') NOT BETWEEN 1 AND 100
    OR NOT EXISTS (SELECT FROM public.legal_matters l WHERE l.id=m AND l.payer_key=doc->>'payer_key')
    OR (SELECT count(DISTINCT x->>'id') FROM jsonb_array_elements(doc->'records') x)<>jsonb_array_length(doc->'records')
 THEN RAISE EXCEPTION 'Check the payer, file ID and distinct record IDs.'; END IF;
 SELECT digest INTO old_hash FROM matter_archive_private.case_files WHERE matter_id=m AND key=k;
 IF old_hash IS NOT NULL AND old_hash<>d THEN RAISE EXCEPTION 'This case file changed. Compare with the retained version before importing a new revision.'; END IF;
 FOR r IN SELECT value FROM jsonb_array_elements(doc->'records') LOOP
   IF ((r->>'job_id')::uuid=ANY(jobs)) IS NOT TRUE OR coalesce(r->>'id','') !~ '^[A-Za-z0-9._-]{1,80}$'
     OR coalesce(r->>'kind','') NOT IN ('agreement','email','note','action','cost','document')
     OR coalesce(length(btrim(r->>'title')),0) NOT BETWEEN 1 AND 240
     OR (nullif(btrim(r->>'body'),'') IS NULL AND jsonb_array_length(coalesce(r->'files','[]'))=0)
   THEN RAISE EXCEPTION 'Check record kind, job and contents.'; END IF;
   item:=jsonb_build_object('job_id',r->>'job_id','source','local','source_id','case:'||k||':'||(r->>'id'),
     'thread_id','case:'||k||':'||coalesce(r->>'thread',r->>'id'),
     'channel',CASE WHEN r->>'kind'='email' THEN 'email' ELSE 'file' END,
     'direction',coalesce(r->>'direction','unknown'),'sent_at',r->>'date',
     'sender',coalesce(r->>'sender',''),'recipients',coalesce(r->'recipients','[]'::jsonb),
     'subject',r->>'title','body',coalesce(r->>'body',''),'files',coalesce(r->'files','[]'::jsonb),
     'fidelity','reconstructed','metadata',jsonb_build_object('case_file',k,'kind',r->>'kind',
       'due',r->>'due','assigned',r->>'assigned'));
   batch:=batch||jsonb_build_array(item);
   inventory:=inventory||jsonb_build_array(jsonb_build_object('id',r->>'id','title',r->>'title','kind',r->>'kind',
      'job_id',r->>'job_id','files',jsonb_array_length(item->'files')));
 END LOOP;
 result:=matter_archive_private.write_batch('matter_import',apply_now,m,
    jsonb_build_object('items',batch,'coverage',jsonb_build_object('file',k,'kind','external case')),
    ARRAY['local'],jobs);
 IF (result->>'missing_files')::int>0 THEN RAISE EXCEPTION 'Include all referenced files.'; END IF;
 IF apply_now THEN
   INSERT INTO matter_archive_private.case_files(matter_id,key,digest,actor,manifest)
     VALUES(m,k,d,auth.uid(),doc) ON CONFLICT DO NOTHING;
 END IF;
 RETURN result||jsonb_build_object('case_id',k,'inventory',inventory,'digest',d);
END $$;
REVOKE ALL ON FUNCTION matter_archive_private.merge_file(uuid,jsonb,uuid[],boolean) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.legal_desk_operations(p_action text,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' AS $$
DECLARE
 m uuid:=(p_input->>'matter_id')::uuid; u uuid:=auth.uid(); target uuid; j uuid:=(p_input->>'job_id')::uuid;
 sources text[]; jobs uuid[]; s text:=p_input->>'source'; op text:=p_input->>'operation';
 kind text:=regexp_replace(p_action,'^(plan_|apply_)',''); do_write boolean:=starts_with(p_action,'apply_');
 w matter_archive_private.watches; c matter_archive_private.candidates; entry uuid;
 before_state jsonb:='{}'; res jsonb:='{}'; token text; fingerprint text; rev bigint;
 watch_rows jsonb; matches jsonb; files jsonb; related jsonb; storage jsonb; count_matches integer;
 offset_rows int:=greatest(0,coalesce((p_input->>'offset')::int,0)); chosen date;
BEGIN
 IF p_action='get_matter_watchlist' AND matter_scope_private.active_dev() IS TRUE THEN
   RETURN jsonb_build_object('offset',offset_rows,'cases',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (
     SELECT l.id AS matter_id,l.payer_name,count(*) OVER() AS case_count,
       count(DISTINCT a.id) FILTER(WHERE a.enabled) AS enabled,
       count(DISTINCT a.id) FILTER(WHERE a.fault IS NOT NULL OR (a.enabled AND a.due<now()-interval '10 minutes')) AS alerts,
       count(q.ref) FILTER(WHERE q.state IN ('pending','failed')) AS waiting,
       count(q.ref) FILTER(WHERE q.state='saved' AND i.captured_at>=coalesce((p_input->>'since')::timestamptz,now()-interval '1 day')) AS saved,
       min(a.checked) AS oldest_check
     FROM public.matter_archive_members o JOIN public.legal_matters l ON l.id=o.matter_id
     LEFT JOIN matter_archive_private.watches a ON a.actor=u AND a.matter_id=l.id AND matter_archive_private.permitted(a.source)
       AND EXISTS(SELECT FROM matter_archive_private.grants g WHERE g.matter_id=l.id AND g.user_id=u AND g.source=a.source)
     LEFT JOIN matter_archive_private.candidates q ON q.watch_id=a.id
     LEFT JOIN matter_archive_private.items i ON i.id=q.item_id
     WHERE o.user_id=u AND public.matter_archive_allowed(l.id)
     GROUP BY l.id,l.payer_name ORDER BY alerts DESC,waiting DESC,saved DESC,l.id LIMIT 40 OFFSET offset_rows
   ) x),'[]'));
 END IF;
 IF u IS NULL OR public.matter_archive_allowed(m) IS NOT TRUE THEN RAISE EXCEPTION 'Private archive unavailable' USING ERRCODE='42501'; END IF;
 IF kind='matter_link' THEN
   target:=(p_input->>'related_id')::uuid;
   IF target IS NULL OR target=m OR public.matter_archive_allowed(target) IS NOT TRUE THEN RAISE EXCEPTION 'Check both cases.'; END IF;
 END IF;
 PERFORM FROM public.legal_matters WHERE id IN (m,target) ORDER BY id FOR SHARE;
 PERFORM FROM public.matter_archive_members WHERE matter_id IN (m,target) AND user_id=u ORDER BY matter_id FOR UPDATE;
 IF public.matter_archive_allowed(m) IS NOT TRUE OR (target IS NOT NULL AND public.matter_archive_allowed(target) IS NOT TRUE)
 THEN RAISE EXCEPTION 'Access changed.'; END IF;
 jobs:=ARRAY(SELECT job_id FROM public.matter_archive_scope WHERE matter_id=m ORDER BY is_base DESC,job_id);
 sources:=ARRAY(SELECT g.source FROM matter_archive_private.grants g WHERE g.matter_id=m AND g.user_id=u
                AND matter_archive_private.permitted(g.source) ORDER BY g.source);
 IF j IS NOT NULL AND NOT j=ANY(jobs) THEN RAISE EXCEPTION 'Check job scope.'; END IF;
 IF p_action='get_matter_monitor' THEN
   SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.id,'source',a.source,'job_id',a.job_id,
     'since',a.since_date,'enabled',a.enabled,'checked',a.checked,'due',a.due,'fault',a.fault,
     'busy',a.lease IS NOT NULL,'partial',a.checkpoint ? 'tag' OR a.checkpoint ? 'page' OR a.checkpoint ? 'current',
     'late',a.enabled AND a.due<now()-interval '10 minutes',
     'saved',(SELECT count(*) FROM matter_archive_private.candidates q WHERE q.watch_id=a.id AND q.state='saved')
   ) ORDER BY a.source,a.job_id),'[]') INTO watch_rows FROM matter_archive_private.watches a
    WHERE a.matter_id=m AND a.actor=u AND a.source=ANY(sources) AND a.job_id=ANY(jobs) AND (j IS NULL OR a.job_id=j);
   WITH candidates AS (
     SELECT a.source,a.job_id,q.ref,q.subject,q.sender,q.reason,q.snippet,q.state,q.created
     FROM matter_archive_private.watches a JOIN matter_archive_private.candidates q ON a.id=q.watch_id
     WHERE a.actor=u AND a.matter_id=m AND a.source=ANY(sources) AND a.job_id=ANY(jobs) AND (j IS NULL OR a.job_id=j)
       AND CASE WHEN p_input->>'filter'='dismissed' THEN q.state='dismissed' ELSE q.state IN ('pending','failed','requested') END
   ) SELECT (SELECT count(*) FROM candidates),coalesce(jsonb_agg(to_jsonb(x)),'[]') INTO count_matches,matches
       FROM (SELECT * FROM candidates ORDER BY created DESC,source,job_id,ref LIMIT 15 OFFSET offset_rows) x;
   SELECT coalesce(jsonb_agg(jsonb_build_object('id',l.id,'name',l.payer_name,
     'linked',EXISTS(SELECT FROM matter_archive_private.relations b WHERE b.actor=u AND b.parent=m AND b.related=l.id))
     ORDER BY l.payer_name),'[]') INTO related FROM public.legal_matters l JOIN public.matter_archive_members a
     ON l.id=a.matter_id WHERE l.id<>m AND a.user_id=u AND public.matter_archive_allowed(l.id);
   SELECT coalesce(jsonb_agg(jsonb_build_object('key',f.key,'count',jsonb_array_length(f.manifest->'records'),
      'imported',f.imported) ORDER BY f.imported DESC),'[]') INTO files
     FROM matter_archive_private.case_files f WHERE f.matter_id=m AND 'local'=ANY(sources) AND NOT EXISTS
       (SELECT FROM jsonb_array_elements(f.manifest->'records') z WHERE NOT (z->>'job_id')::uuid=ANY(jobs));
   res:=jsonb_build_object('matter_id',m,'jobs',jobs,'payer_key',(SELECT payer_key FROM public.legal_matters WHERE id=m),
     'sources',sources,'watches',watch_rows,'matches',matches,'total',count_matches,'related',related,'files',files,
     'unavailable',(SELECT count(*) FROM matter_archive_private.grants g WHERE g.matter_id=m AND g.user_id=u AND NOT g.source=ANY(sources)),
     'available',ARRAY(SELECT DISTINCT 'gmail:'||lower(btrim(b.email)) FROM public.users b
       WHERE NOT b.is_digital_twin AND NOT b.is_sample AND matter_archive_private.permitted('gmail:'||lower(btrim(b.email)))
       ORDER BY 1));
 ELSIF p_action='get_matter_storage' THEN
   WITH inventory AS (
     SELECT count(*) OVER (PARTITION BY coalesce(nullif(i.record_data->>'rfc_message_id',''),'record:'||i.id)) AS copies,
       i.id,i.job_id,i.summary->>'subject' subject,i.source,i.sent_at,pg_column_size(i.record_data)::bigint bytes,
       EXISTS(SELECT FROM matter_archive_private.shelf b WHERE b.actor=u AND b.matter_id=m AND b.item_id=i.id) hidden,
       EXISTS(SELECT FROM matter_archive_private.exhibits x WHERE x.item_id=i.id) filed,
       EXISTS(SELECT FROM jsonb_array_elements(i.summary->'files') f WHERE f->>'available'='false') missing
     FROM matter_archive_private.items i WHERE i.matter_id=m AND i.source=ANY(sources) AND i.job_id=ANY(jobs) AND (j IS NULL OR i.job_id=j)
   ) SELECT jsonb_build_object('matter_id',m,'total',(SELECT count(*) FROM inventory),
       'bytes',(SELECT coalesce(sum(bytes),0) FROM inventory),'missing',(SELECT count(*) FROM inventory WHERE missing),
       'items',coalesce(jsonb_agg(to_jsonb(x)),'[]')) INTO res
     FROM (SELECT * FROM inventory ORDER BY bytes DESC,id LIMIT 20 OFFSET offset_rows) x;
 ELSIF p_action='get_matter_case_file' THEN
   SELECT jsonb_build_object('matter_id',m,'manifest',f.manifest,'digest',f.digest) INTO res FROM matter_archive_private.case_files f
     WHERE f.matter_id=m AND f.key=p_input->>'case_id' AND 'local'=ANY(sources) AND NOT EXISTS
       (SELECT FROM jsonb_array_elements(f.manifest->'records') z WHERE NOT (z->>'job_id')::uuid=ANY(jobs));
   IF res IS NULL THEN RAISE EXCEPTION 'File unavailable.'; END IF;
   IF p_input ? 'offset' THEN
     res:=(res-'manifest')||jsonb_build_object('offset',offset_rows,'characters',length((res->'manifest')::text),
       'text',substr((res->'manifest')::text,offset_rows+1,12000));
   END IF;
 ELSE
   IF p_action IS NULL OR NOT (starts_with(p_action,'plan_') OR do_write) THEN RAISE EXCEPTION 'Unsupported request.'; END IF;
   SELECT coalesce(max(a.id),0) INTO rev FROM matter_archive_private.audit a
     WHERE a.matter_id=m AND starts_with(a.action,'apply_') AND a.plan_hash IS NOT NULL;
   IF kind IN ('matter_watch','matter_match') THEN
     IF (s=ANY(sources) AND s LIKE 'gmail:%' AND j=ANY(jobs)) IS NOT TRUE THEN RAISE EXCEPTION 'Approve this mailbox and job first.'; END IF;
     SELECT * INTO w FROM matter_archive_private.watches a WHERE a.actor=u AND a.matter_id=m AND a.job_id=j AND a.source=s FOR UPDATE;
     IF kind='matter_watch' THEN
       IF op='start' THEN
         chosen:=(p_input->>'since')::date;
         IF chosen IS NULL OR chosen>public.app_today() OR chosen<'1970-01-01' THEN RAISE EXCEPTION 'Check start date.'; END IF;
       ELSIF op IS NULL OR op NOT IN ('pause','retry','rescan') OR w.id IS NULL OR (op<>'pause' AND NOT w.enabled)
         THEN RAISE EXCEPTION 'Check monitoring state.';
       END IF;
       before_state:=jsonb_build_object('enabled',w.enabled,'since',w.since_date);
       res:=jsonb_build_object('since',coalesce(chosen,w.since_date),'source',s,'job_id',j);
     ELSE
       SELECT * INTO c FROM matter_archive_private.candidates a WHERE a.watch_id=w.id AND a.ref=p_input->>'ref' FOR UPDATE;
       IF NOT FOUND OR c.state IN ('requested','saved') OR op IS NULL OR op NOT IN ('preserve','dismiss','restore')
         OR (op='preserve' AND NOT w.enabled) OR (c.state='dismissed')<>(op='restore') THEN RAISE EXCEPTION 'Check match status.'; END IF;
       before_state:=jsonb_build_object('state',c.state);
       res:=jsonb_build_object('subject',c.subject,'source',s,'job_id',j,'reason',c.reason);
     END IF;
   ELSIF kind='matter_link' THEN
     IF op IS NULL OR op NOT IN ('link','unlink') OR (op='link')=EXISTS(SELECT FROM matter_archive_private.relations b
       WHERE b.actor=u AND b.parent=m AND b.related=target) THEN RAISE EXCEPTION 'Check relationship.'; END IF;
     res:=jsonb_build_object('related_id',target,'name',(SELECT payer_name FROM public.legal_matters WHERE id=target));
   ELSIF kind='matter_merge' THEN
     IF NOT 'local'=ANY(sources) OR op IS DISTINCT FROM 'merge' THEN RAISE EXCEPTION 'Approve local records first.'; END IF;
     res:=matter_archive_private.merge_file(m,p_input->'manifest',jobs,false);
   ELSIF kind='matter_visibility' THEN
     entry:=(p_input->>'item_id')::uuid;
     IF op IS NULL OR op NOT IN ('exclude','restore') OR NOT EXISTS (SELECT FROM matter_archive_private.items i WHERE
       i.id=entry AND i.matter_id=m AND i.source=ANY(sources) AND i.job_id=ANY(jobs))
       OR (op='exclude' AND EXISTS(SELECT FROM matter_archive_private.exhibits e WHERE e.item_id=entry))
       OR (op='exclude')=EXISTS(SELECT FROM matter_archive_private.shelf b WHERE b.item_id=entry AND b.actor=u AND b.matter_id=m)
       THEN RAISE EXCEPTION 'Check visibility or exhibit status.'; END IF;
     res:=jsonb_build_object('subject',(SELECT summary->>'subject' FROM matter_archive_private.items WHERE id=entry));
   ELSE RAISE EXCEPTION 'Unknown operation.'; END IF;
   fingerprint:=encode(sha256(convert_to(jsonb_build_array(u,m,p_input-'plan_hash',kind,rev,before_state,sources,jobs,res)::text,'UTF8')),'hex');
   IF do_write THEN
     token:=p_input->>'plan_hash';
     IF NOT EXISTS (SELECT FROM matter_archive_private.audit a WHERE a.actor=u AND a.matter_id=m AND a.action='plan_'||kind
         AND a.plan_hash=token AND a.request_digest=fingerprint AND a.at_time>now()-interval '30 minutes')
        THEN RAISE EXCEPTION 'Preview expired or changed. Refresh and review again.'; END IF;
     IF kind='matter_watch' THEN
       IF op='start' THEN
         INSERT INTO matter_archive_private.watches(matter_id,actor,job_id,source,since_date)
           VALUES(m,u,j,s,chosen) ON CONFLICT(matter_id,job_id,actor,source) DO UPDATE
           SET since_date=excluded.since_date,enabled=true,checkpoint='{}',lease=NULL,checked=NULL,due=now(),fault=NULL;
       ELSE
         UPDATE matter_archive_private.watches SET enabled=op<>'pause',lease=NULL,due=now(),fault=NULL,
           checkpoint=CASE WHEN op='rescan' THEN '{}' ELSE checkpoint END,
           checked=CASE WHEN op='rescan' THEN NULL ELSE checked END WHERE id=w.id;
       END IF;
     ELSIF kind='matter_match' THEN
       UPDATE matter_archive_private.candidates SET state=CASE op WHEN 'dismiss' THEN 'dismissed' WHEN 'restore' THEN 'pending' ELSE 'requested' END
       WHERE watch_id=w.id AND ref=c.ref;
       UPDATE matter_archive_private.watches SET due=now(),lease=NULL WHERE id=w.id;
     ELSIF kind='matter_link' THEN
       IF op='link' THEN INSERT INTO matter_archive_private.relations VALUES(m,target,u);
       ELSE DELETE FROM matter_archive_private.relations b WHERE parent=m AND b.related=target AND actor=u; END IF;
     ELSIF kind='matter_merge' THEN
       res:=matter_archive_private.merge_file(m,p_input->'manifest',jobs,true);
     ELSIF op='exclude' THEN INSERT INTO matter_archive_private.shelf VALUES(m,u,entry);
     ELSE DELETE FROM matter_archive_private.shelf WHERE matter_id=m AND item_id=entry AND actor=u; END IF;
   ELSE token:=encode(extensions.gen_random_bytes(32),'hex'); END IF;
   res:=res||jsonb_build_object('matter_id',m,'operation',op,'applied',do_write,'plan_hash',token,'audience','matter_owner_only',
     'released_to_firm',false,'job_visible',false,'source_writes',false,'billing_changed',false,'notifications',false);
 END IF;
 INSERT INTO matter_archive_private.audit(matter_id,actor,action,plan_hash,request_digest,details)
   VALUES(m,u,p_action,token,fingerprint,jsonb_build_object('operation',op,'related',target,'job',j,'item',entry));
 RETURN res;
END $$;
REVOKE ALL ON FUNCTION public.legal_desk_operations(text,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.legal_desk_operations(text,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION matter_archive_private.search(
  p_matter uuid, p_input jsonb, p_sources text[], p_jobs uuid[])
RETURNS jsonb LANGUAGE plpgsql SET search_path = '' SET timezone = 'UTC' AS $$
DECLARE
  v_id uuid := (p_input->>'id')::uuid;
  v_view text := coalesce(p_input->>'view','all');
  v_query text := lower(nullif(btrim(p_input->>'q'),''));
  v_limit int := least(250,greatest(1,coalesce((p_input->>'limit')::int,50)));
  v_offset int := greatest(0,coalesce((p_input->>'offset')::int,0));
  v_to text := p_input->>'to';
  v_items jsonb;
  v_total bigint;
  v_coverage jsonb;
BEGIN
  IF v_view NOT IN ('all','evidence','communications') THEN RAISE EXCEPTION 'Invalid view'; END IF;
  WITH matches AS MATERIALIZED (
    SELECT i.id, i.sent_at, e.links
    FROM matter_archive_private.items i
    LEFT JOIN LATERAL (
      SELECT jsonb_agg(jsonb_build_object('id',x.id,'part_id',nullif(x.part_id,''),
         'title',x.title,'explanation',x.explanation,'event_id',x.event_id,'dated_on',x.dated_on)
         ORDER BY x.promoted_at,x.id) AS links,
         bool_or(strpos(lower(x.title || ' ' || x.explanation),v_query)>0) AS matched
      FROM matter_archive_private.exhibits x WHERE x.item_id = i.id
    ) e ON true
    WHERE i.matter_id = p_matter AND i.source = ANY(p_sources) AND i.job_id = ANY(p_jobs)
      AND (v_id IS NULL OR i.id = v_id)
      AND (v_id IS NOT NULL OR e.links IS NOT NULL OR p_input->>'working' IS DISTINCT FROM 'true'
           OR NOT EXISTS (SELECT FROM matter_archive_private.shelf a WHERE a.actor=auth.uid()
              AND a.matter_id=p_matter AND a.item_id=i.id))
      AND (p_input->>'job_id' IS NULL OR i.job_id = (p_input->>'job_id')::uuid)
      AND (p_input->>'channel' IS NULL OR i.summary->>'channel' = p_input->>'channel')
      AND (p_input->>'direction' IS NULL OR i.summary->>'direction' = p_input->>'direction')
      AND (p_input->>'sender' IS NULL OR strpos(lower(i.summary->>'sender'),lower(p_input->>'sender')) > 0)
      AND (p_input->>'from' IS NULL OR i.sent_at >= (p_input->>'from')::timestamptz)
      AND (v_to IS NULL OR CASE WHEN length(v_to)=10 THEN i.sent_at < v_to::date + 1
                               ELSE i.sent_at <= v_to::timestamptz END)
      AND (p_input->>'has_attachment' IS NULL OR
         (jsonb_array_length(i.summary->'files')>0) = (p_input->>'has_attachment')::boolean)
      AND (v_view <> 'evidence' OR e.links IS NOT NULL)
      AND (p_input->>'in_evidence' IS NULL OR (e.links IS NOT NULL) = (p_input->>'in_evidence')::boolean)
      AND (v_query IS NULL OR (v_view <> 'communications' AND e.matched)
        OR strpos(lower(concat_ws(' ',i.summary->>'subject',i.summary->>'sender',
             i.summary->>'recipients',i.record_data->>'body',i.record_data->>'rfc_message_id',
             i.summary->>'source_id',i.summary->>'thread_id')),v_query)>0
        OR EXISTS (SELECT FROM jsonb_array_elements(i.record_data->'files') f
          WHERE strpos(lower(concat_ws(' ',f->>'name',f->>'text')),v_query)>0
             OR EXISTS (SELECT FROM jsonb_array_elements_text(f->'pages') pg
                        WHERE strpos(lower(pg),v_query)>0)))
  ), page AS (
    SELECT * FROM matches ORDER BY sent_at DESC,id LIMIT v_limit OFFSET v_offset
  )
  SELECT (SELECT count(*) FROM matches), coalesce(jsonb_agg(
    (CASE WHEN v_id IS NULL THEN i.summary ELSE i.record_data END)
    || jsonb_build_object('id',i.id,'digest',i.digest,'evidence',coalesce(p.links,'[]'),
      'page_hits',coalesce((SELECT jsonb_agg(jsonb_build_object('part_id',f->>'part_id','page',pg.n))
        FROM jsonb_array_elements(i.record_data->'files') f
        CROSS JOIN LATERAL jsonb_array_elements_text(f->'pages') WITH ORDINALITY pg(t,n)
        WHERE v_query IS NOT NULL AND strpos(lower(pg.t),v_query)>0),'[]'))
    ORDER BY p.sent_at DESC,p.id),'[]')
  INTO v_total,v_items FROM page p JOIN matter_archive_private.items i ON i.id = p.id;

  -- Coverage is opaque reviewer input. Never split it across audiences or leak
  -- stale mailbox counts when even one grant in the original snapshot is lost.
  SELECT r.coverage INTO v_coverage FROM matter_archive_private.imports r
    WHERE r.matter_id = p_matter AND r.user_id = auth.uid()
      AND r.sources <@ p_sources AND r.job_ids <@ p_jobs
    ORDER BY r.imported_at DESC LIMIT 1;
  RETURN jsonb_build_object('items',v_items,'total',v_total,'coverage',coalesce(v_coverage,'{}'),
    'coverage_provenance','reviewer_supplied','limit',v_limit,'offset',v_offset);
END $$;

-- Nothing polls a customer's account until the owner confirms a watch.
DO $schedule$
BEGIN
 IF EXISTS (SELECT FROM pg_extension WHERE extname='pg_cron') THEN
   PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname='legal-mail-watch';
   PERFORM cron.schedule('legal-mail-watch','* * * * *',$task$
     SELECT net.http_post(
       url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='PROJECT_URL')||'/functions/v1/legal-mail-watch',
       headers := jsonb_build_object('Content-Type','application/json','X-Cron-Secret',
         (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='CRON_SECRET')),
       body := '{}'::jsonb, timeout_milliseconds := 55000)
     WHERE EXISTS(SELECT FROM matter_archive_private.watches WHERE enabled AND due<=now());
   $task$);
 END IF;
END $schedule$;

SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
