import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Money } from '../Money'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import {
  type ChangeOrderPress,
  type ContractChangeOrderLine,
  type ContractChangeOrders,
} from '../../lib/changeOrders/contractChangeOrders'
import { changeOrderLineTone } from '../../lib/changeOrders/changeOrderContractStrip'
import { changeNeedsCall, type ToldLine } from '../../lib/jobChanges/changeReceiptLines'
import { ChangeToldLine } from './ChangeToldLine'
import { ChangeOrderStatusWindow } from './ChangeOrderStatusWindow'
import { ContractSum } from './ContractSum'
import { CHANGE_ORDER_DOOR_STYLE, CHANGE_ORDER_TONE_FILL, CHANGE_ORDER_TONE_WORDS, changeOrderDoorThumb, changeOrderPressStyle } from './changeOrderLooks'

export type ContractChangeOrdersCardProps = {
  /** The card's heading: "Change orders on this bid". */
  title: string
  list: ContractChangeOrders
  /** Only for a failed billing read. A successful read with no linked lines still uses the usual groups. */
  onRetryBilling?: () => void
  /** Amounts show only to a person who reads this contract's money. */
  showMoney?: boolean
  /** The sum above the rows. A place that draws the sum itself, as the job window does, turns it off. */
  sum?: boolean
  /** The row's one next press. */
  onPress: (line: ContractChangeOrderLine, press: ChangeOrderPress) => void
  /** A press on the row's name: open the change order. */
  onOpen: (line: ContractChangeOrderLine) => void
  /** Copy the saved change order and open the Google Doc template. Left out, the window offers no copy. */
  onCopyDoc?: (line: ContractChangeOrderLine) => void
  /** The row whose press is running, so it cannot be pressed twice. */
  busyKey?: string | null
  /** The press at the head of the card, + New change order. */
  head?: ReactNode
  /** A small tag that leads a row: the job a change order is on, where the card holds more than one contract. */
  leadFor?: (line: ContractChangeOrderLine) => string | null
  /** Who on the job was told of a row's change and who has seen it (punch list #494). Left out, or null, a row says nothing of it. */
  toldFor?: (line: ContractChangeOrderLine) => ToldLine | null
  /** No frame and no heading: the place that draws the card gives both (a look on the Development page). */
  bare?: boolean
}

/**
 * A contract's change orders as one card (punch list #491): the sum one fact a line, then the rows under what
 * needs you, what waits on the customer and what is done. Each row is its name, its place on the path, its amount
 * and its one next press. A press on the path opens the status window.
 */
