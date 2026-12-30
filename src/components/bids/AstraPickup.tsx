import { useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { formatErrorMessage } from '../../utils/errorHandling'
import { astraAvailability, type AstraFleet } from '../../lib/bids/astraFleet'
import { MUTED, TWIN_VIOLET } from './twinConsoleStyles'

const client = supabase as unknown as SupabaseClient

export function AstraPickup({
  role,
  fleet,
  refresh,
}: {
  role: string | null | undefined
  fleet: AstraFleet
  refresh: () => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const pending = useRef(false)
  const pickup = fleet.pickup
  if (role !== 'dev' || !pickup) return null
  const paused = fleet.checker !== 'enabled'
  const status = astraAvailability(fleet)
  async function toggle() {
    if (!pickup || pending.current) return
    pending.current = true
    setBusy(true)
    setProblem('')
    try {
      const { data, error } = await client.rpc('set_astra_pickup', {
        p_enabled: !pickup.enabled,
        p_version: pickup.version,
      })
      if (error) throw error
      if (data !== true)
        setProblem(
          'The setting changed. Check its current position before trying again.',
        )
    } catch (error) {
      setProblem(
        formatErrorMessage(
          error,
          'Could not confirm automatic pickup. Check the current setting.',
        ),
      )
    } finally {
      await refresh()
      pending.current = false
      setBusy(false)
    }
  }
  return (
    <section
      aria-label="Astra automation"
      style={{
        borderTop: '1px solid var(--border)',
        padding: '.6rem .85rem',
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 12,
      }}
    >
      <div style={{ flex: '1 1 9rem' }}>
        <strong style={{ fontSize: '.88rem' }}>Automatic Astra pickup</strong>
        <span style={{ ...MUTED, marginLeft: 10 }}>{pickup.ready} eligible</span>
        <div style={{ ...MUTED, marginTop: 4 }}>
          {paused
            ? 'Worker paused. Check the Robot Board.'
            : pickup.enabled
              ? status === 'Overdue' || status === 'Unknown'
                ? 'Pickup is on. No recent check-in confirmed. Eligible bids wait for the worker to check in.'
                : 'Includes unassigned plumbing bids. Eligible bids wait for an idle check.'
              : 'Turn on to estimate ready plumbing bids in the background. Requests and replies always go first.'}
        </div>
        {problem && (
          <div role="alert" style={{ color: 'var(--text-red-700)' }}>
            {problem}
          </div>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-label="Automatic Astra pickup"
        aria-checked={pickup.enabled}
        disabled={busy || (paused && !pickup.enabled)}
        onClick={() => void toggle()}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          minHeight: 44,
          padding: '8px 4px',
          font: 'inherit',
          fontWeight: 600,
          fontSize: '.85rem',
          color: 'var(--text)',
          background: 'transparent',
          border: 0,
          cursor: busy ? 'wait' : 'pointer',
        }}
      >
        {busy ? 'Saving…' : pickup.enabled ? 'On' : 'Off'}
        <span
          aria-hidden="true"
          style={{
            display: 'block',
            width: 44,
            height: 26,
            background: pickup.enabled ? TWIN_VIOLET : 'var(--text-muted)',
            borderRadius: 16,
            padding: 3,
            boxSizing: 'border-box',
          }}
        >
          <span
            style={{
              display: 'block',
              width: 20,
              height: 20,
              background: 'var(--surface)',
              borderRadius: '50%',
              transform: pickup.enabled ? 'translateX(18px)' : 'none',
            }}
          />
        </span>
      </button>
    </section>
  )
}
