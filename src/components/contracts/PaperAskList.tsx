import type { CSSProperties } from 'react'
import { ChangeableValue } from '../valuesInPlace/ValuesInPlace'
import { askFoot, askHead, type AskLine } from '../../lib/forms/formAsk'

/**
 * **What they will be asked** (punch list #452): the send window's list of a form's questions, with what is filled in
 * ahead. A value is changed where it sits, and a line the office may fill has a press to fill it. The window owns the
 * values. Nothing here is written until the email goes.
 */

const chip: CSSProperties = { fontSize: '0.6875rem', fontWeight: 600, padding: '0.05rem 0.45rem', borderRadius: 999, border: '1px solid var(--border)', color: 'var(--text-700)', background: 'var(--bg-subtle)', whiteSpace: 'nowrap', justifySelf: 'start' }

export function PaperAskList({ lines, onType }: { lines: ReadonlyArray<AskLine>; onType: (key: string, value: string) => void }) {
  return (
    <div data-testid="paper-ask" style={{ marginTop: '0.75rem', border: '1px solid var(--border)', borderRadius: 6, padding: '0.55rem 0.7rem', fontSize: '0.8125rem' }}>
      <div style={{ fontWeight: 600 }}>{askHead(lines)}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.4fr) auto', gap: '0.35rem 0.75rem', alignItems: 'baseline', marginTop: '0.4rem' }}>
        {lines.map((l) => (
          <div key={l.key} data-ask-line={l.key} style={{ display: 'contents' }}>
            <span style={{ color: 'var(--text-muted)', overflowWrap: 'anywhere' }}>{l.label}</span>
            <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
              {l.ahead != null ? (
                <ChangeableValue text={l.ahead} label={l.label} type="text" value={l.ahead} canClear hint="Empty it and they type it." onKeep={(v) => onType(l.key, v)} />
              ) : (
                <>
                  <span style={{ color: 'var(--text-muted)' }}>{l.words}</span>{' '}
                  {l.canFill ? <ChangeableValue text="Fill it in" label={l.label} type="text" value="" hint="They can change it." onKeep={(v) => onType(l.key, v)} /> : null}
                </>
              )}
            </span>
            <span style={chip}>{l.must ? 'must' : 'can skip'}</span>
          </div>
        ))}
      </div>
      <p style={{ margin: '0.45rem 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{askFoot(lines)}</p>
    </div>
  )
}
