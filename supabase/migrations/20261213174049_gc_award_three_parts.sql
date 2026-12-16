SET lock_timeout = '3s';

-- Two public doors (punch list #499, to-dos/public-doors/README.md, PR 3): whole, then seen.
--
-- Since PR 2b a company new to us sends its application a piece at a time, so a row in gc_company_vetting_forms no
-- longer means the form is in: it may hold a license alone. The office's words now say *form in* only when all three
-- parts are in (the license, the insurance certificate, the two references), and count the parts before that.
-- gc_award's refusal for a company not vetted is canAward's sentence, word for word (src/lib/gc/vetting.ts), so it
-- reads the same three parts here:
--
--   all three in    "<company> is not vetted yet. Their form came in. Approve them on Trade partners first."
--   one or two in   "<company> is not vetted yet. Their form is 2 of 3 in."
--   none in         "<company> is not vetted yet. They have not sent their form."
--
-- A part is in as applicationParts reads it: a license on the form, references on the form (two rows, or words from a
-- form sent before PR 2b), and a certificate of the company's that it sent (received) or that is on file (signed, with
-- its last day). The certificate is read through gc_company_paper_states, the office team's read the board uses, so
-- the sentence and the screen count the same rows.
--
-- gc_award is restated whole from 20261010025000_gc_award_guard.sql, by script, with those two blocks changed and
-- nothing else. Who may award, every other refusal, the award's write and the statement of work it drafts are as they
-- were. The refusal still stops every award to a company not vetted: only its sentence changes. No table and no column
-- is made, so no fence is called, and no signature changes, so the generated types do not move.
-- Doc: docs/migrations/20261213174049_gc_award_three_parts.md.

