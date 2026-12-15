import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff } from 'lucide-react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import type { Bid } from '../../types/bids'
import type { AstraRow } from '../../lib/bids/astraFleet'
import type { AstraBid } from '../../lib/bids/astraBid'
import { Money } from '../Money'
import { BTN, BTN_PRIMARY, MUTED } from './twinConsoleStyles'

const db = supabase as unknown as SupabaseClient
const button = { ...BTN, minHeight: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7 }
const primary = { ...button, ...BTN_PRIMARY }
const pair = { display: 'flex', flexWrap: 'wrap', gap: 8 } as const
const actions = { ...pair, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 216px), 1fr))' }
const changed = 'The bid or your access changed. Close and reopen this bid to check again.'
const training = 'Independent practice · Finish and send your bid before comparing with Astra.'
type Action = 'join' | 'resume' | 'claim_join' | 'flash' | 'claim_flash'
type Options = { claim: boolean; beside: boolean; flash: boolean }
type Props = {
  viewer: { id: string; ops: boolean }
  bid: Bid
  row: AstraRow
  twinId?: string
  view: AstraBid | null
  disabled: boolean
  full: boolean
  setFull: (open: boolean) => void
  onOpen: (bid: Bid) => void
  onSaved: () => void
}

export function AstraAlongside(props: Props) {
  const { bid, row, viewer, view, twinId } = props
  const location = useLocation()
  if (!row.mine && bid.estimator_id)
    return <p style={MUTED}>Only the assigned estimator can see this estimate. Ask them to review it in Counts.</p>
  if (!row.mine && (!viewer.ops || !row.automatic))
    return <p style={MUTED}>Ask the bid lead to check the estimator assignment in Edit bid.</p>
  if (view?.training || view?.closed) return null // The existing panel explains practice and sent bids.
  if (bid.bid_date_sent || bid.outcome || bid.robot_opt_out || bid.working_board_archived_at || bid.adopted_into_bid_id)
    return <p style={MUTED}>Alongside review is available on open bids with Astra enabled.</p>
  if (!row.updated || !['queued','running','waiting','review'].includes(row.state))
    return <p style={MUTED}>There is no active draft to join. Check the bid status before comparing totals.</p>
  if (row.mine && (!view?.event || row.state !== view.state || bid.estimator_id !== viewer.id))
    return <p style={MUTED}>Checking the current assignment and draft…</p>
  const key = [location.key, location.pathname, location.search, location.hash, viewer.id, viewer.ops,
    bid.id, bid.estimator_id, bid.robot_way, twinId, row.mine, row.updated, row.state, row.hidden,
    row.priced, view?.event, view?.visibility, props.disabled].join('/')
  return <Choice key={key} {...props} />
}

