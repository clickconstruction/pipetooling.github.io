SET lock_timeout = '3s';

-- A hand or room date predating the first recorded packet has no known recipient.
-- Keep it on the bid. Never create a version send to stand in for it.
ALTER TABLE public.bids ADD COLUMN IF NOT EXISTS bid_original_sent_on date;
ALTER TABLE public.bids ADD COLUMN IF NOT EXISTS bid_packet_sends_cleared boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.bids.bid_packet_sends_cleared IS
  'A last packet was removed. Ignore late date mirrors while this bid still has versions and no sends.';
COMMENT ON COLUMN public.bids.bid_original_sent_on IS
  'Independent bid-wide send before per-version tracking. Not a GC send. Protected when packet dates change.';

-- Only mixed histories with evidence of a separate earlier day need conversion.
-- For bids without rows, capture the current day under lock at the first INSERT,
-- leaving normal hand-dated, versionless bids alone. An equal rollup proves nothing.
UPDATE public.bids b SET bid_original_sent_on = b.bid_date_sent
  FROM (SELECT bid_id, min(sent_on) AS first_day FROM public.bid_version_sends GROUP BY bid_id) s
 WHERE b.id = s.bid_id AND b.bid_original_sent_on IS NULL AND b.bid_date_sent < s.first_day;

-- Existing clients also mirror the date after a packet write. A stale mirror
-- cannot replace either the original or a more recent transaction's rollup.
CREATE OR REPLACE FUNCTION public.guard_bid_original_sent_on() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE first_day date;
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.bid_original_sent_on := NULL;
    NEW.bid_packet_sends_cleared := false;
    RETURN NEW;
  END IF;
  SELECT min(sent_on) INTO first_day FROM public.bid_version_sends WHERE bid_id = OLD.id;
  IF NEW.bid_original_sent_on IS DISTINCT FROM OLD.bid_original_sent_on
     AND NOT (pg_trigger_depth() > 1 AND OLD.bid_original_sent_on IS NULL
              AND first_day IS NULL AND NEW.bid_original_sent_on IS NOT DISTINCT FROM OLD.bid_date_sent) THEN
    RAISE EXCEPTION 'The original bid date is read-only.' USING ERRCODE = '42501';
  END IF;
  IF pg_trigger_depth() = 1 THEN
    NEW.bid_packet_sends_cleared := OLD.bid_packet_sends_cleared;
  END IF;
  IF first_day IS NOT NULL OR NEW.bid_original_sent_on IS NOT NULL THEN
    NEW.bid_date_sent := least(NEW.bid_original_sent_on, first_day);
  ELSIF NEW.bid_packet_sends_cleared THEN
    IF EXISTS (SELECT 1 FROM public.bid_versions WHERE bid_id = OLD.id) THEN
      NEW.bid_date_sent := NULL;
    ELSE
      NEW.bid_packet_sends_cleared := false;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_bid_original_sent_on ON public.bids;
CREATE TRIGGER guard_bid_original_sent_on BEFORE INSERT OR UPDATE OF bid_date_sent, bid_original_sent_on, bid_packet_sends_cleared
  ON public.bids FOR EACH ROW EXECUTE FUNCTION public.guard_bid_original_sent_on();

CREATE OR REPLACE FUNCTION public.lock_bid_before_send() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  target uuid := coalesce(NEW.bid_id, OLD.bid_id);
  parent public.bids%ROWTYPE;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.bid_id IS DISTINCT FROM NEW.bid_id THEN
    RAISE EXCEPTION 'A send cannot move between bids.';
  END IF;
  SELECT * INTO parent FROM public.bids WHERE id = target FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF; -- cascade from a deleted bid
    RAISE EXCEPTION 'Cannot update this bid.' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'INSERT' AND parent.bid_original_sent_on IS NULL AND parent.bid_date_sent IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.bid_version_sends WHERE bid_id = target) THEN
    UPDATE public.bids SET bid_original_sent_on = parent.bid_date_sent WHERE id = target;
    IF NOT FOUND THEN RAISE EXCEPTION 'Could not preserve the bid date.' USING ERRCODE = '42501'; END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS lock_bid_before_send ON public.bid_version_sends;
CREATE TRIGGER lock_bid_before_send BEFORE INSERT OR UPDATE OR DELETE ON public.bid_version_sends
  FOR EACH ROW EXECUTE FUNCTION public.lock_bid_before_send();

-- Replace the body behind the existing AFTER trigger, including other send lanes.
CREATE OR REPLACE FUNCTION public.sync_bid_date_sent_from_sends() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  target uuid := coalesce(NEW.bid_id, OLD.bid_id);
  first_day date;
BEGIN
  SELECT min(sent_on) INTO first_day FROM public.bid_version_sends WHERE bid_id = target;
  UPDATE public.bids b
     SET bid_date_sent = least(b.bid_original_sent_on, first_day),
         bid_packet_sends_cleared = first_day IS NULL
   WHERE b.id = target AND (b.bid_date_sent IS DISTINCT FROM least(b.bid_original_sent_on, first_day)
      OR b.bid_packet_sends_cleared IS DISTINCT FROM (first_day IS NULL));
  IF EXISTS (SELECT 1 FROM public.bids b WHERE b.id = target
             AND b.bid_date_sent IS DISTINCT FROM least(b.bid_original_sent_on, first_day)) THEN
    RAISE EXCEPTION 'Could not confirm the first sent date.' USING ERRCODE = '42501';
  END IF;
  RETURN NULL;
