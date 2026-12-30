-- Run from isolated.sql, inside its rollback-only fixture.
CREATE SCHEMA matter_archive_private;
ALTER TABLE users ADD COLUMN read_only boolean DEFAULT false;
CREATE FUNCTION apply_read_only_write_blocks() RETURNS void LANGUAGE sql AS $$ SELECT NULL::void $$;
CREATE FUNCTION apply_read_only_stmt_blocks() RETURNS void LANGUAGE sql AS $$ SELECT NULL::void $$;
CREATE FUNCTION apply_digital_twin_write_blocks() RETURNS void LANGUAGE sql AS $$ SELECT NULL::void $$;
CREATE FUNCTION apply_archived_read_blocks() RETURNS void LANGUAGE sql AS $$ SELECT NULL::void $$;
\i supabase/migrations/20261230191428_legal_discovery_questions.sql
\i supabase/migrations/20261230191428_legal_discovery_questions.sql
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
  ASSERT saved->>'origin'='ai' AND saved->>'owner_id'=worker::text AND saved->>'responded_by'=worker::text AND saved->>'response'='See receipt 12.';
  ASSERT jsonb_array_length(legal_discovery_questions(m)->'items')=2;
  UPDATE users SET read_only=true WHERE id=worker;
  BEGIN PERFORM legal_discovery_update(m,'ask',NULL,NULL,'Who?'); ASSERT false; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('test.actor',d::text,true);
  UPDATE legal_matters SET closed_at=now() WHERE id=m;
  ASSERT legal_discovery_questions()->'items'='[]'::jsonb;
  BEGIN PERFORM dev_legal_question_write(data,false); ASSERT false; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'Select%'; END;
END $$;
