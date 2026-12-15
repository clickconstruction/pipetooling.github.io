BEGIN;
SET bed.today='2026-12-15';
SET request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
INSERT INTO users(id,role) VALUES(auth.uid(),'dev');
DO $$
DECLARE
 a uuid := '00000000-0000-0000-0000-000000000011';
 b uuid := '00000000-0000-0000-0000-000000000012';
 c uuid := '00000000-0000-0000-0000-000000000013';
 paper uuid; history uuid; snap jsonb; r text;
BEGIN
 ASSERT lien_notice_dispatch_ready(a) AND NOT lien_notice_dispatch_ready(b);
 ASSERT (lien_owner_reviews_for_jobs(ARRAY[a,b])->a::text->>'ready')::boolean;
 ASSERT NOT (lien_owner_reviews_for_jobs(ARRAY[a,b])->b::text->>'ready')::boolean;
 ASSERT NOT lien_notice_dispatch_ready(c);
 PERFORM confirm_lien_owner(c,lien_owner_review(c)->'snapshot');
 ASSERT (lien_owner_review(c)->>'ready')::boolean AND (lien_owner_review(c)->>'stale_paper')::boolean;
 ASSERT NOT lien_notice_dispatch_ready(c);
 UPDATE job_lien_desk_items SET printed_at=NULL,signed_at=NULL WHERE job_id=c;
 UPDATE job_lien_desk_items SET printed_at=clock_timestamp(),signed_at=clock_timestamp() WHERE job_id=c;
 PERFORM confirm_lien_owner(c,lien_owner_review(c)->'snapshot');
 ASSERT lien_notice_dispatch_ready(c);
 UPDATE customer_addresses SET note='checked',updated_at=now(),owner_company='  BIRCH ' WHERE id=a;
 ASSERT lien_notice_dispatch_ready(a);
 INSERT INTO job_lien_desk_items(job_id,kind,status,printed_at,signed_at,approved_at)
   VALUES(a,'notice_53_056','approved',now(),now(),now()) RETURNING id INTO paper;
 INSERT INTO job_lien_filings(job_id,kind) VALUES(a,'notice_53_056') RETURNING id INTO history;
 UPDATE jobs_ledger SET customer_address_id=a WHERE id=b;
 ASSERT NOT lien_notice_dispatch_ready(b);
 PERFORM confirm_lien_owner(b,lien_owner_review(b)->'snapshot');
 ASSERT lien_notice_dispatch_ready(b);
 snap := lien_owner_review(a)->'snapshot';
 UPDATE customer_addresses SET owner_company='Oak',owner_mailing_address='Box 7',owner_confirmed_at=clock_timestamp(),owner_confirmed_by=auth.uid() WHERE id=a;
 ASSERT (SELECT owner_confirmed_at IS NULL AND owner_confirmed_by IS NULL AND parcel_id='P1' FROM customer_addresses WHERE id=a);
 ASSERT NOT lien_notice_dispatch_ready(a) AND NOT lien_notice_dispatch_ready(b);
 UPDATE customer_addresses SET owner_confirmed_at=now(),owner_confirmed_by=auth.uid() WHERE id=a;
 ASSERT (SELECT owner_confirmed_at IS NULL FROM customer_addresses WHERE id=a);
 BEGIN PERFORM confirm_lien_owner(a,snap); ASSERT false; EXCEPTION WHEN raise_exception THEN NULL; END;
 BEGIN INSERT INTO job_lien_filings(job_id,kind) VALUES(a,'notice_53_056'); ASSERT false; EXCEPTION WHEN raise_exception THEN NULL; END;
 BEGIN UPDATE job_lien_desk_items SET status='sent' WHERE id=paper; ASSERT false; EXCEPTION WHEN raise_exception THEN NULL; END;
 BEGIN INSERT INTO job_lien_filings(job_id,kind,by_hand,sends) VALUES(a,'notice_53_056',true,'[{"sent_on":"2026-12-16"}]'); ASSERT false; EXCEPTION WHEN raise_exception THEN NULL; END;
 INSERT INTO job_lien_filings(job_id,kind,by_hand,sends) VALUES(a,'notice_53_056',true,'[{"sent_on":"2026-12-14"}]');
 ASSERT EXISTS(SELECT FROM job_lien_filings WHERE id=history);
 PERFORM confirm_lien_owner(a,lien_owner_review(a)->'snapshot');
 ASSERT (lien_owner_review(a)->>'ready')::boolean AND NOT lien_notice_dispatch_ready(a) AND NOT lien_notice_dispatch_ready(b);
 UPDATE job_lien_desk_items SET printed_at=NULL,signed_at=NULL WHERE id=paper;
 ASSERT lien_notice_dispatch_ready(a);
 UPDATE job_lien_desk_items SET signed_at=clock_timestamp(),printed_at=clock_timestamp() WHERE id=paper;
 ASSERT NOT lien_mail_ready(a,ARRAY[paper],now());
 ASSERT lien_mail_ready(a,ARRAY[paper],clock_timestamp());
 INSERT INTO job_property_owners(job_id,company_name,mailing_address) VALUES(a,'New','Box 8');
 ASSERT NOT lien_notice_dispatch_ready(a);
 PERFORM confirm_lien_owner(a,lien_owner_review(a)->'snapshot');
 ASSERT NOT lien_notice_dispatch_ready(a);
 UPDATE job_lien_desk_items SET printed_at=NULL,signed_at=NULL WHERE id=paper;
 UPDATE job_property_owners SET owner_phone='555-0101' WHERE job_id=a;
 ASSERT lien_notice_dispatch_ready(a);
 UPDATE job_property_owners SET mailing_address='Box 9' WHERE job_id=a;
 ASSERT NOT lien_notice_dispatch_ready(a);
 DELETE FROM job_property_owners WHERE job_id=a;
 ASSERT NOT lien_notice_dispatch_ready(a);
 FOREACH r IN ARRAY ARRAY['dev','master_technician','assistant','controller','subcontractor','helpers','estimator','primary','superintendent'] LOOP
   UPDATE users SET role=r WHERE id=auth.uid();
   IF r IN ('dev','master_technician','assistant','controller') THEN
     PERFORM confirm_lien_owner(a,lien_owner_review(a)->'snapshot');
     ASSERT lien_notice_dispatch_ready(a);
     UPDATE customer_addresses SET legal_description=r WHERE id=a;
     ASSERT NOT lien_notice_dispatch_ready(a);
   ELSE
     ASSERT lien_owner_review(a) IS NULL;
     BEGIN PERFORM confirm_lien_owner(a,snap); ASSERT false; EXCEPTION WHEN raise_exception THEN NULL; END;
   END IF;
 END LOOP;
END $$;
ROLLBACK;
