/**
 * The Lien window's Retainage tab (punch list #486, finding 848): the § 53.057 retainage notice, read. Where it
 * stands, its days as values in a column, what comes next and the doors. It writes nothing: the notice is drafted,
 * approved and mailed on the Lien desk. Every word is `lienRetainageTab.ts`'s.
 */
import type { CSSProperties } from 'react'
import type { LienRetainageTab as LienRetainageTabModel, LienRetainageTabDoorKey } from '../../lib/jobs/lienRetainageTab'
import { Money } from '../Money'
import { ValueLine, ValueLines, ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

const PRESS: CSSProperties = { fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, padding: '0.45rem 0.9rem', borderRadius: 8, cursor: 'pointer' }

export default function LienRetainageTab({ tab, isMobile, onDoor }: { tab: LienRetainageTabModel; isMobile: boolean; onDoor: (key: LienRetainageTabDoorKey) => void }) {
  return (
    <div role="tabpanel" aria-label="Retainage" data-lien-retainage-tab={tab.state} style={{ flex: 1, overflowY: 'auto', padding: isMobile ? '0.9rem 0.85rem 1.1rem' : '1.1rem 1.25rem 1.4rem', display: 'grid', gap: 12, alignContent: 'start' }}>
      <p data-lien-retainage-standing style={{ margin: 0, fontSize: '1rem', fontWeight: 600, color: 'var(--text-strong)' }}>
        <ValueSentence text={tab.standing} />
      </p>
      {tab.lines.length > 0 ? (
        <ValueLines>
          {tab.lines.map((l) => (
            <ValueLine key={l.key} label={l.label}>
              <span data-lien-retainage-line={l.key}>
                <WorkedOutValue tone={l.tone}>{l.amount != null ? <Money amount={l.amount} /> : l.value}</WorkedOutValue>
              </span>
            </ValueLine>
          ))}
        </ValueLines>
      ) : null}
      <p data-lien-retainage-next style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-700)' }}>
        {tab.next}
      </p>
      {tab.doors.length > 0 ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {tab.doors.map((d) => (
            <button key={d.key} type="button" data-lien-retainage-door={d.key} onClick={() => onDoor(d.key)} style={{ ...PRESS, minHeight: isMobile ? 44 : undefined, ...(d.primary ? { border: 'none', background: '#2563eb', color: '#fff' } : { border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-link)' }) }}>
              {d.label}
            </button>
          ))}
        </div>
      ) : null}
      {tab.note ? (
        <p data-lien-retainage-note style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
          {tab.note}
        </p>
      ) : null}
    </div>
  )
}
