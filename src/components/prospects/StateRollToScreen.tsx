/**
 * State roll → Screen (punch list #450, PR 10): **Add to Screen** on a person's sheet, the press that carries a
 * licensed plumber onto the Hiring board. It is its own piece so the sheet's body stays the state's facts and our
 * notes: the sheet mounts it in its foot and hands it the row.
 *
 * A person with a card already reads where the card stands, with a door to Screen, and no second press. One of our
 * own licenses draws nothing: they are on the roster. A person marked do not contact draws no press (punch list #454).
 */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useToastContext } from '../../contexts/ToastContext'
import type { EveryoneRow } from '../../lib/licenseRoll/everyone'
import { ROLL_TO_SCREEN, SCREEN_HREF, onBoardWords } from '../../lib/licenseRoll/rollToScreen'
import { addRollToScreen, readRollCard } from '../../lib/licenseRoll/rollToScreenIo'
import { formatErrorMessage } from '../../utils/errorHandling'

type Card = { id: string; status: string }

export function StateRollToScreen({
  row,
  authUserId,
  findLines = [],
  held = false,
}: {
  row: EveryoneRow
  authUserId: string | null
  /** The checked finds as sentences, for the card's notes (punch list #454). */
  findLines?: readonly string[]
  /** The person is marked do not contact: no press is offered. */
  held?: boolean
}) {
  const { showToast } = useToastContext()
  // undefined while the board is read; null when they have no card.
  const [card, setCard] = useState<Card | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    setCard(undefined)
    readRollCard(row)
      .then((found) => {
        if (live) setCard(found)
      })
      // A board that cannot be read leaves the press: the write then says why in its own words.
      .catch(() => {
        if (live) setCard(null)
      })
    return () => {
      live = false
    }
  }, [row])

  if (row.ours || !authUserId || card === undefined) return null
  if (held && !card) return null

  if (card) {
    return (
      <span data-roll-to-screen="on-board" style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
        {onBoardWords(card)}{' '}
        <Link to={SCREEN_HREF} style={{ color: 'var(--text-link)', fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>
          {ROLL_TO_SCREEN.door}
        </Link>
      </span>
    )
  }

  const add = async () => {
    if (busy) return
    setBusy(true)
    try {
      setCard(await addRollToScreen(row, authUserId, findLines))
      showToast(ROLL_TO_SCREEN.added, 'success')
    } catch (e) {
      showToast(formatErrorMessage(e, ROLL_TO_SCREEN.failed), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      data-roll-to-screen="press"
      onClick={() => void add()}
      aria-disabled={busy}
      style={{ background: '#2563eb', color: 'white', border: '1px solid #2563eb', borderRadius: 8, padding: '9px 14px', fontSize: '0.875rem', fontWeight: 600, minHeight: 44, cursor: 'pointer', fontFamily: 'inherit' }}
    >
      {busy ? ROLL_TO_SCREEN.adding : ROLL_TO_SCREEN.press}
    </button>
  )
}
