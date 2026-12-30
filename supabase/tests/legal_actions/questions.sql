-- Run from isolated.sql, inside its rollback-only fixture.
CREATE SCHEMA matter_archive_private;
ALTER TABLE users ADD COLUMN read_only boolean DEFAULT false;
CREATE FUNCTION apply_read_only_write_blocks() RETURNS void LANGUAGE sql AS $$ SELECT NULL::void $$;
CREATE FUNCTION apply_read_only_stmt_blocks() RETURNS void LANGUAGE sql AS $$ SELECT NULL::void $$;
CREATE FUNCTION apply_digital_twin_write_blocks() RETURNS void LANGUAGE sql AS $$ SELECT NULL::void $$;
CREATE FUNCTION apply_archived_read_blocks() RETURNS void LANGUAGE sql AS $$ SELECT NULL::void $$;
\i supabase/migrations/20261230191428_legal_discovery_questions.sql
\i supabase/migrations/20261230191428_legal_discovery_questions.sql
\i supabase/tests/legal_actions/question_sources.sql
DO $$
DECLARE
  d uuid := gen_random_uuid(); worker uuid := gen_random_uuid(); rid uuid; r text;
  m uuid := gen_random_uuid(); m2 uuid := gen_random_uuid(); per uuid := gen_random_uuid();
  data jsonb := jsonb_build_object('matter_id',m,'questions','[{"body":"Where is the receipt?","notes":"Check ledger."},{"body":"Who signed?"}]'::jsonb);
  saved jsonb; i uuid;
BEGIN
  INSERT INTO users(id,name,role) VALUES (d,'Test','dev'),(worker,'Test employee','assistant');
  INSERT INTO legal_matters(id,payer_name,payer_key,kind) VALUES(m,'Example','c:q','account'),(m2,'Second','c:b','account'),(per,'Other','p:q','person');
  ASSERT NOT has_function_privilege('anon','legal_discovery_questions(uuid,boolean)','execute');
  ASSERT NOT has_table_privilege('authenticated','matter_archive_private.discovery_questions','select,insert,update,delete');
  PERFORM set_config('test.actor',d::text,true);
  ASSERT (dev_legal_question_write(data)->>'dry_run')::boolean;
  ASSERT legal_discovery_questions(m)->'items'='[]'::jsonb;
  saved := dev_legal_question_write(data,false);
  ASSERT jsonb_array_length(saved->'ids')=2 AND saved->>'firm_reads_it'='false';
  i := (saved->'ids'->>0)::uuid;
  ASSERT jsonb_array_length(legal_discovery_questions()->'items')=2;
  ASSERT legal_discovery_questions(m2)->'items'='[]'::jsonb;
  ASSERT NOT EXISTS (SELECT FROM legal_matter_entries WHERE matter_id=m);
  BEGIN
    PERFORM dev_legal_question_write(jsonb_set(data,'{questions}','[{"body":"New?"},{"body":"who signed?"}]'),false);
    ASSERT false;
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'Duplicate%'; END;
  ASSERT jsonb_array_length(legal_discovery_questions(m)->'items')=2;
  BEGIN
    PERFORM dev_legal_question_write(jsonb_set(data,'{matter_id}',to_jsonb(per)),false);
    ASSERT false;
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'Select%'; END;
  FOREACH r IN ARRAY ARRAY['assistant','controller','master_technician','subcontractor','helpers','estimator','primary','superintendent'] LOOP
    UPDATE users SET role=r WHERE id=worker;
    PERFORM set_config('test.actor',worker::text,true);
    BEGIN PERFORM dev_legal_question_write(data); ASSERT false; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    IF r IN ('assistant','controller','master_technician') THEN
      ASSERT jsonb_array_length(legal_discovery_questions(m)->'items')=2;
    ELSE
      BEGIN PERFORM legal_discovery_questions(); ASSERT false; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
      BEGIN PERFORM legal_discovery_answer(m,i,1,'Denied','[]'); ASSERT false; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
      BEGIN PERFORM legal_discovery_update(m,'ask',NULL,NULL,'Who?'); ASSERT false; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    END IF;
  END LOOP;
  UPDATE users SET role='controller' WHERE id=worker;
  rid := (legal_discovery_update(m,'ask',NULL,NULL,'What was sent?')->>'id')::uuid;
  ASSERT EXISTS (SELECT FROM matter_archive_private.discovery_questions WHERE id=rid AND origin='office');
  PERFORM legal_discovery_update(m,'assign',i,1,NULL,worker);
  BEGIN PERFORM legal_discovery_update(m,'answer',i,1,'Old'); ASSERT false;
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'This question%'; END;
  BEGIN PERFORM legal_discovery_update(m2,'answer',i,2,'Wrong matter'); ASSERT false;
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'This question%'; END;
  PERFORM legal_discovery_update(m,'answer',i,2,'See receipt 12.');
  saved := legal_discovery_questions(m,true)->'items'->0;
  ASSERT saved->'answer_sources'='[]'::jsonb AND NOT (saved?'answer_refs');
  ASSERT saved->>'origin'='ai' AND saved->>'owner_id'=worker::text AND saved->>'responded_by'=worker::text AND saved->>'response'='See receipt 12.';
  ASSERT jsonb_array_length(legal_discovery_questions(m)->'items')=2;
  UPDATE users SET read_only=true WHERE id=worker;
  BEGIN PERFORM legal_discovery_answer(m,rid,1,'Blocked','[]'); ASSERT false; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM legal_discovery_update(m,'ask',NULL,NULL,'Who?'); ASSERT false; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('test.actor',d::text,true);
  UPDATE legal_matters SET closed_at=now() WHERE id=m;
  BEGIN PERFORM legal_discovery_answer(m,rid,1,'Closed','[]'); ASSERT false; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'Select%'; END;
  ASSERT legal_discovery_questions()->'items'='[]'::jsonb;
  BEGIN PERFORM dev_legal_question_write(data,false); ASSERT false; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'Select%'; END;
