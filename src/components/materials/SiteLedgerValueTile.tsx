/**
 * The site screen's Ledger value tile (v2.9127): the site's Worth times a multiplier the office sets, with the
 * reason for it. It sits beside the Worth tile and reads its figure; it changes nothing the Worth tile shows.
 *
 * Values in place: the multiplier is a value a dev or a controller changes where it sits, with the reason asked
 * in the same field; the figure is worked out. Everyone else on the office page reads both and changes neither.
 */
import { useState, type CSSProperties } from 'react'
import { ChangeableValue, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { Money } from '../Money'
import { calendarYmdInAppTzFromIso, formatWorkDateYmdFriendly } from '../../utils/dateUtils'
import { formatErrorMessage } from '../../utils/errorHandling'
import { ledgerValue, ledgerValueNote, ledgerValueReading, multiplierCheck, multiplierText, whyCheck, MULTIPLIER_MAX, MULTIPLIER_MIN, READING_BIG } from '../../lib/materials/siteLedgerValue'
import type { SiteMultiplierState } from '../../hooks/useSiteMultiplier'

// The glance row's tile, as `SiteMaterialsView` draws its own.
const tile: CSSProperties = { background: 'var(--surface)', borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--border)', borderRadius: 10, padding: '0.5rem 0.65rem', minWidth: 0, display: 'grid', gap: 1, alignContent: 'start', textAlign: 'left', color: 'inherit', fontFamily: 'inherit' }
const key: CSSProperties = { fontSize: '0.66rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)' }
const big: CSSProperties = { fontSize: '1.15rem', fontWeight: 800, lineHeight: 1.2, fontVariantNumeric: 'tabular-nums' }
const small: CSSProperties = { fontSize: '0.75rem', color: 'var(--text-muted)' }
// A text press of the tile, as tall as the multiplier's own press (finding 801: Undo stood 15 px beside its 20). On a phone the screen's pad gives it a thumb's reach.
const press: CSSProperties = { background: 'none', border: 'none', padding: 0, minHeight: 20, lineHeight: '20px', color: 'var(--text-link)', textDecoration: 'underline', cursor: 'pointer', fontFamily: 'inherit', fontSize: 'inherit' }

type Props = {
  /** The Worth tile's own figure and cover: the money of the lines that have a price, and how many have one. */
  worth: { known: number; pricedLines: number }
  state: SiteMultiplierState
  /** A dev or a controller: the multiplier is theirs to set. */
  canSet: boolean
  /** Who an answer is recorded under. */
  byName: string
  /** The site's boxes are still being read, so Worth has no line to count yet (finding 800). */
  reading?: boolean
}

export default function SiteLedgerValueTile({ worth, state, canSet, byName, reading: boxesReading = false }: Props) {
  const [undoError, setUndoError] = useState<string | null>(null)
  const [undoing, setUndoing] = useState(false)
  const cur = state.current
  // Still reading the boxes or the multiplier: the tile says so, and never *Not set* or a site with no price.
  const reading = state.failed ? null : ledgerValueReading({ boxesReading, multiplierRead: state.available })
  const value = !reading && cur && worth.pricedLines > 0 ? ledgerValue(worth.known, cur.multiplier) : null

  if (state.failed) {
    return (
      <div style={tile} data-testid="site-ledger-value">
        <span style={key}>Ledger value</span>
        <span style={small}>
          {formatErrorMessage(state.failed, 'The multiplier did not load.')}{' '}
          <button type="button" style={press} onClick={state.retry}>
            Read it again
          </button>
        </span>
      </div>
    )
  }

  const keep = async (draft: string, extra: { reason: string }) => {
    const why = whyCheck(extra.reason)
    if (why) throw new Error(why)
    await state.set({ multiplier: Number(draft.trim()), why: extra.reason.trim() }, byName)
  }
  const undo = async () => {
    setUndoError(null)
    setUndoing(true)
    try {
      await state.undo()
    } catch (e) {
      setUndoError(formatErrorMessage(e, 'It was not undone.'))
    } finally {
      setUndoing(false)
    }
  }

  return (
    <div style={tile} data-testid="site-ledger-value">
      <span style={key}>Ledger value</span>
      <span style={big} aria-busy={reading ? true : undefined}>{reading ? <span style={{ color: 'var(--text-muted)' }}>{READING_BIG}</span> : value == null ? <WorkedOutValue>Not set</WorkedOutValue> : <Money amount={value} data-testid="site-ledger-value-amount" />}</span>
      {reading === 'multiplier' ? null : (
        <span style={small}>
          Worth ×{' '}
          <ChangeableValue
            text={cur ? multiplierText(cur.multiplier) : 'not set'}
            label="the multiplier for this site"
            type="number"
            value={cur ? multiplierText(cur.multiplier) : ''}
            min={String(MULTIPLIER_MIN)}
            max={String(MULTIPLIER_MAX)}
            check={multiplierCheck}
            reason={{ label: 'Why this number', required: true }}
            hint="Worth times this is the ledger value."
            onKeep={keep}
            locked={canSet ? undefined : { tag: 'dev or controller', why: 'A dev or a controller sets the multiplier for this site.' }}
            off={!state.available}
          />
        </span>
      )}
      <span style={small}>{ledgerValueNote({ hasMultiplier: Boolean(cur), pricedLines: worth.pricedLines, canSet, why: cur?.why ?? '', reading })}</span>
      {cur ? (
        <span style={small}>
          Set by {cur.byName || 'someone'}, {formatWorkDateYmdFriendly(calendarYmdInAppTzFromIso(cur.at))}. The office reads this figure and no one else.
        </span>
      ) : null}
      {cur && canSet ? (
        // Undo on a line of its own (finding 801): as tall as the multiplier's press, and its pad on a phone clear of that press.
        <span style={small}>
          <button type="button" style={press} onClick={() => (undoing ? undefined : void undo())} aria-busy={undoing} title="Takes this multiplier off. The one set before it, if any, stands again.">
            Undo
          </button>
        </span>
      ) : null}
      {undoError ? <span style={{ ...small, color: 'var(--text-red-700)' }}>{undoError}</span> : null}
    </div>
  )
}
