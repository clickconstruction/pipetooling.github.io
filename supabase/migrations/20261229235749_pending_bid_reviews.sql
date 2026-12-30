SET lock_timeout = '3s';

-- The existing trigger runs on every edit. A transition across the sent boundary
-- retires the previous decision. A pending bid can now keep its own hold.
CREATE OR REPLACE FUNCTION public.bids_clear_working_board_archive_on_progress()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.bid_date_sent IS NOT NULL)
     OR (TG_OP = 'UPDATE' AND (NEW.bid_date_sent IS NULL) <> (OLD.bid_date_sent IS NULL))
     OR NEW.outcome IN ('won','lost','started_or_complete')
     OR NEW.adopted_into_bid_id IS NOT NULL THEN
    NEW.working_board_archived_at := NULL;
    NEW.working_board_archived_by := NULL;
  ELSIF NEW.bid_date_sent IS NOT NULL AND NEW.bid_review IS NOT DISTINCT FROM OLD.bid_review
    AND NEW.working_board_archived_at IS DISTINCT FROM OLD.working_board_archived_at THEN
    RAISE EXCEPTION 'Use the bid review to archive or restore a submitted bid.';
  END IF;
  RETURN NEW;
END $$;

-- Runs after update_bids_updated_at. Preserve the previous activity across consecutive
-- administrative decisions, without suppressing the normal row version stamp.
CREATE OR REPLACE FUNCTION public.validate_bid_review() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  recipient uuid;
  revisit date;
  reason text;
  activity timestamptz;
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.bid_review := NULL;
    RETURN NEW;
  END IF;
  IF NEW.bid_review IS NOT DISTINCT FROM OLD.bid_review THEN
    -- Existing send, adoption, outcome, archive and restore paths retire a pending review.
    IF (NEW.bid_date_sent IS NULL) <> (OLD.bid_date_sent IS NULL)
       OR NEW.outcome IN ('won','lost','started_or_complete')
       OR NEW.adopted_into_bid_id IS NOT NULL
       OR NEW.working_board_archived_at IS DISTINCT FROM OLD.working_board_archived_at THEN
      NEW.bid_review := NULL;
    END IF;
    RETURN NEW;
  END IF;
  IF actor IS NULL OR NOT (coalesce(public.is_dev(), false)
     OR actor IS NOT DISTINCT FROM OLD.estimator_id OR actor IS NOT DISTINCT FROM OLD.account_manager_id) THEN
    RAISE EXCEPTION 'Only the assigned bid team or a developer can change the review.';
  END IF;
  IF OLD.bid_date_sent IS DISTINCT FROM NEW.bid_date_sent
    OR OLD.outcome IN ('won','lost','started_or_complete')
    OR OLD.adopted_into_bid_id IS NOT NULL
    OR NEW.outcome IN ('won','lost','started_or_complete') OR NEW.adopted_into_bid_id IS NOT NULL THEN
    RAISE EXCEPTION 'Refresh the board. Only working or pending bids can be reviewed.';
  END IF;
  reason := nullif(btrim(NEW.bid_review->>'reason'), '');
  IF length(reason) > 500 THEN RAISE EXCEPTION 'Keep the reason within 500 characters.'; END IF;
  IF NEW.working_board_archived_at IS NOT NULL THEN
    IF reason IS NULL THEN RAISE EXCEPTION 'Give a reason for archiving.'; END IF;
    NEW.working_board_archived_by := actor;
    NEW.working_board_archived_at := now();
  ELSIF NEW.bid_review->>'revisit' IS NOT NULL THEN
    revisit := (NEW.bid_review->>'revisit')::date;
    recipient := (NEW.bid_review->>'recipient')::uuid;
    IF NOT isfinite(revisit) OR revisit <= public.app_today() OR OLD.working_board_archived_at IS NOT NULL THEN
      RAISE EXCEPTION 'Choose a future date on an unarchived bid.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = recipient AND archived_at IS NULL
      AND NOT coalesce(is_digital_twin, false) AND role IN ('dev','master_technician','assistant','controller','estimator','primary','superintendent')) THEN
      RAISE EXCEPTION 'Choose an active teammate who uses the Bid Board.';
    END IF;
  ELSE
    reason := NULL;
  END IF;
  activity := CASE WHEN (OLD.bid_review->>'stamp')::timestamptz = OLD.updated_at
    THEN (OLD.bid_review->>'activity')::timestamptz ELSE coalesce(OLD.updated_at, OLD.created_at) END;
  NEW.bid_review := jsonb_strip_nulls(jsonb_build_object('revisit', revisit, 'recipient', recipient,
    'reason', reason, 'by', actor, 'stamp', NEW.updated_at, 'activity', activity));
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.validate_bid_review() FROM PUBLIC, anon, authenticated;