END $$;

DO $$
DECLARE
  d uuid:=gen_random_uuid(); worker uuid:=gen_random_uuid(); m uuid:=gen_random_uuid();
  a uuid:=gen_random_uuid(); j uuid:=gen_random_uuid(); f uuid:=gen_random_uuid();
  doc jsonb:=jsonb_build_object('kind','document','id',f);
  mail jsonb:=jsonb_build_object('kind','archive','id',a,'part_id','file-2');
  initial jsonb:=jsonb_build_object('matter_id',m,'questions',jsonb_build_array(
    jsonb_build_object('body','What did they send?','sources',jsonb_build_array(mail))));
  x jsonb; payload jsonb; i uuid; other uuid; bad jsonb;
BEGIN
  INSERT INTO users(id,name,role) VALUES (d,'Test','dev'),(worker,'Office','controller');
  INSERT INTO legal_matters(id,payer_name,payer_key,kind) VALUES (m,'Account','c:example','account');
  INSERT INTO legal_matter_documents VALUES(f,m,'Evidence',current_date,NULL);
  INSERT INTO matter_archive_scope VALUES(m,j);
  INSERT INTO matter_archive_members VALUES(m,d,'owner',NULL);
  INSERT INTO matter_archive_private.grants VALUES(m,d,'local');
  INSERT INTO matter_archive_private.items VALUES(a,m,j,'local',
    '{"subject":"Restricted mail","files":[{"name":"memo.pdf","part_id":"file-2","available":true}]}',now(),'abc');
  ASSERT NOT has_function_privilege('anon','legal_discovery_cite(uuid,jsonb,uuid,integer,text)','execute');
  PERFORM set_config('test.actor',d::text,true);
  ASSERT dev_legal_question_write(initial)#>>'{questions,0,sources,0,filename}'='memo.pdf';
  ASSERT legal_discovery_questions(m)->'items'='[]'::jsonb;
  i:=(dev_legal_question_write(initial,false)#>>'{ids,0}')::uuid;
  payload:=jsonb_build_object('matter_id',m,'questions',jsonb_build_array(
    jsonb_build_object('question_id',i,'revision',1,'sources',jsonb_build_array(doc))));
  ASSERT dev_legal_question_write(payload)#>>'{questions,0,body}'='What did they send?';
  FOR bad IN SELECT value FROM jsonb_array_elements(jsonb_build_array(mail,mail||'{"part_id":"file-1"}',doc||'{"title":"Fake"}')) LOOP
    BEGIN
      PERFORM dev_legal_question_write(jsonb_set(payload,'{questions,0,sources}',jsonb_build_array(bad)),false);
      ASSERT false;
    EXCEPTION WHEN raise_exception THEN NULL; END;
  END LOOP;
  UPDATE legal_matter_documents SET matter_id=gen_random_uuid() WHERE id=f;
  BEGIN
    PERFORM dev_legal_question_write(payload||jsonb_build_object('questions',
      '[{"body":"Transient?"}]'::jsonb || (payload->'questions')),false); ASSERT false;
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'A source%'; END;
  ASSERT jsonb_array_length(legal_discovery_questions(m)->'items')=1;
  UPDATE legal_matter_documents SET matter_id=m WHERE id=f;
  ASSERT dev_legal_question_write(payload,false)#>>'{ids,0}'=i::text;
  BEGIN PERFORM dev_legal_question_write(payload,false); ASSERT false;
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'Check question%'; END;
  x:=legal_discovery_questions(m)#>'{items,0}';
  ASSERT x->>'origin'='ai' AND x->>'revision'='2' AND x#>>'{sources,0,digest}'='abc'
    AND x#>>'{sources,1,title}'='Evidence' AND NOT (x?'source_refs');
  ASSERT NOT has_function_privilege('anon','legal_discovery_answer(uuid,uuid,integer,text,jsonb)','execute');
  ASSERT NOT has_function_privilege('authenticated','matter_archive_private.discovery_source_labels(uuid,jsonb)','execute');
  ASSERT x->'answer_sources'='[]'::jsonb;
  BEGIN PERFORM legal_discovery_answer(m,i,1,'Stale',jsonb_build_array(doc)); ASSERT false;
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'This question%'; END;
  -- Rejection of any selected source must roll back the answer and revision.
  FOR bad IN SELECT value FROM jsonb_array_elements(jsonb_build_array('[]'::jsonb,
    jsonb_build_array(doc,doc),jsonb_build_array(doc,mail||'{"part_id":"missing"}'),
    jsonb_build_array(doc,doc||jsonb_build_object('id',gen_random_uuid())))) LOOP
    BEGIN PERFORM legal_discovery_answer(m,i,2,'Rejected',bad); ASSERT false;
    EXCEPTION WHEN raise_exception THEN NULL; END;
  END LOOP;
  ASSERT legal_discovery_questions(m)#>'{items,0}'=x;
  DELETE FROM matter_archive_private.grants WHERE user_id=d;
  BEGIN PERFORM legal_discovery_answer(m,i,2,'No grant',jsonb_build_array(mail)); ASSERT false;
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'A source%'; END;
  ASSERT legal_discovery_questions(m)#>'{items,0,sources,0}'='{"kind":"restricted"}'::jsonb;
  PERFORM set_config('test.actor',worker::text,true);
  x:=legal_discovery_questions(m);
  ASSERT x::text NOT LIKE '%memo.pdf%' AND x::text NOT LIKE '%'||a::text||'%';
  BEGIN PERFORM legal_discovery_answer(m,i,2,'Not owner',jsonb_build_array(mail)); ASSERT false;
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM legal_discovery_cite(m,jsonb_build_array(mail),NULL,NULL,'What else?'); ASSERT false;
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  other:=(legal_discovery_cite(m,jsonb_build_array(doc),NULL,NULL,'Which page?')->>'id')::uuid;
  ASSERT EXISTS(SELECT FROM matter_archive_private.discovery_questions WHERE id=other AND origin='office');
  PERFORM set_config('test.actor',d::text,true);
  INSERT INTO matter_archive_private.grants VALUES(m,d,'local');
  PERFORM legal_discovery_cite(m,jsonb_build_array(mail-'part_id'),other,1);
  PERFORM legal_discovery_answer(m,i,2,'Confirmed',jsonb_build_array(mail-'part_id',mail));
  x:=legal_discovery_questions(m,true)#>'{items,0}';
  ASSERT x->>'origin'='ai' AND x->>'response'='Confirmed' AND x->>'responded_by'=d::text AND x->>'revision'='3';
  ASSERT x#>>'{sources,0,part_id}'='file-2' AND x#>>'{sources,1,title}'='Evidence';
  ASSERT x#>>'{answer_sources,0,kind}'='archive' AND x#>>'{answer_sources,0,part_id}' IS NULL
    AND x#>>'{answer_sources,1,part_id}'='file-2' AND NOT (x?'answer_refs' OR x?'source_refs');
  BEGIN PERFORM legal_discovery_answer(m,i,3,'Overwrite',jsonb_build_array(doc)); ASSERT false;
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'This question%'; END;
  PERFORM set_config('test.actor',worker::text,true);
  x:=legal_discovery_questions(m,true)#>'{items,0}';
  ASSERT x->'answer_sources'='[{"kind":"restricted"},{"kind":"restricted"}]'::jsonb AND x::text NOT LIKE '%'||a::text||'%';
  PERFORM legal_discovery_answer(m,other,2,'Page one.',jsonb_build_array(doc));
  PERFORM set_config('test.actor',d::text,true);
  UPDATE legal_matter_documents SET voided_at=now() WHERE id=f;
  SELECT value INTO x FROM jsonb_array_elements(legal_discovery_questions(m,true)->'items') WHERE value->>'id'=other::text;
  ASSERT x->'answer_sources'='[{"kind":"restricted"}]'::jsonb AND x->>'responded_by'=worker::text;
  ASSERT x->>'origin'='office' AND x#>>'{sources,0,kind}'='restricted' AND x#>>'{sources,1,title}'='Restricted mail';
  BEGIN PERFORM legal_discovery_cite(m,jsonb_build_array(mail),other,3); ASSERT false;
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'This question%'; END;
END $$;
