import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react'
import { Money } from '../Money'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import {
  CHANGE_ORDER_STEP_LABELS,
  changeOrderDaysWords,
  changeOrderStatusSteps,
  type ChangeOrderStepTone,
  type ContractChangeOrderLine,
} from '../../lib/changeOrders/contractChangeOrders'
import { CHANGE_ORDER_TONE_FILL, changeOrderPressStyle } from './changeOrderLooks'

type ChangeOrderStatusWindowProps = {
  line: ContractChangeOrderLine
  /** The job the change order is on, where the card that opened the window holds more than one contract. */
  lead?: string | null
  showMoney: boolean
  /** The row's one press, drawn on the step the change order stands on. Null when it has none. */
  press: ReactNode
  /** The doors at the foot: open the change order, the final copy, the Google Doc copy. */
  foot: ReactNode
  onClose: () => void
}

const DOT: Record<ChangeOrderStepTone, string> = { done: '✓', dead: '✕', ours: '', theirs: '', ahead: '' }

/**
 * The status window (punch list #491, point 9 of the second pass): a press on a row's path opens it. It lists the
 * steps a change order takes, each with its date and its person, and says in grey what each step ahead will do.
 * The step the change order stands on carries the row's one press. A sheet from the bottom on a phone.
 */
export function ChangeOrderStatusWindow({ line, lead = null, showMoney, press, foot, onClose }: ChangeOrderStatusWindowProps) {
  const titleId = useId()
  const narrow = useNarrowViewport640()
  const closeRef = useRef<HTMLButtonElement>(null)
  const steps = changeOrderStatusSteps(line)
  // A stopped change order draws its own two steps on the path's first two bars.
  const pathLabels = CHANGE_ORDER_STEP_LABELS.map((label, i) => (line.path[i] === 'dead' ? line.stateWord : label))

  useEffect(() => {
    closeRef.current?.focus()
    // Heard first and kept: inside another window, the job's for one, Escape closes this one alone.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  const scrim: CSSProperties = {
    position: 'fixed',
    inset: 0,
    zIndex: 1250,
    background: 'rgba(0,0,0,0.45)',
    display: 'flex',
    alignItems: narrow ? 'flex-end' : 'center',
    justifyContent: 'center',
    padding: narrow ? 'calc(2rem + var(--app-top-chrome, 0px)) 0 0' : 'calc(1rem + var(--app-top-chrome, 0px)) 1rem 1rem',
    boxSizing: 'border-box',
  }
  const win: CSSProperties = {
    background: 'var(--surface)',
    color: 'var(--text-strong)',
    border: '1px solid var(--border-strong)',
    borderRadius: narrow ? '18px 18px 0 0' : 12,
    width: narrow ? '100%' : 'min(560px, 100%)',
    maxHeight: '100%',
    overflow: 'auto',
    boxSizing: 'border-box',
    boxShadow: '0 12px 32px rgba(0,0,0,0.3)',
    paddingBottom: narrow ? 'env(safe-area-inset-bottom, 0px)' : 0,
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby={titleId} data-testid="co-status-window" onClick={onClose} style={scrim}>
      <div onClick={(e) => e.stopPropagation()} style={win}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '12px 14px 8px' }}>
          <div style={{ minWidth: 0 }}>
            <div id={titleId} style={{ fontSize: '1rem', fontWeight: 700 }}>
              CO {line.number} · {line.what}
            </div>
            <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
              {lead ? <span data-testid="co-status-lead">{lead}</span> : null}
              {lead && ((showMoney && line.netCents !== null) || line.days !== null) ? ' · ' : null}
              {showMoney && line.netCents !== null ? (
                <strong style={{ color: 'var(--text-strong)' }}>
                  <Money amount={line.netCents / 100} sign="both" />
                </strong>
              ) : null}
              {showMoney && line.netCents !== null && line.days !== null ? ' · ' : null}
              {line.days !== null ? changeOrderDaysWords(line.days) : null}
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            title="Close"
            style={{ minWidth: 44, minHeight: 44, margin: '-8px -8px -8px auto', background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.25rem', lineHeight: 1, cursor: 'pointer', fontFamily: 'inherit' }}
          >
            ×
          </button>
        </div>
        <div aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 4, padding: '4px 14px 12px', fontSize: '0.72rem', color: 'var(--text-muted)', textAlign: 'center' }}>
          {pathLabels.map((label, i) => {
            const tone = line.path[i] ?? 'ahead'
            return (
              <span key={label + i} style={tone === 'ahead' ? undefined : { color: 'var(--text-strong)', fontWeight: 700 }}>
                <span style={{ display: 'block', height: 8, borderRadius: 4, background: CHANGE_ORDER_TONE_FILL[tone], marginBottom: 4 }} />
                {label}
              </span>
            )
          })}
        </div>
        <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {steps.map((step) => {
            const here = step.tone === 'ours' || step.tone === 'theirs'
            return (
              <li
                key={step.label}
                data-step={step.label}
                data-tone={step.tone}
                style={{ display: 'grid', gridTemplateColumns: '20px minmax(0, 1fr) auto', gap: '2px 10px', alignItems: 'start', padding: '10px 14px', borderTop: '1px solid var(--border)', background: here ? 'var(--bg-subtle)' : undefined }}
              >
                <span
                  aria-hidden="true"
                  style={{ width: 16, height: 16, marginTop: 2, borderRadius: '50%', boxSizing: 'border-box', border: `2px solid ${CHANGE_ORDER_TONE_FILL[step.tone]}`, background: step.tone === 'ahead' ? 'transparent' : CHANGE_ORDER_TONE_FILL[step.tone], color: 'white', fontSize: 10, lineHeight: '12px', textAlign: 'center', fontWeight: 700 }}
                >
                  {DOT[step.tone]}
                </span>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', fontWeight: step.tone === 'ahead' ? 600 : 700, color: step.tone === 'ahead' ? 'var(--text-muted)' : 'var(--text-strong)' }}>{step.heading}</span>
                  {step.detail ? (
                    <span style={{ display: 'block', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                      <ValueSentence text={step.detail} />
                    </span>
                  ) : null}
                </span>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 5, alignItems: 'flex-end' }}>{step.current ? press : null}</span>
              </li>
            )
          })}
        </ol>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', alignItems: 'center', padding: '10px 14px', borderTop: '1px solid var(--border)', background: 'var(--bg-subtle)' }}>
          {foot}
          <button type="button" onClick={onClose} style={{ ...changeOrderPressStyle('quiet', narrow), marginLeft: 'auto' }}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
