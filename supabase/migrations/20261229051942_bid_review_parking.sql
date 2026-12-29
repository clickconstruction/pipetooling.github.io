SET lock_timeout = '3s';

-- Keep the review under the bid's existing RLS. No change to Clock In for a pause.
ALTER TABLE public.bids ADD COLUMN IF NOT EXISTS bid_review jsonb;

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
    IF NEW.bid_date_sent IS NOT NULL OR NEW.outcome IN ('won','lost','started_or_complete')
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
  IF OLD.bid_date_sent IS NOT NULL OR OLD.outcome IN ('won','lost','started_or_complete')
    OR OLD.adopted_into_bid_id IS NOT NULL OR NEW.bid_date_sent IS NOT NULL
    OR NEW.outcome IN ('won','lost','started_or_complete') OR NEW.adopted_into_bid_id IS NOT NULL THEN
    RAISE EXCEPTION 'Refresh the board. Only unsent bids can be parked.';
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
CREATE OR REPLACE TRIGGER zz_validate_bid_review BEFORE INSERT OR UPDATE OF bid_review, bid_date_sent,
  outcome, adopted_into_bid_id, working_board_archived_at ON public.bids
  FOR EACH ROW EXECUTE FUNCTION public.validate_bid_review();

-- Extend the bid history allowlist and rebuild its column trigger with the same list.
CREATE OR REPLACE FUNCTION public.bid_changes_bid_columns()
RETURNS text[]
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT ARRAY[
    'accepted_alternate_tags',
    'account_manager_id',
    'address',
    'agreed_value',
    'alternate_group_tags',
    'bid_date_sent',
    'bid_due_date',
    'bid_due_time',
    'bid_number',
    'bid_review',
    'bid_submission_link',
    'bid_to_marked_plans',
    'bid_value',
    'count_tooling_plans_link',
    'cover_letter_alt_texts',
    'cover_letter_exclusions',
    'cover_letter_inclusions',
    'cover_letter_terms',
    'customer_id',
    'declined_alternate_tags',
    'design_drawing_plan_date',
    'distance_from_office',
    'drive_link',
    'estimated_job_start_date',
    'estimator_id',
    'gc_builder_id',
    'gc_contact_email',
    'gc_contact_name',
    'gc_contact_phone',
    'include_materials_by_stage',
    'include_payment_schedule',
    'include_schedule_of_values',
    'itb_links',
    'loss_category',
    'loss_reason',
    'notes',
    'outcome',
    'outcome_at',
    'plans_link',
    'profit',
    'project_id',
    'project_name',
    'selected_bid_version_id',
    'selected_labor_book_version_id',
    'selected_price_book_version_id',
    'selected_takeoff_book_version_id',
    'service_type_id',
    'sov_letter_total_only',
    'sov_material_factor',
    'sov_shape',
    'sov_split_labor_material',
    'submitted_to'
  ]::text[]
$$;

DO $$
BEGIN
  EXECUTE format(
    'CREATE OR REPLACE TRIGGER record_bid_change AFTER INSERT OR DELETE OR UPDATE OF %s ON public.bids FOR EACH ROW EXECUTE FUNCTION public.record_bid_change()',
    (SELECT string_agg(quote_ident(c), ', ') FROM unnest(public.bid_changes_bid_columns()) AS c)
  );
END $$;
