import { Money } from '../Money'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { GC_DESK_CHANGE_ORDER_WORDS, type GcDeskChangeOrderLine, type GcDeskChangeOrderTone } from '../../lib/changeOrders/gcDeskChangeOrders'
import { CHANGE_ORDER_DOOR_STYLE, CHANGE_ORDER_TONE_WORDS } from './changeOrderLooks'

type GcDeskChangeOrderRowsProps = {
  lines: ReadonlyArray<GcDeskChangeOrderLine>
  /** A press on a row's name or its door: open the GC desk at the line's address. */
  onOpen: (href: string) => void
  /** A small tag that leads a row: the job, where the list holds more than one. */
  leadFor?: (line: GcDeskChangeOrderLine) => string | null
  /** A frame of its own, where the group stands alone and not inside a card (the job window). */
  framed?: boolean
}

const TONE: Record<GcDeskChangeOrderTone, string> = {
  ours: CHANGE_ORDER_TONE_WORDS.ours,
  theirs: CHANGE_ORDER_TONE_WORDS.theirs,
  done: CHANGE_ORDER_TONE_WORDS.done,
  dead: CHANGE_ORDER_TONE_WORDS.dead,
}

/**
 * The GC desk's change orders as a group of the change orders list (punch list #491, PR 6): *From the GC desk*.
 * Each row reads as the list's own rows do, its number, what changed, where it stands and its days, with a
 * *GC desk* chip in place of the path and a door to the GC desk in place of a press. The amount is drawn when the
 * line carries one, which the kernel gives the GC money team alone. Draws nothing with no line.
 */
export function GcDeskChangeOrderRows({ lines, onOpen, leadFor, framed = false }: GcDeskChangeOrderRowsProps) {
  const narrow = useNarrowViewport640()
  if (lines.length === 0) return null
  const words = GC_DESK_CHANGE_ORDER_WORDS
  return (
    <section
      data-testid="co-gc-desk"
      aria-label={words.group}
      style={framed ? { marginTop: '0.75rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', overflow: 'hidden' } : undefined}
    >
      <div
        title={words.note}
        style={{ display: 'flex', gap: 8, padding: '5px 12px', background: 'var(--bg-subtle)', borderTop: framed ? undefined : '1px solid var(--border)', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}
      >
        {words.group} <span style={{ fontWeight: 600 }}>{lines.length}</span>
      </div>
      {lines.map((line) => {
        const lead = leadFor?.(line) ?? null
        return (
          <div
            key={line.key}
            data-testid={`co-gc-row-${line.key}`}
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
              <button type="button" onClick={() => onOpen(line.href)} title={words.doorTitle} style={{ ...CHANGE_ORDER_DOOR_STYLE, fontSize: 'inherit', fontWeight: 400, color: 'var(--text-strong)', textAlign: 'left', minWidth: 0 }}>
                {lead ? (
                  <span data-testid="co-gc-row-lead" style={{ marginRight: 6, padding: '0 5px', border: '1px solid var(--border)', borderRadius: 4, background: 'var(--bg-subtle)', fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                    {lead}
                  </span>
                ) : null}
                <strong style={{ marginRight: 6 }}>CO {line.number}</strong>
                {line.what}
              </button>
              <div style={{ marginTop: 2, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                <span style={{ marginRight: 7, padding: '0 6px', borderRadius: 999, background: 'var(--bg-subtle)', border: '1px solid var(--border)', fontSize: '0.72rem', fontWeight: 600, whiteSpace: 'nowrap' }}>{words.chip}</span>
                <strong data-state={line.state} style={{ color: TONE[line.tone] }}>
                  {line.stateWord}
                </strong>
                {line.detail ? (
                  <>
                    {' '}
                    <ValueSentence text={line.detail} />
                  </>
                ) : null}
              </div>
            </div>
            <div style={{ gridArea: 'net', textAlign: narrow ? 'left' : 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
              {line.priceCents !== null ? <Money amount={line.priceCents / 100} sign="both" /> : null}
            </div>
            <div style={{ gridArea: 'next', textAlign: 'right' }}>
              <button
                type="button"
                onClick={() => onOpen(line.href)}
                aria-label={`Change order ${line.number} on the GC desk`}
                title={words.doorTitle}
                style={{ ...CHANGE_ORDER_DOOR_STYLE, minHeight: narrow ? 44 : undefined, padding: narrow ? '0 4px' : 0 }}
              >
                {words.door}
              </button>
            </div>
          </div>
        )
      })}
    </section>
  )
}