CREATE OR REPLACE FUNCTION public.gc_award(p_invite_id uuid, p_estimator uuid DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_ask record;
  v_total numeric;
  v_rev integer;
  v_count integer;
  v_each numeric;
  v_sow uuid;
  v_quote record;
  v_excluded jsonb;
  v_dollars text;
BEGIN
  -- Who may award (call W, the owner's): dev while built. Door 2 opened the trades to the office, so the
  -- refusal is said here, before any write, rather than left to gc_sows' policy.
  IF NOT public.is_dev() THEN
    RAISE EXCEPTION 'Only a dev awards a trade while GC mode is built.' USING ERRCODE = 'P0001';
  END IF;
  SELECT i.id AS invite_id, i.company_id, k.id AS package_id, k.trade, k.ours, k.awarded_invite_id,
         g.project_id, g.lost_on, p.name AS project_name,
         c.name AS company, c.vetting_status, c.vetting_limit, c.vetting_note,
         -- The three parts of an application (applicationParts, src/lib/gc/vetting.ts): the license and the references
         -- on the form, and a certificate the company sent (waiting for the office's look) or one on file, read from
         -- gc_company_paper_states as the board reads it.
         coalesce((SELECT (btrim(f.license) <> '')::int + (btrim(f.reference_list) <> '')::int
                   FROM public.gc_company_vetting_forms f WHERE f.company_id = c.id), 0)
           + (EXISTS (SELECT 1 FROM public.gc_company_paper_states(ARRAY[c.id]) d
                      WHERE d.doc_type = 'coi' AND (d.status = 'received' OR (d.status = 'signed' AND d.expires_at IS NOT NULL))))::int AS parts_in
  INTO v_ask
  FROM public.gc_invites i
  JOIN public.gc_trade_packages k ON k.id = i.package_id
  JOIN public.gc_projects g ON g.project_id = k.project_id
  JOIN public.projects p ON p.id = g.project_id
  JOIN public.gc_companies c ON c.id = i.company_id
  WHERE i.id = p_invite_id
  FOR UPDATE OF k;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That ask is not on a GC trade.' USING ERRCODE = 'P0001';
  END IF;
  IF v_ask.ours THEN
    RAISE EXCEPTION 'We do % ourselves, so it is not awarded.', v_ask.trade USING ERRCODE = 'P0001';
  END IF;
  IF v_ask.lost_on IS NOT NULL THEN
    RAISE EXCEPTION '% is lost. Bring it back before you award a trade.', v_ask.project_name USING ERRCODE = 'P0001';
  END IF;
  IF v_ask.awarded_invite_id IS NOT NULL THEN
    RAISE EXCEPTION '% is already awarded.', v_ask.trade USING ERRCODE = 'P0001';
  END IF;

  v_total := public.gc_leveled_total(p_invite_id);
  IF v_total IS NULL THEN
    RAISE EXCEPTION '% has not sent a quote for %.', v_ask.company, v_ask.trade USING ERRCODE = 'P0001';
  END IF;

  -- canAward (src/lib/gc/vetting.ts), word for word. A company with no vetting is one we know.
  IF v_ask.vetting_status = 'new' THEN
    IF v_ask.parts_in >= 3 THEN
      RAISE EXCEPTION '% is not vetted yet. Their form came in. Approve them on Trade partners first.', v_ask.company USING ERRCODE = 'P0001';
    END IF;
    IF v_ask.parts_in > 0 THEN
      RAISE EXCEPTION '% is not vetted yet. Their form is % of 3 in.', v_ask.company, v_ask.parts_in USING ERRCODE = 'P0001';
    END IF;
    RAISE EXCEPTION '% is not vetted yet. They have not sent their form.', v_ask.company USING ERRCODE = 'P0001';
  END IF;
  IF v_ask.vetting_status = 'declined' THEN
    RAISE EXCEPTION '%', 'We declined ' || v_ask.company
      || CASE WHEN coalesce(v_ask.vetting_note, '') <> '' THEN ': ' || v_ask.vetting_note ELSE '' END || '.' USING ERRCODE = 'P0001';
  END IF;
  IF v_ask.vetting_limit IS NOT NULL AND v_total > v_ask.vetting_limit THEN
    v_dollars := '$' || to_char(round(v_ask.vetting_limit), 'FM999,999,999,990');
    RAISE EXCEPTION '% is approved up to %. This award is %.', v_ask.company, v_dollars,
      '$' || to_char(round(v_total), 'FM999,999,999,990') USING ERRCODE = 'P0001';
  END IF;

  PERFORM set_config('gc.award_write', 'on', true);
  UPDATE public.gc_trade_packages
  SET awarded_invite_id = p_invite_id, awarded_by = coalesce(p_estimator, auth.uid()), awarded_on = public.app_today()
  WHERE id = v_ask.package_id;
  PERFORM set_config('gc.award_write', '', true);

  -- sowFromBid: the price, retainage 10, the newest plan set, their own schedule of values and what they
  -- will not do (a unit price only when there is one, as sowExcluded), then one line per scope item, the
  -- price split evenly in hundreds with the rest on the last.
  SELECT q.sov, q.exclusions INTO v_quote
  FROM public.gc_quotes q WHERE q.invite_id = p_invite_id ORDER BY q.created_at DESC, q.id DESC LIMIT 1;
  SELECT coalesce(max(s.rev), 0) INTO v_rev FROM public.gc_plan_sets s WHERE s.project_id = v_ask.project_id;
  SELECT CASE WHEN jsonb_array_length(coalesce(v_quote.exclusions, '[]'::jsonb)) = 0 THEN NULL ELSE jsonb_agg(
           jsonb_build_object('name', e ->> 'name', 'by', (
             SELECT k.by FROM public.gc_scope_exclusions k
             WHERE k.package_id = v_ask.package_id AND public.gc_exclusion_key(k.label) = public.gc_exclusion_key(e ->> 'name')
             ORDER BY k.position, k.created_at LIMIT 1
           )) || CASE WHEN coalesce(e -> 'unitPrice', 'null'::jsonb) <> 'null'::jsonb THEN jsonb_build_object('unitPrice', e -> 'unitPrice') ELSE '{}'::jsonb END
           ORDER BY ord) END
  INTO v_excluded
  FROM jsonb_array_elements(coalesce(v_quote.exclusions, '[]'::jsonb)) WITH ORDINALITY AS x(e, ord);

  INSERT INTO public.gc_sows (package_id, invite_id, company_id, price, retainage_pct, based_on_rev, their_sov, excluded)
  VALUES (
    v_ask.package_id, p_invite_id, v_ask.company_id, v_total, 10, v_rev,
    CASE WHEN jsonb_array_length(coalesce(v_quote.sov, '[]'::jsonb)) > 0 THEN v_quote.sov END,
    v_excluded
  )
  RETURNING id INTO v_sow;

  SELECT count(*) INTO v_count FROM public.gc_scope_items s WHERE s.package_id = v_ask.package_id;
  v_each := floor(v_total / greatest(1, v_count) / 100) * 100;
  INSERT INTO public.gc_sow_lines (sow_id, position, label, amount, scope_item_id)
  SELECT v_sow, n - 1, s.label,
         CASE WHEN n = v_count THEN v_total - v_each * (v_count - 1) ELSE v_each END,
         s.id
  FROM (
    SELECT s.*, row_number() OVER (ORDER BY s.position, s.id) AS n FROM public.gc_scope_items s WHERE s.package_id = v_ask.package_id
  ) s;

  RETURN v_sow;
END;
$$;

COMMENT ON FUNCTION public.gc_award(uuid, uuid) IS
  'GC mode (B6-a, v2.4934; the award guard v2.5100; punch list #499, PR 3): award a trade to one ask''s quote, dev only until call W. Refuses our own trade, a lost project, a trade already awarded and an ask with no quote; re-checks canAward against the leveled total in SQL, and for a company not vetted says whether its form is in, in part or not sent, from the three parts of its application; writes the award under gc.award_write, the flag gc_trade_packages_award_guard reads; drafts the statement of work as sowFromBid does. Returns the statement of work''s id. SECURITY INVOKER.';

REVOKE ALL ON FUNCTION public.gc_award(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gc_award(uuid, uuid) TO authenticated;
