SET lock_timeout = '3s';

-- Only the edited external wording belongs in the queue. Do not publish an
-- Astra event, conversation, private answer or original question on a bid.
ALTER TABLE public.bids_rfis
  ADD COLUMN IF NOT EXISTS robot_question_key text,
  ADD COLUMN IF NOT EXISTS robot_revision text,
  ADD COLUMN IF NOT EXISTS robot_impact text;
CREATE UNIQUE INDEX IF NOT EXISTS bids_rfis_robot_question
 ON public.bids_rfis (bid_id,robot_question_key) WHERE robot_question_key IS NOT NULL;

-- A read prepares the editor. A save also checks the source, revision and draft
-- version under lock. The caller's ordinary bid, RFI and ledger policies apply.
CREATE OR REPLACE FUNCTION public.robot_question_rfi(
 p_bid uuid, p_kind text, p_source uuid, p_draft jsonb DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
 me uuid:=auth.uid(); b public.bids; r public.bids_rfis; q public.twin_questions;
 snapshot jsonb; revision text; link text; original text; wording text;
 sheet text; impact text; action text; company text;
BEGIN
 IF p_source IS NULL OR p_kind IS NULL OR p_kind NOT IN ('astra','twin') OR NOT EXISTS (
   SELECT FROM public.users u WHERE u.id=me AND u.archived_at IS NULL
    AND NOT u.read_only AND NOT u.is_digital_twin
    AND u.role IN ('dev','master_technician','controller','assistant','estimator')
 ) THEN RETURN NULL; END IF;
 IF p_draft IS NOT NULL THEN
   PERFORM 1 FROM public.bids WHERE id=p_bid FOR UPDATE;
 END IF;
 SELECT * INTO b FROM public.bids WHERE id=p_bid AND twin_source_bid_id IS NULL
   AND working_board_archived_at IS NULL AND adopted_into_bid_id IS NULL;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF p_kind='astra' THEN
   IF b.estimator_id IS DISTINCT FROM me THEN RETURN NULL; END IF;
   snapshot:=public.astra_bid(p_bid,'status');
   IF snapshot->>'state' IS DISTINCT FROM 'waiting' OR snapshot->>'event' IS DISTINCT FROM p_source::text
     OR snapshot#>>'{result,kind}' IS DISTINCT FROM 'question' THEN RETURN NULL; END IF;
   original:=snapshot#>>'{result,question}';
 ELSE
   IF p_draft IS NOT NULL THEN
     PERFORM 1 FROM public.twin_questions WHERE id=p_source FOR UPDATE;
   END IF;
   SELECT t.* INTO q FROM public.twin_questions t JOIN public.bids src ON src.id=t.about_bid_id
   WHERE t.id=p_source AND t.status='open' AND coalesce(t.audience,'estimator')='estimator'
     AND coalesce(t.kind,'decision')='decision' AND t.promoted_rfi_id IS NULL
     AND coalesce(src.twin_source_bid_id,src.id)=p_bid;
   IF NOT FOUND THEN RETURN NULL; END IF;
   original:=q.question;
 END IF;
 link:=md5(p_kind||':'||p_source::text);
 revision:=md5(jsonb_build_array(b.estimator_id,b.plans_link,b.priced_on_set_id,b.selected_bid_version_id,
   b.design_drawing_plan_date,b.plan_pages,b.service_type_id,original,
   (SELECT jsonb_agg(jsonb_build_array(s.id,s.link,s.updated_at) ORDER BY s.id)
      FROM public.bid_plan_sets s WHERE s.bid_id=p_bid))::text);
 IF p_draft IS NOT NULL THEN
   PERFORM 1 FROM public.bids_rfis WHERE bid_id=p_bid AND robot_question_key=link FOR UPDATE;
 END IF;
 SELECT * INTO r FROM public.bids_rfis WHERE bid_id=p_bid AND robot_question_key=link;
 IF p_draft IS NOT NULL THEN
   IF p_draft->>'revision' IS DISTINCT FROM revision OR
     (r.id IS NOT NULL AND r.robot_revision IS DISTINCT FROM revision)
     THEN RAISE EXCEPTION 'The question or plans changed. Reopen the bid.'; END IF;
   wording:=btrim(p_draft->>'question'); sheet:=nullif(btrim(p_draft->>'sheet_ref'),'');
   impact:=nullif(btrim(p_draft->>'robot_impact'),'');
   IF coalesce(length(wording),0) NOT BETWEEN 3 AND 2000 OR length(sheet)>300 OR length(impact)>1000
      THEN RAISE EXCEPTION 'Check the RFI wording and length.'; END IF;
   IF r.id IS NULL AND p_draft->>'id' IS NULL THEN
     INSERT INTO public.bids_rfis(bid_id,question,sheet_ref,robot_impact,robot_question_key,robot_revision,created_by)
       VALUES(p_bid,wording,sheet,impact,link,revision,me) RETURNING * INTO r;
     action:='drafted';
   ELSIF r.id IS NOT NULL AND r.status='draft' AND r.question=wording AND r.sheet_ref IS NOT DISTINCT FROM sheet
       AND r.robot_impact IS NOT DISTINCT FROM impact THEN
     NULL; -- Replay of a committed save after a lost receipt.
   ELSIF r.status='draft' AND r.id::text=p_draft->>'id' AND to_jsonb(r.updated_at)=p_draft->'updated_at' THEN
     UPDATE public.bids_rfis SET question=wording,sheet_ref=sheet,robot_impact=impact,updated_at=clock_timestamp()
       WHERE id=r.id AND status='draft' RETURNING * INTO STRICT r;
     action:='edited';
   ELSE
     RAISE EXCEPTION 'This RFI changed elsewhere. Reopen the question to see the saved version.';
   END IF;
   IF action IS NOT NULL THEN
     INSERT INTO public.bids_submission_entries(bid_id,occurred_at,created_by,notes)
       VALUES(p_bid,clock_timestamp(),me,format('[RFI-%s] %s from a robot question. %s',r.rfi_number,action,left(wording,140)));
   END IF;
 END IF;
 SELECT c.name INTO company FROM public.customers c WHERE c.id=b.customer_id;
 RETURN jsonb_build_object('revision',revision,'stale',r.id IS NOT NULL AND r.robot_revision IS DISTINCT FROM revision,
   'user',me,'bid',jsonb_build_object('id',b.id,'customer_id',b.customer_id,'customers',jsonb_build_object('name',company)),
   'label',concat('b',b.bid_number,' · ',b.project_name),'row',CASE WHEN r.id IS NOT NULL THEN to_jsonb(r) END);
END;
$$;
REVOKE ALL ON FUNCTION public.robot_question_rfi(uuid,text,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.robot_question_rfi(uuid,text,uuid,jsonb) TO authenticated;