export function ContractChangeOrdersCard({ title, list, onRetryBilling, showMoney = true, sum = true, onPress, onOpen, onCopyDoc, busyKey = null, head, leadFor, toldFor, bare = false }: ContractChangeOrdersCardProps) {
  const narrow = useNarrowViewport640()
  const [statusKey, setStatusKey] = useState<string | null>(null)
  // Done is folded while something still needs a person or waits on the customer.
  const [doneOpen, setDoneOpen] = useState<boolean | null>(null)
  // The shared contract model has no error group. Keep confirmed rows in place and show the uncertain ones separately.
  const missing = (line: ContractChangeOrderLine) => line.state === 'on_job' && line.billing === null
  const unavailable = onRetryBilling ? list.lines.filter(missing) : []
  const groups = unavailable.length
    ? list.groups.map((g) => ({ ...g, lines: g.lines.filter((line) => !missing(line)) })).filter((g) => g.lines.length)
    : list.groups
  const hasLiveGroup = groups.some((g) => g.group !== 'done')
  // A done row with someone on the job who has not seen its change still needs a call, so Done opens for it.
  const doneNeedsCall = toldFor ? groups.some((g) => g.group === 'done' && g.lines.some((l) => changeNeedsCall(toldFor(l)))) : false
  const showDone = doneOpen ?? (!hasLiveGroup || doneNeedsCall)
  const statusLine = statusKey ? (list.lines.find((l) => l.key === statusKey) ?? null) : null
  // When the status window closes, the keyboard goes back to the bars that opened it, never to the page.
  const statusOpenerRef = useRef<HTMLElement | null>(null)
  const statusWasOpenRef = useRef(false)
  useEffect(() => {
    if (statusKey) {
      statusWasOpenRef.current = true
      return
    }
    if (!statusWasOpenRef.current) return
    statusWasOpenRef.current = false
    const opener = statusOpenerRef.current
    statusOpenerRef.current = null
    if (opener && opener.isConnected) opener.focus()
  }, [statusKey])

  // In the status window the press has room to name the job a signed change order goes on.
  const pressFor = (line: ContractChangeOrderLine, then?: () => void, long = false): ReactNode => {
    if (!line.press) return null
    const press = line.press
    const busy = busyKey === line.key
    const go = line.group === 'you'
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          then?.()
          onPress(line, press)
        }}
        style={changeOrderPressStyle(go ? 'go' : 'quiet', narrow, busy)}
      >
        {busy ? 'Working…' : long && press.kind === 'put_on_job' && line.jobWords ? `${press.label} ${line.jobWords}` : press.label}
      </button>
    )
  }

  const row = (line: ContractChangeOrderLine) => {
    const tone = changeOrderLineTone(line)
    const told = toldFor?.(line) ?? null
    return (
      <div
        key={line.key}
        data-testid={`co-row-${line.key}`}
        style={{
          display: 'grid',
          gridTemplateColumns: narrow ? 'minmax(0, 1fr) auto' : 'minmax(0, 1fr) 7rem 9rem',
          gridTemplateAreas: narrow ? '"what what" "net next"' : '"what net next"',
          gap: narrow ? '7px 12px' : '2px 12px',
          alignItems: 'center',
          padding: '9px 12px',
          borderTop: '1px solid var(--border)',
        }}
      >
        <div style={{ gridArea: 'what', minWidth: 0 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0 6px' }}>
            <button type="button" onClick={() => onOpen(line)} title={line.row ? 'Open the change order' : 'Keep writing'} style={{ ...CHANGE_ORDER_DOOR_STYLE, ...changeOrderDoorThumb(narrow), fontSize: 'inherit', fontWeight: 400, color: 'var(--text-strong)', textAlign: 'left', minWidth: 0 }}>
              {leadFor?.(line) ? (
                <span data-testid="co-row-lead" style={{ marginRight: 6, padding: '0 5px', border: '1px solid var(--border)', borderRadius: 4, background: 'var(--bg-subtle)', fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                  {leadFor(line)}
                </span>
              ) : null}
              <strong style={{ marginRight: 6 }}>CO {line.number}</strong>
              {line.what}
            </button>
            {line.finalCopyUrl ? (
              <a href={line.finalCopyUrl} target="_blank" rel="noopener noreferrer" style={{ ...CHANGE_ORDER_DOOR_STYLE, ...changeOrderDoorThumb(narrow, true), fontSize: '0.72rem' }}>
                ▤ Final copy
              </a>
            ) : null}
          </div>
          <button
            type="button"
            onClick={(e) => {
              statusOpenerRef.current = e.currentTarget
              setStatusKey(line.key)
            }}
            aria-label={`Status of change order ${line.number}: ${line.stateWord}`}
            title="See every step"
            style={{ display: 'block', width: '100%', minHeight: narrow ? 44 : 24, marginTop: 2, padding: 0, background: 'none', border: 'none', textAlign: 'left', fontFamily: 'inherit', fontSize: '0.8125rem', color: 'var(--text-muted)', cursor: 'pointer' }}
          >
            <span aria-hidden="true" style={{ display: 'inline-flex', gap: 2, marginRight: 7, verticalAlign: 1 }}>
              {line.path.map((t, i) => (
                <span key={i} style={{ width: 15, height: 6, borderRadius: 3, background: CHANGE_ORDER_TONE_FILL[t] }} />
              ))}
            </span>
            <strong style={{ color: CHANGE_ORDER_TONE_WORDS[tone] }}>{line.stateWord}</strong>
            {line.detail ? (
              <>
                {' '}
                <ValueSentence text={line.detail} />
              </>
            ) : null}
          </button>
          {told ? <ChangeToldLine told={told} narrow={narrow} testId={`co-told-${line.key}`} /> : null}
        </div>
        <div style={{ gridArea: 'net', textAlign: narrow ? 'left' : 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
          {showMoney && line.netCents !== null ? <Money amount={line.netCents / 100} sign="both" /> : null}
        </div>
        <div style={{ gridArea: 'next', textAlign: 'right' }}>{pressFor(line)}</div>
      </div>
    )
  }

  return (
    <section data-testid="co-list" aria-label={title} style={bare ? undefined : { border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', marginBottom: '1rem', overflow: 'hidden' }}>
      <div hidden={bare} style={{ display: bare ? 'none' : 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem', padding: '9px 12px', borderBottom: '1px solid var(--border)' }}>
        <h3 style={{ margin: 0, fontSize: '0.9375rem' }}>
          {/* Every row the bands under it count, the form kept on this device included, so the two never disagree. */}
          {title} <span data-testid="co-list-count" style={{ fontWeight: 600, fontSize: '0.75rem', color: 'var(--text-muted)' }}>{list.lines.length}</span>
        </h3>
        {head ? <span style={{ marginLeft: 'auto' }}>{head}</span> : null}
      </div>
      {showMoney && sum ? <ContractSum sum={list.sum} /> : null}
      {unavailable.length > 0 ? (
        <>
          <div role="alert" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: '7px 12px', color: 'var(--text-amber-800)', background: 'var(--bg-amber-tint)' }}>
            <strong>Billing unavailable · {unavailable.length}</strong>
            <button type="button" style={changeOrderPressStyle('quiet', narrow)} onClick={onRetryBilling}>Retry billing</button>
          </div>
          {unavailable.map(row)}
        </>
      ) : null}
      {groups.map((g) => {
        const you = g.group === 'you'
        const groupHead = { display: 'flex', gap: 8, width: '100%', padding: '5px 12px', background: you ? 'var(--bg-amber-tint)' : 'var(--bg-subtle)', borderTop: '1px solid var(--border)', fontSize: '0.75rem', fontWeight: 700, color: you ? 'var(--text-amber-800)' : 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.03em', boxSizing: 'border-box' } as const
        if (g.group === 'done') {
          return (
            <div key={g.group}>
              <button
                type="button"
                aria-expanded={showDone}
                onClick={() => setDoneOpen(!showDone)}
                style={{ ...groupHead, minHeight: narrow ? 44 : undefined, alignItems: 'center', border: 'none', borderTop: '1px solid var(--border)', fontFamily: 'inherit', textAlign: 'left', cursor: 'pointer' }}
              >
                <span aria-hidden="true">{showDone ? '▾' : '▸'}</span>
                {g.label} · {g.lines.length}
              </button>
              {showDone ? g.lines.map(row) : null}
            </div>
          )
        }
        return (
          <div key={g.group}>
            <div style={groupHead}>
              {g.label} · {g.lines.length}
            </div>
            {g.lines.map(row)}
          </div>
        )
      })}
      {statusLine ? (
        <ChangeOrderStatusWindow
          line={statusLine}
          lead={leadFor?.(statusLine) ?? null}
          showMoney={showMoney}
          press={pressFor(statusLine, () => setStatusKey(null), true)}
          onClose={() => setStatusKey(null)}
          foot={
            <>
              <button
                type="button"
                onClick={() => {
                  setStatusKey(null)
                  onOpen(statusLine)
                }}
                style={{ ...CHANGE_ORDER_DOOR_STYLE, ...changeOrderDoorThumb(narrow) }}
              >
                {statusLine.row ? 'Open the change order ›' : 'Keep writing ›'}
              </button>
              {statusLine.finalCopyUrl ? (
                <a href={statusLine.finalCopyUrl} target="_blank" rel="noopener noreferrer" style={{ ...CHANGE_ORDER_DOOR_STYLE, ...changeOrderDoorThumb(narrow, true) }}>
                  ▤ Final copy ›
                </a>
              ) : null}
              {statusLine.row && onCopyDoc ? (
                <button type="button" onClick={() => onCopyDoc(statusLine)} style={{ ...CHANGE_ORDER_DOOR_STYLE, ...changeOrderDoorThumb(narrow) }}>
                  Copy &amp; open Google Doc
                </button>
              ) : null}
            </>
          }
        />
      ) : null}
    </section>
  )
}
