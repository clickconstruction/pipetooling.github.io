import { useEffect, useState, type CSSProperties } from 'react'
import type { ClockBreak } from '../../lib/clock/clockBreak'
import { OnBreakRow } from '../clock/ClockBreakPresses'

/**
 * The break in hand on Job Mode's card (punch list #473, step 3). On Job Mode the clock bar is out of sight, so the
 * card draws the bar's own row here: the line *On a break since 12:00 PM · 0:14:05 · not on the clock*, **Back to
 * work** and *Done for the day*. On a phone Back to work is on the press bar at the foot of the screen, so the band
 * holds the line and *Done for the day* alone. The card's own day press is the way to clock in on something else.
 */
const band: CSSProperties = {
  boxSizing: 'border-box',
  width: '100%',
  minWidth: 0,
  padding: '0.5rem 0.75rem',
  borderRadius: 10,
  border: '1px solid var(--border-amber)',
  background: 'var(--bg-amber-tint)',
}

export function JobModeOnBreak({
  brk,
  phone,
  held,
  sending,
  onBack,
  onDone,
}: {
  brk: ClockBreak
  phone: boolean
  /** The day on screen is a kept read, so every press waits for the live one. */
  held: boolean
  sending: 'break' | 'back' | null
  onBack: () => void
  onDone: () => void
}) {
  // The line counts up once a second while the band is drawn.
  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    setNowMs(Date.now())
    const t = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [brk.startedAtMs])

  return (
    <div style={band} data-testid="job-mode-on-break">
      <OnBreakRow brk={brk} nowMs={nowMs} compact={phone} disabled={held || sending != null} busy={sending === 'back'} onBack={phone ? undefined : onBack} onDone={onDone} />
    </div>
  )
}
