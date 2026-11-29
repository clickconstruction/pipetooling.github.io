SET lock_timeout = '3s';

-- Prospects as funnels (punch list #450, PR 9): a candidate on the Hiring board gets a Messages thread from their
-- card. Since v2.8778 a prospect's card has Open their thread, through contact_for_prospect (20261028220000). A
-- candidate had no such door: a contact of kind candidate was made only when a stranger's text was named a candidate on
-- Messages (R8 · 11, `candidateHandoff.ts`), so a candidate added on the board, or one who applied through a job
-- board, could be called from the card and never written to in a place that keeps the line. The door below is
-- contact_for_prospect's shape for a Hiring board row.
--
--   * contact_for_team_prospect(p_team_prospect_id) answers the contact on the candidate's row
--     (contacts.team_prospect_id, one per row by contacts_team_prospect_once), kind candidate, as the seven kinds give
--     a Hiring board row (contacts_kind_record). When there is none it makes it, named after the card. Then it puts
--     the card's number and address on the contact as channels where they are missing, so a contact a stranger's text
--     made gains the card's address. Finding a contact with nothing to add is a read.
--   * SECURITY DEFINER, since the office cannot insert a contact or a channel. It holds the office team
--     (gc_office_team(), the contacts' own policy) and the card's own gate (user_can_work_team_prospect: a dev, a
--     holder of the Hiring board, or someone the card's column is shared with) in its body and says each refusal in
--     words: no sign-in, anyone outside the office, anyone who may not work this card, a candidate not there. Making
--     or adding is a write, which the house fences would refuse a training account and a digital twin and a definer
--     passes, so the function refuses them in words first.
--   * A number a stranger already texted from stays on that stranger's contact; the card's number lands on the
--     candidate's own contact too. Who is this? folds the two when the office says so, never the function.
--   * No table is made, so no fence call; the trigger contacts_keep_thread (20261013180000) already keeps a deleted
--     candidate's thread as a number nobody has named, with their name.

CREATE OR REPLACE FUNCTION public.contact_for_team_prospect(p_team_prospect_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_contact uuid;
  v_row public.team_prospects%ROWTYPE;
  v_missing boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in to open a candidate''s thread.' USING ERRCODE = 'P0001';
  END IF;
  IF NOT public.gc_office_team() THEN
    RAISE EXCEPTION 'Only the office can open a candidate''s thread.' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_row FROM public.team_prospects tp WHERE tp.id = p_team_prospect_id;
  IF NOT FOUND THEN
    -- Said to the office alone, and before the card's gate: a card that is not there is nobody's to work.
    RAISE EXCEPTION 'That candidate is not there.' USING ERRCODE = 'P0001';
  END IF;
  IF NOT public.user_can_work_team_prospect(p_team_prospect_id) THEN
    RAISE EXCEPTION 'Only the people who work this candidate''s card can open their thread.' USING ERRCODE = '42501';
  END IF;

  -- The contact on their row, and whether the card holds a number or an address the thread does not.
  SELECT x.id INTO v_contact FROM public.contacts x WHERE x.team_prospect_id = p_team_prospect_id;
  v_missing := EXISTS (
    SELECT 1
    FROM (VALUES ('phone', v_row.phone_number), ('email', v_row.email)) AS v(kind, value)
    WHERE public.contact_channel_key(v.kind, v.value) <> ''
      AND NOT EXISTS (
        SELECT 1 FROM public.contact_channels ch
        WHERE ch.contact_id = v_contact AND ch.kind = v.kind AND ch.key = public.contact_channel_key(v.kind, v.value)));
  IF v_contact IS NOT NULL AND NOT v_missing THEN
    RETURN v_contact;
  END IF;

  -- A definer passes the read-only blocks and the twin fence, so each is said here before the first write.
  IF public.is_read_only() THEN
    RAISE EXCEPTION 'A training account cannot start a candidate''s thread.' USING ERRCODE = '42501';
  END IF;
  IF public.is_digital_twin() THEN
    RAISE EXCEPTION 'A digital twin cannot start a candidate''s thread.' USING ERRCODE = '42501';
  END IF;

  IF v_contact IS NULL THEN
    -- Two presses at once make one contact: the second meets contacts_team_prospect_once and reads the first's.
    INSERT INTO public.contacts (kind, team_prospect_id, name)
    VALUES ('candidate', p_team_prospect_id, nullif(left(btrim(coalesce(v_row.name, '')), 200), ''))
    ON CONFLICT (team_prospect_id) WHERE team_prospect_id IS NOT NULL DO NOTHING
    RETURNING id INTO v_contact;
    IF v_contact IS NULL THEN
      SELECT x.id INTO v_contact FROM public.contacts x WHERE x.team_prospect_id = p_team_prospect_id;
    END IF;
  END IF;

  -- The card's number and address onto the thread, once each, where missing (contact_channels_once).
  INSERT INTO public.contact_channels (contact_id, kind, value)
  SELECT DISTINCT ON (v.kind, public.contact_channel_key(v.kind, v.value)) v_contact, v.kind, btrim(v.value)
  FROM (VALUES (1, 'phone', v_row.phone_number), (2, 'email', v_row.email)) AS v(ord, kind, value)
  WHERE public.contact_channel_key(v.kind, v.value) <> ''
  ORDER BY v.kind, public.contact_channel_key(v.kind, v.value), v.ord
  ON CONFLICT DO NOTHING;
  RETURN v_contact;
END;
$$;

ALTER FUNCTION public.contact_for_team_prospect(uuid) OWNER TO postgres;

COMMENT ON FUNCTION public.contact_for_team_prospect(uuid) IS
  'Prospects as funnels (punch list #450): the contact on a Hiring board row (kind candidate), made when there is none and named after the card, with the card''s number and address added as channels where missing. SECURITY DEFINER: the office team, and only someone who may work the card (user_can_work_team_prospect); a training account and a digital twin find one and never make one.';

-- Every role by name: a new function in public gets EXECUTE for anon and authenticated by default privileges.
REVOKE ALL ON FUNCTION public.contact_for_team_prospect(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.contact_for_team_prospect(uuid) TO authenticated, service_role;