// Only this keyed instance can hold a total. Never cache it on the bid, fleet or URL.
function Choice({ bid, row, viewer, view, disabled, full, setFull, onOpen, onSaved }: Props) {
  const [options, setOptions] = useState<Options>()
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState<Action>()
  const [busy, setBusy] = useState(false)
  const [amount, setAmount] = useState<number>()
  const pending = useRef(false)
  const generation = useRef(0)
  const timer = useRef<number>()
  const afterHide = useRef<() => void>()
  const event = view?.event ?? null
  const { id } = bid
  const { updated, mine } = row
  const actor = viewer.id
  useLayoutEffect(() => {
    let alive = true
    void (async () => {
      try {
        const { data, error } = await db.rpc('astra_alongside', {
          p_bid: id, p_viewer: actor, p_updated: updated, p_event: event, p_action: 'options',
        })
        if (!alive) return
        if (error) throw error
        if (data?.state === 'training') return setError(training)
        if (data?.state !== 'available' || data.claim !== !mine || typeof data.beside !== 'boolean'
          || typeof data.flash !== 'boolean') return setError(changed)
        setOptions({ claim: data.claim, beside: data.beside, flash: data.flash })
      } catch { if (alive) setError('Could not verify access. Reopen this bid to try again.') }
    })()
    return () => { alive = false }
  }, [id, actor, updated, event, mine])

  const hide = useCallback(() => {
    setFull(false)
    ++generation.current
    window.clearTimeout(timer.current)
    setAmount(undefined)
    setConfirm(undefined)
    setBusy(false)
    afterHide.current?.()
    afterHide.current = undefined
  }, [setFull])
  useLayoutEffect(() => {
    const events = ['blur','pagehide','popstate','hashchange','beforeprint']
    const ticket = generation
    const deferred = afterHide
    const timeout = timer
    for (const name of events) window.addEventListener(name, hide)
    document.addEventListener('visibilitychange', hide)
    return () => {
      setFull(false)
      ++ticket.current
      window.clearTimeout(timeout.current)
      for (const name of events) window.removeEventListener(name, hide)
      document.removeEventListener('visibilitychange', hide)
      deferred.current?.()
      deferred.current = undefined
    }
  }, [setFull, hide])

  async function perform(action: Action) {
    if (disabled || pending.current || !options) return
    pending.current = true
    setBusy(true)
    const ticket = ++generation.current
    const start = Date.now()
    const flash = action === 'flash' || action === 'claim_flash'
    const url = window.location.href
    try {
      const { data, error } = await db.rpc('astra_alongside', {
        p_bid: id, p_viewer: actor, p_updated: updated, p_event: event, p_action: action,
      })
      if (ticket !== generation.current || document.hidden || window.location.href !== url) {
        if (options.claim || action === 'join') onSaved()
        return
      }
      if (error) throw error
      if (flash && data?.state === 'shown') {
        if (options.claim) afterHide.current = onSaved
        if (Date.now() - start >= 5000 || !Number.isFinite(data.total) || data.total <= 0) {
          hide()
          return setError('A current estimate is unavailable. Reopen the bid to check again.')
        }
        setAmount(data.total)
        timer.current = window.setTimeout(hide, 5000)
      } else if (!flash && data?.state === 'joined') {
        if (action !== 'resume') onSaved()
        onOpen(action === 'resume' ? bid : { ...bid, estimator_id: actor, robot_way: 'beside', astra_end_only: false })
      } else setError(data?.state === 'training' ? training : changed)
    } catch {
      if (ticket === generation.current) setError('Could not confirm the change. Reopen this bid to check your assignment.')
    } finally {
      pending.current = false
      if (ticket === generation.current) {
        setBusy(false)
        setConfirm(undefined)
      }
    }
  }

  if (error) return <p role="status" style={MUTED}>{error}</p>
  if (!options) return <p role="status" style={MUTED}>Checking access…</p>
  const { claim, beside, flash } = options
  const showing = confirm === 'claim_flash' || confirm === 'flash'
  const question = row.state === 'waiting'
  const compare = beside && flash && view?.result?.kind === 'draft' && view.result.estimate
  return <section aria-label="Work with Astra" style={{ display: 'grid', gap: 10, margin: '0.75rem 0', fontSize: '0.875rem' }}>
    {amount !== undefined ? <div style={{ ...pair, justifyContent: 'space-between', alignItems: 'center' }}>
      <div role="status">
        <strong style={{ display: 'block' }}>Unverified Astra estimate</strong>
        <Money amount={amount} style={{ fontSize: '1.5rem', fontWeight: 700 }} />
      </div>
      <button type="button" style={button} onClick={hide}><EyeOff size={16} /> Hide now</button>
    </div> : confirm ? <>
      <strong>{claim ? 'Assign this bid to yourself?' : showing ? 'Show just the total?' : 'Work beside Astra on this bid?'}</strong>
      <div>{showing ? 'The unverified total disappears after 5 seconds. The rest stays hidden.'
        : 'Open Counts with Astra’s work visible. Your edits and checks stay in place.'}</div>
      <div style={MUTED}>This bid counts as assisted, even after hiding it. Nothing is accepted or sent.</div>
      <div style={pair}>
        <button type="button" disabled={busy || disabled} style={primary} onClick={() => void perform(confirm)}>
          {busy ? 'Checking…' : showing ? claim ? 'Assign to me and show for 5 seconds' : 'Show for 5 seconds'
            : claim ? 'Assign to me and open Counts' : 'Open Counts with Astra'}
        </button>
        <button type="button" style={button} onClick={hide} disabled={busy && !showing}>{busy ? 'Hide now' : 'Cancel'}</button>
      </div>
    </> : <>
      <div style={MUTED}>{claim ? 'Unassigned · Confirm assignment before viewing Astra’s work.'
        : question ? 'Astra needs your answer.' : beside ? 'Your saved checks are in Counts.' : 'Choose how much to see on this bid.'}</div>
      <div style={actions}>
        <button type="button" style={primary} disabled={disabled || busy}
          onClick={() => claim ? setConfirm('claim_join') : beside ? void perform('resume') : setConfirm('join')}>
          {beside && !claim ? question ? 'Return to question' : 'Resume in Counts' : 'Bid alongside Astra'} <ArrowRight size={16} />
        </button>
        {flash && !full && <button type="button" style={button} disabled={disabled || busy} onClick={() => setConfirm(claim ? 'claim_flash' : 'flash')}>
          <Eye size={16} /> Show estimate for 5 seconds
        </button>}
        {compare && <button type="button" style={{ ...button, gridColumn: '1 / -1', background: 'none', border: 0, minHeight: 36, textDecoration: 'underline' }} disabled={disabled || busy}
          onClick={() => setFull(!full)}>{full ? 'Hide full comparison' : 'Open full comparison'}</button>}
      </div>
      {!flash && <div style={MUTED}>Astra has no current dollar total to show yet.</div>}
    </>}
  </section>
}
