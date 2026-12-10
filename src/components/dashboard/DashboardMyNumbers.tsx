import { useEffect, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import type { UserRole } from '../../types/userRole'
import { useMyNumbers, type MyNumberTile } from '../../hooks/useMyNumbers'
import { emptyWordsWithPress } from '../../lib/emptyWords'
import { MY_NUMBERS_EMPTY, MY_NUMBERS_WORDS } from '../../lib/dashboard/myNumbers'
import { MY_NUMBERS_READ_WORDS, myNumberLine, myNumberTileName, myNumberValueWords } from '../../lib/dashboard/myNumbersRead'
import { EmptyState } from '../EmptyState'
import { Money } from '../Money'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { DashboardCardHead, DashboardCardTitle } from './DashboardCardTitle'
import { DashboardMyNumbersChange } from './DashboardMyNumbersChange'

/**
 * My numbers (punch list #506): up to six tiles under Needs you, each a number a page of the app already works
 * out. A tile says the number, then which way it moved in green or red, or one grey fact for a pile, and a press
 * opens the page the number comes from. The list and its rules are `lib/dashboard/myNumbers.ts`, the words under a
 * number `myNumbersRead.ts`, and the reads `useMyNumbers`. **Change** on the card's head opens the sheet
 * (`DashboardMyNumbersChange`), where one press adds a number or takes it off. The card stays for a person who took
 * every number off, so the way back to Change stays. Nothing draws for a seat that opens no number.
 */

const TONE_COLOR: Record<'good' | 'bad' | 'flat', string> = { good: 'var(--text-green-700)', bad: 'var(--text-red-700)', flat: 'var(--text-muted)' }

const TILE: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: 2,
  minWidth: 0,
  padding: '0.6rem 0.75rem',
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  cursor: 'pointer',
  textAlign: 'left',
  fontFamily: 'inherit',
  color: 'var(--text-strong)',
}

/** The head's one press. Its words are the link colour, and its box is tall enough for a finger. */
const CHANGE: CSSProperties = {
  marginLeft: 'auto',
  minHeight: 32,
  padding: '0.2rem 0.5rem',
  background: 'none',
  border: 'none',
  borderRadius: 6,
  cursor: 'pointer',
  fontFamily: 'inherit',
  fontSize: '0.8125rem',
  fontWeight: 600,
  color: 'var(--text-link)',
}

function Tile({ tile, onOpen }: { tile: MyNumberTile; onOpen: (to: string) => void }) {
  const { number, reading, status } = tile
  const line = reading ? myNumberLine(number, reading) : null
  const lineText = status === 'failed' ? (tile.failure ?? '') : (line?.text ?? '')
  const value = reading?.value ?? null
  return (
    <button
      type="button"
      data-my-number={number.key}
      data-my-number-status={status}
      data-my-number-tone={line?.tone ?? 'flat'}
      aria-label={myNumberTileName(number, reading, lineText)}
      title={MY_NUMBERS_READ_WORDS.opens(number.pageName)}
      onClick={() => onOpen(number.page)}
      style={TILE}
    >
      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>{number.name}</span>
      <span style={{ fontSize: '1.375rem', fontWeight: 700, lineHeight: 1.2, fontVariantNumeric: 'tabular-nums' }}>
        {status === 'reading' ? (
          <span style={{ color: 'var(--text-muted)', fontSize: '0.875rem', fontWeight: 400 }}>{MY_NUMBERS_READ_WORDS.reading}</span>
        ) : status === 'failed' ? (
          <span style={{ color: 'var(--text-muted)', fontSize: '0.875rem', fontWeight: 400 }}>{MY_NUMBERS_READ_WORDS.failed}</span>
        ) : value == null ? (
          <span style={{ color: 'var(--text-muted)', fontSize: '0.875rem', fontWeight: 400 }}>{MY_NUMBERS_READ_WORDS.none}</span>
        ) : value.kind === 'usd' ? (
          <Money amount={Math.round(value.amount)} cents={false} />
        ) : (
          myNumberValueWords(value)
        )}
      </span>
      {lineText ? (
        <span data-my-number-line style={{ fontSize: '0.75rem', color: status === 'failed' ? 'var(--text-muted)' : TONE_COLOR[line?.tone ?? 'flat'] }}>
          <ValueSentence text={lineText} />
        </span>
      ) : null}
    </button>
  )
}

export function DashboardMyNumbers({
  userId,
  role,
  onVisibleChange,
  under,
}: {
  userId: string | null | undefined
  role: UserRole | null | undefined
  /** Reports the section's render gate, so the Dashboard's section bar can mirror it with a chip. */
  onVisibleChange?: (visible: boolean) => void
  /** The list the card sits under on this page, for the Change window's first line. Unset: Needs you. */
  under?: string
}) {
  const navigate = useNavigate()
  const { tiles, sheet, busyKey, problem, add, takeOff, clearProblem } = useMyNumbers({ userId, role })
  const [changing, setChanging] = useState(false)
  const visible = sheet != null
  useEffect(() => {
    onVisibleChange?.(visible)
  }, [visible, onVisibleChange])
  if (!sheet) return null
  const openChange = () => setChanging(true)
  return (
    <section
      id="dash-my-numbers"
      aria-label={MY_NUMBERS_WORDS.title}
      data-testid="dashboard-my-numbers"
      style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: '0.85rem 1rem 1rem', marginBottom: '1rem', boxSizing: 'border-box', scrollMarginTop: 8 }}
    >
      <DashboardCardHead card={{ top: '0.85rem', side: '1rem', radius: 8 }} below="0.6rem" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
        <DashboardCardTitle>{MY_NUMBERS_WORDS.title}</DashboardCardTitle>
        <button type="button" data-my-numbers-change onClick={openChange} style={CHANGE}>
          {MY_NUMBERS_WORDS.change}
        </button>
      </DashboardCardHead>
      {tiles.length === 0 ? (
        <EmptyState compact {...emptyWordsWithPress(MY_NUMBERS_EMPTY, { onPress: openChange })} />
      ) : (
        <div role="list" aria-label={MY_NUMBERS_WORDS.title} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(9.5rem, 1fr))', gap: '0.5rem' }}>
          {tiles.map((tile) => (
            <div key={tile.number.key} role="listitem" style={{ display: 'grid', minWidth: 0 }}>
              <Tile tile={tile} onOpen={(to) => navigate(to)} />
            </div>
          ))}
        </div>
      )}
      {changing ? (
        <DashboardMyNumbersChange
          sheet={sheet}
          busyKey={busyKey}
          problem={problem}
          onAdd={add}
          onTakeOff={takeOff}
          onClose={() => {
            setChanging(false)
            clearProblem()
          }}
          {...(under ? { under } : {})}
        />
      ) : null}
    </section>
  )
}

export default DashboardMyNumbers