END;
$$;

-- One invoker transaction. A counted client read alone cannot rule out a new
-- version or a reassignment between displaying the packet and pressing Keep.
CREATE OR REPLACE FUNCTION public.change_gc_packet_sent_on(
  p_bid uuid, p_gc uuid, p_versions uuid[], p_before jsonb, p_first date, p_original date,
  p_action text, p_previous date, p_day date
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  parent public.bids%ROWTYPE;
  members uuid[];
  baseline jsonb;
  latest date;
  earliest date;
  before_ids uuid[];
  changed jsonb;
  expected integer;
BEGIN
  SELECT * INTO parent FROM public.bids WHERE id = p_bid FOR UPDATE;
  IF NOT FOUND OR public.can_access_bid_for_pricing(p_bid) IS NOT TRUE THEN
    RAISE EXCEPTION 'Cannot change this bid.' USING ERRCODE = '42501';
  END IF;
  -- The parent lock blocks FK additions. Lock existing rows against a change of GC.
  PERFORM 1 FROM public.bid_versions WHERE bid_id = p_bid ORDER BY id FOR UPDATE;
  SELECT array_agg(id ORDER BY id) INTO members FROM public.bid_versions
    WHERE bid_id = p_bid AND customer_id IS NOT DISTINCT FROM p_gc;
  SELECT coalesce(jsonb_agg(jsonb_build_array(id,bid_version_id,sent_on) ORDER BY id),'[]'::jsonb),
         max(sent_on) FILTER (WHERE bid_version_id = ANY(members))
    INTO baseline, latest FROM public.bid_version_sends WHERE bid_id = p_bid;
  IF members IS NULL OR members IS DISTINCT FROM ARRAY(SELECT unnest(p_versions) ORDER BY 1)
     OR baseline IS DISTINCT FROM p_before OR parent.bid_date_sent IS DISTINCT FROM p_first
     OR parent.bid_original_sent_on IS DISTINCT FROM p_original OR latest IS DISTINCT FROM p_previous THEN
    RAISE EXCEPTION 'The packet changed. Check the sent dates again.' USING ERRCODE = 'PT409';
  END IF;

  IF p_action = 'insert' AND latest IS NULL AND p_day IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.bid_versions WHERE id = ANY(members)
      AND coalesce((created_at AT TIME ZONE 'America/Chicago')::date, '-infinity'::date)
       <= coalesce(p_original, CASE WHEN baseline = '[]'::jsonb THEN p_first END)) THEN
      RAISE EXCEPTION 'Only a bid-wide date was recorded for this packet.' USING ERRCODE = 'PT409';
    END IF;
    expected := cardinality(members);
    WITH writes AS (
      INSERT INTO public.bid_version_sends(bid_id,bid_version_id,sent_on,created_by)
        SELECT p_bid, v, p_day, auth.uid() FROM unnest(members) v
        RETURNING id,bid_version_id,sent_on
    ) SELECT jsonb_agg(to_jsonb(w)) INTO changed FROM writes w;
  ELSIF latest IS NOT NULL AND ((p_action = 'edit' AND p_day IS NOT NULL)
        OR (p_action = 'delete' AND p_day IS NULL)) THEN
    SELECT array_agg(id) INTO before_ids FROM public.bid_version_sends
      WHERE bid_id = p_bid AND bid_version_id = ANY(members) AND (p_action = 'delete' OR sent_on = latest);
    expected := cardinality(before_ids);
    IF p_action = 'edit' THEN
      WITH writes AS (
        UPDATE public.bid_version_sends SET sent_on = p_day WHERE bid_id = p_bid AND id = ANY(before_ids)
          RETURNING id,bid_version_id,sent_on
      ) SELECT jsonb_agg(to_jsonb(w)) INTO changed FROM writes w;
    ELSE
      WITH writes AS (
        DELETE FROM public.bid_version_sends WHERE bid_id = p_bid AND id = ANY(before_ids)
          RETURNING id,bid_version_id,sent_on
      ) SELECT jsonb_agg(to_jsonb(w)) INTO changed FROM writes w;
    END IF;
  ELSE
    RAISE EXCEPTION 'Check the packet and date again.' USING ERRCODE = 'PT409';
  END IF;
  IF changed IS NULL OR jsonb_array_length(changed) IS DISTINCT FROM expected THEN
    RAISE EXCEPTION 'Could not update the complete packet.' USING ERRCODE = '42501';
  END IF;
  SELECT min(sent_on) INTO earliest FROM public.bid_version_sends WHERE bid_id = p_bid;
  IF NOT EXISTS (SELECT 1 FROM public.bids WHERE id = p_bid
      AND bid_date_sent IS NOT DISTINCT FROM least(bid_original_sent_on, earliest)
      AND bid_original_sent_on IS NOT DISTINCT FROM coalesce(p_original, CASE WHEN baseline = '[]'::jsonb THEN p_first END)) THEN
    RAISE EXCEPTION 'Check the first sent date again.' USING ERRCODE = 'PT409';
  END IF;
  RETURN changed;
END;
$$;

REVOKE ALL ON FUNCTION public.change_gc_packet_sent_on(uuid,uuid,uuid[],jsonb,date,date,text,date,date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.change_gc_packet_sent_on(uuid,uuid,uuid[],jsonb,date,date,text,date,date) TO authenticated;
