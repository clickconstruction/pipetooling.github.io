SET lock_timeout = '3s';

-- The existing pass primary key doubles as the attempt id. Old clients keep their original RPC.
CREATE OR REPLACE FUNCTION public.training_finish_course_once(
  p_attempt_id uuid,
  p_user_id uuid,
  p_course_slug text,
  p_content_version text,
  p_score integer,
  p_total integer,
  p_pass integer,
  p_answers jsonb,
  p_retake_from date,
  p_previous_id uuid
)
RETURNS date
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_day date;
  v_latest uuid;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Sign in as the person who took the course.' USING ERRCODE = '42501';
  END IF;
  -- Serialize two tabs even when this learner has no row to lock. Read the winner in a fresh statement.
  PERFORM pg_advisory_xact_lock(hashtextextended('training-pass:' || p_user_id::text || ':' || p_course_slug, 0));
  IF NOT EXISTS (
    SELECT 1 FROM public.training_courses c
    WHERE c.slug = p_course_slug AND c.retake_from IS NOT DISTINCT FROM p_retake_from
  ) THEN
    RAISE EXCEPTION 'The course changed. Reopen it before taking the final check again.' USING ERRCODE = 'PT409';
  END IF;
  IF p_score IS NULL OR p_total IS NULL OR p_pass IS NULL OR p_total < 1 OR p_score < 0 OR p_score > p_total OR p_score < p_pass THEN
    RAISE EXCEPTION 'A passing score is required.';
  END IF;

  -- Null means this attempt started with no pass. A lost reply can replay the winner itself.
  SELECT id INTO v_latest FROM public.training_passes
    WHERE user_id = p_user_id AND course_slug = p_course_slug
    ORDER BY passed_at DESC, id DESC LIMIT 1;
  IF v_latest IS DISTINCT FROM p_previous_id AND v_latest IS DISTINCT FROM p_attempt_id THEN
    RAISE EXCEPTION 'A newer pass is on record.' USING ERRCODE = 'PT409';
  END IF;

  -- Stamp the hand-in after the lock, even if this transaction started before the preceding one.
  INSERT INTO public.training_passes (id, user_id, course_slug, content_version, score, total, answers, passed_at)
  VALUES (p_attempt_id, p_user_id, p_course_slug, p_content_version, p_score, p_total, p_answers, clock_timestamp())
  ON CONFLICT (id) DO NOTHING
  RETURNING passed_on INTO v_day;

  -- A separate statement sees a concurrent winner after the unique check waits.
  -- Never acknowledge an id reused for another person, course, version or set of answers.
  IF v_day IS NULL THEN
    SELECT passed_on INTO v_day FROM public.training_passes
    WHERE id = p_attempt_id AND user_id = p_user_id AND course_slug = p_course_slug
      AND content_version = p_content_version AND score = p_score AND total = p_total AND answers = p_answers;
    IF v_day IS NULL THEN
      RAISE EXCEPTION 'This attempt does not match the recorded pass.';
    END IF;
  END IF;
  RETURN v_day;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.training_finish_course_once(uuid, uuid, text, text, integer, integer, integer, jsonb, date, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.training_finish_course_once(uuid, uuid, text, text, integer, integer, integer, jsonb, date, uuid) TO authenticated, service_role;
