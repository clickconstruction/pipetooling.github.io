import type { CSSProperties } from 'react'
import ResponsiveModalShell from '../ResponsiveModalShell'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { MY_NUMBERS_WORDS, type MyNumberKey, type MyNumberSheet, type MyNumberSheetRow } from '../../lib/dashboard/myNumbers'

/**
 * My numbers, the Change sheet (punch list #506, PR 3): every number the person's seat opens, the role's own short
 * list first, each marked on or off. One press adds a number or takes it off, and the press saves it. With six on,
 * a number that is off says why Add will not take it. The rules are `myNumbersSheet` in `lib/dashboard/myNumbers.ts`.
 * This window draws the sheet it is handed and reports each press. `useMyNumbers` saves.
 */

const GROUP: CSSProperties = { fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', margin: '0.9rem 0 0.25rem' }
const ROW: CSSProperties = { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', columnGap: '0.75rem', alignItems: 'center', padding: '0.55rem 0', borderTop: '1px solid var(--border)' }
const PRESS: CSSProperties = { minHeight: 36, minWidth: 84, padding: '0.35rem 0.8rem', borderRadius: 6, border: 'none', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, cursor: 'pointer' }

function Row({ row, busy, stuck, onAdd, onTakeOff }: { row: MyNumberSheetRow; busy: boolean; stuck: boolean; onAdd: (key: MyNumberKey) => void; onTakeOff: (key: MyNumberKey) => void }) {
  const { number, on, held } = row
  const dead = stuck || (!on && held != null)
  return (
    <div data-my-number-row={number.key} data-my-number-on={on ? 'yes' : 'no'} style={ROW}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 600, color: 'var(--text-strong)' }}>
          {number.name}
          {on ? (
            <span data-my-number-on-chip style={{ marginLeft: 8, padding: '0.05rem 0.45rem', borderRadius: 999, fontSize: '0.6875rem', fontWeight: 700, background: 'var(--bg-green-tint)', color: 'var(--text-green-700)' }}>
              {MY_NUMBERS_WORDS.on}
            </span>
          ) : null}
        </div>
        <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{number.what}</div>
        {!on && held ? (
          <div data-my-number-held style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginTop: 2 }}>
            {held}
          </div>
        ) : null}
      </div>
      {on ? (
        <button
          type="button"
          data-my-number-take-off={number.key}
          disabled={stuck}
          aria-label={`${MY_NUMBERS_WORDS.takeOff} ${number.name}`}
          onClick={() => onTakeOff(number.key)}
          style={{ ...PRESS, background: stuck ? DEAD_PRESS_FILL : 'var(--surface)', color: stuck ? DEAD_PRESS_TEXT : 'var(--text-strong)', border: '1px solid var(--border)', cursor: stuck ? 'default' : 'pointer' }}
        >
          {busy ? 'Saving…' : MY_NUMBERS_WORDS.takeOff}
        </button>
      ) : (
        <button
          type="button"
          data-my-number-add={number.key}
          disabled={dead}
          aria-label={`${MY_NUMBERS_WORDS.add} ${number.name}`}
          title={held ?? undefined}
          onClick={() => onAdd(number.key)}
          style={{ ...PRESS, background: dead ? DEAD_PRESS_FILL : '#2563eb', color: dead ? DEAD_PRESS_TEXT : 'white', cursor: dead ? 'default' : 'pointer' }}
        >
          {busy ? 'Saving…' : MY_NUMBERS_WORDS.add}
        </button>
      )}
    </div>
  )
}

export interface DashboardMyNumbersChangeProps {
  sheet: MyNumberSheet
  /** The number a press is saving now. Every press waits for it. */
  busyKey: MyNumberKey | null
  /** Why the last press was not saved, with its reason. */
  problem: string | null
  onAdd: (key: MyNumberKey) => void
  onTakeOff: (key: MyNumberKey) => void
  onClose: () => void
  /** The list the card sits under on the page this window opened over. Unset: Needs you, the full Dashboard's. */
  under?: string
}

export function DashboardMyNumbersChange({ sheet, busyKey, problem, onAdd, onTakeOff, onClose, under }: DashboardMyNumbersChangeProps) {
  const stuck = busyKey != null
  const group = (title: string, rows: MyNumberSheetRow[]) =>
    rows.length === 0 ? null : (
      <section aria-label={title}>
        <h3 style={GROUP}>{title}</h3>
        {rows.map((row) => (
          <Row key={row.number.key} row={row} busy={busyKey === row.number.key} stuck={stuck} onAdd={onAdd} onTakeOff={onTakeOff} />
        ))}
      </section>
    )
  return (
    <ResponsiveModalShell
      title={MY_NUMBERS_WORDS.title}
      onRequestClose={() => !stuck && onClose()}
      maxWidthDesktop={520}
      headerAction={
        <span data-my-numbers-count style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
          {MY_NUMBERS_WORDS.count(sheet.on)}
        </span>
      }
      footer={
        <button type="button" data-my-numbers-done disabled={stuck} onClick={onClose} style={{ ...PRESS, background: stuck ? DEAD_PRESS_FILL : '#2563eb', color: stuck ? DEAD_PRESS_TEXT : 'white', cursor: stuck ? 'default' : 'pointer' }}>
          {MY_NUMBERS_WORDS.done}
        </button>
      }
    >
      <div data-testid="my-numbers-change">
        <p data-my-numbers-hint style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: '0 0 0.25rem' }}>{MY_NUMBERS_WORDS.hint(under)}</p>
        {problem ? (
          <p role="alert" data-my-numbers-problem style={{ fontSize: '0.875rem', color: 'var(--text-red-700)', margin: '0.5rem 0 0' }}>
            {problem}
          </p>
        ) : null}
        {group(MY_NUMBERS_WORDS.suggested, sheet.suggested)}
        {group(sheet.suggested.length > 0 ? MY_NUMBERS_WORDS.rest : MY_NUMBERS_WORDS.everything, sheet.rest)}
      </div>
    </ResponsiveModalShell>
  )
}

export default DashboardMyNumbersChange
