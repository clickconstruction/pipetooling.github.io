/**
 * The Person desk's switch for a clock that carries past midnight (`users.clock_carries_past_midnight`). At
 * 11:59 PM every open session ends. For a person with this on, the app opens a new one at 12:00 AM on the same
 * job. The rule and its words are `lib/clock/clockCarry.ts`. The office presses it, never on their own account
 * but a dev (`canSetClockCarry`), and the database holds the same rule. A database from before the migration has
 * no switch: the read answers null and no row is drawn.
 */
import { useEffect, useState, type CSSProperties } from 'react'
import { DeskRow, LockTag } from '../personDeskShared'
import { canSetClockCarry, type PersonDeskViewer } from '../../../lib/people/personDeskGates'
import {
  CLOCK_CARRY_OFF_HINT,
  CLOCK_CARRY_ON_HINT,
  CLOCK_CARRY_ROW_LABEL,
  CLOCK_CARRY_SWITCH_LABEL,
  clockCarryLockTitle,
  clockCarrySavedWords,
} from '../../../lib/clock/clockCarry'
import { fetchClockCarry, setClockCarry } from '../../../lib/clock/clockCarryIo'
import { formatErrorMessage } from '../../../utils/errorHandling'

type Props = {
  userId: string
  viewer: PersonDeskViewer
  viewerUserId: string | null
  /** The read and the write; a test hands in its own. */
  io?: { read: typeof fetchClockCarry; write: typeof setClockCarry }
}

const HINT: CSSProperties = { flexBasis: '100%', fontSize: '0.71875rem', color: 'var(--text-muted)' }
const CHECK: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }

const defaultIo = { read: fetchClockCarry, write: setClockCarry }

export default function PersonDeskClockCarryRow({ userId, viewer, viewerUserId, io = defaultIo }: Props) {
  /** undefined = not read yet, null = this database has no switch. */
  const [on, setOn] = useState<boolean | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    setOn(undefined)
    setSaved(null)
    setError(null)
    // Inside a promise, so a read that throws at once is caught like one that fails later.
    Promise.resolve()
      .then(() => io.read(userId))
      .then((v) => {
        if (live) setOn(v)
      })
      .catch(() => {
        // The row is one switch on a desk full of other facts: a read that fails draws no row, and the desk stands.
        if (live) setOn(null)
      })
    return () => {
      live = false
    }
  }, [userId, io])

  if (on == null) return null

  const isSelf = viewerUserId != null && viewerUserId === userId
  const canPress = canSetClockCarry(viewer, isSelf)

  const press = async (next: boolean) => {
    setBusy(true)
    setSaved(null)
    setError(null)
    try {
      await io.write(userId, next)
      setOn(next)
      setSaved(clockCarrySavedWords(next))
    } catch (e) {
      setError(formatErrorMessage(e, 'The switch did not save.'))
    }
    setBusy(false)
  }

  return (
    <DeskRow label={CLOCK_CARRY_ROW_LABEL} actions={canPress ? null : <LockTag label="office" title={clockCarryLockTitle(isSelf)} />}>
      <label style={{ ...CHECK, cursor: canPress ? 'pointer' : 'default', color: on ? 'var(--text-green-800)' : 'var(--text-base)' }}>
        <input type="checkbox" checked={on} disabled={!canPress || busy} onChange={(e) => void press(e.target.checked)} />
        {CLOCK_CARRY_SWITCH_LABEL}
      </label>
      <span style={HINT} data-testid="clock-carry-hint">{on ? CLOCK_CARRY_ON_HINT : CLOCK_CARRY_OFF_HINT}</span>
      {saved ? <span role="status" style={{ ...HINT, color: 'var(--text-green-800)' }}>{saved}</span> : null}
      {error ? <span role="alert" style={{ ...HINT, color: 'var(--text-red-600)' }}>{error}</span> : null}
    </DeskRow>
  )
}
