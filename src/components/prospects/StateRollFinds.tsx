/**
 * Prospects → State roll → a person's sheet → **What a search found** (punch list #454). The finds a search of
 * public, professional sources turned up for this person, one a line, values in place. A find is grey until someone
 * here opens its source and checks it: **Mark checked** or **Not right**, and **Undo** takes either back. A phone or
 * an email says whose line it is, and that it reaches the company first.
 *
 * It is its own piece so the sheet's body stays the state's facts and our notes. The sheet reads the finds and hands
 * them in. A person marked do not contact has their finds counted and not drawn.
 */
import { useState } from 'react'
import { EmptyState } from '../EmptyState'
import { ValueLine, ValueLines, ValueSentence } from '../valuesInPlace/ValuesInPlace'
import type { PersonFinds } from '../../lib/licenseRoll/findsIo'
import {
  FIND_PRESSES,
  findBasisSentence,
  findKindLabel,
  findOwnerChip,
  findReachWords,
  findSourceHref,
  findSourceWords,
  findStateSentence,
  findValueWords,
  findsHeadSentence,
  noContactFindsSentence,
  sheetFinds,
  type FindVerdict,
  type SheetFind,
} from '../../lib/licenseRoll/finds'

const quiet = { fontSize: '0.8125rem', color: 'var(--text-muted)' } as const
const cap = { fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--text-muted)', margin: '18px 0 6px' } as const
const press = { background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 12px', fontSize: '0.8125rem', minHeight: 44, cursor: 'pointer', fontFamily: 'inherit' } as const
const chip = { fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', border: '1px solid var(--border)', borderRadius: 999, padding: '0 8px', whiteSpace: 'nowrap' } as const
const undo = { background: 'none', border: 0, padding: '0 0 0 6px', minHeight: 44, fontSize: '0.8125rem', color: 'var(--text-link)', textDecoration: 'underline', cursor: 'pointer', fontFamily: 'inherit' } as const

const STATE_INK: Record<SheetFind['state'], string> = { grey: 'var(--text-muted)', right: 'var(--text-green-700)', stale: 'var(--text-amber-800)', wrong: 'var(--text-muted)' }

export function StateRollFinds({
  rowId,
  first,
  found,
  today,
  onVerdict,
  onReadAgain,
}: {
  rowId: string
  /** Their first name, for *reaches the company first, not Pat*. */
  first: string
  found: PersonFinds
  today: string
  /** A press on a find. Resolves when the check is saved and the finds are read again. */
  onVerdict: (findId: string, verdict: FindVerdict | null) => Promise<void>
  onReadAgain: () => void
}) {
  const [saving, setSaving] = useState<string | null>(null)

  const set = async (findId: string, verdict: FindVerdict | null) => {
    if (saving) return
    setSaving(findId)
    try {
      await onVerdict(findId, verdict)
    } finally {
      setSaving(null)
    }
  }

  if (found.kind === 'failed') {
    return (
      <div data-roll-finds="failed">
        <h3 style={cap}>What a search found</h3>
        <div role="alert">
          <div style={{ color: 'var(--text-strong)', fontWeight: 700 }}>The finds could not be read.</div>
          <div style={{ ...quiet, margin: '4px 0 10px' }}>{found.why}</div>
          <button type="button" onClick={onReadAgain} style={press}>
            Read them again
          </button>
        </div>
      </div>
    )
  }

  const { shown, aside, checked } = sheetFinds({ id: rowId }, found.finds, found.otherRows, today)

  if (found.mark) {
    return (
      <div data-roll-finds="held">
        <h3 style={cap}>What a search found</h3>
        <div style={quiet}>
          <ValueSentence text={noContactFindsSentence(shown.length)} />
        </div>
      </div>
    )
  }

  return (
    <div data-roll-finds="read">
      <h3 style={cap}>What a search found</h3>
      {shown.length === 0 && aside.length === 0 ? (
        <EmptyState main="Nothing found by a search yet." compact />
      ) : (
        <>
          <div style={{ ...quiet, marginBottom: 4 }}>
            <ValueSentence text={findsHeadSentence(shown.length, checked)} />
          </div>
          <ValueLines>
            {shown.map((f) => (
              <ValueLine key={f.id} label={findKindLabel(f.kind)}>
                <FindLine find={f} first={first} today={today} busy={saving === f.id} onSet={(v) => void set(f.id, v)} />
              </ValueLine>
            ))}
          </ValueLines>
          {aside.length > 0 && (
            <details data-roll-finds-aside style={{ ...quiet, marginTop: 8 }}>
              <summary style={{ cursor: 'pointer', minHeight: 44, display: 'flex', alignItems: 'center' }}>Set aside as not right: {aside.length}</summary>
              {aside.map((f) => (
                <div key={f.id} data-roll-find={f.id} style={{ padding: '4px 0' }}>
                  <s>{findValueWords(f)}</s>. <ValueSentence text={findStateSentence(f, today)} />
                  <button type="button" onClick={() => void set(f.id, null)} aria-disabled={saving === f.id} aria-label={`Undo, ${findValueWords(f)} is not set aside`} style={undo}>
                    {FIND_PRESSES.undo}
                  </button>
                </div>
              ))}
            </details>
          )}
        </>
      )}
    </div>
  )
}

function FindLine({ find, first, today, busy, onSet }: { find: SheetFind; first: string; today: string; busy: boolean; onSet: (verdict: FindVerdict | null) => void }) {
  const owner = findOwnerChip(find)
  const href = findSourceHref(find)
  const reach = findReachWords(find, first)
  const value = findValueWords(find)
  // Grey until checked: an unchecked or stale value is drawn in the quiet ink, a checked one in the page's own.
  const solid = find.state === 'right'
  return (
    <span data-roll-find={find.id} data-find-state={find.state} style={{ display: 'block', minWidth: 0 }}>
      <span style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 8px', alignItems: 'baseline' }}>
        <b style={{ color: solid ? 'var(--text-strong)' : 'var(--text-muted)', overflowWrap: 'anywhere' }}>{value}</b>
        {owner && <span style={chip}>{owner}</span>}
        {find.onAnotherLicense && <span style={{ ...chip, borderStyle: 'dashed' }}>On their {find.onAnotherLicense} license, same name and ZIP</span>}
        <span style={{ marginLeft: 'auto', fontSize: '0.8125rem', color: STATE_INK[find.state] }}>
          <ValueSentence text={findStateSentence(find, today)} />
        </span>
      </span>
      <span style={{ display: 'block', ...quiet, marginTop: 2 }}>
        {href ? (
          <a href={href} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--text-link)', fontWeight: 600, textDecoration: 'none' }}>
            {findSourceWords(find.source_kind)} ↗
          </a>
        ) : (
          <span>{findSourceWords(find.source_kind)}</span>
        )}
        . <ValueSentence text={findBasisSentence(find)} />
      </span>
      {reach && <span style={{ display: 'block', fontSize: '0.8125rem', color: 'var(--text-amber-800)', marginTop: 2 }}>{reach}</span>}
      <span style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
        {find.state === 'right' ? (
          <button type="button" onClick={() => onSet(null)} aria-disabled={busy} aria-label={`Undo, ${value} is not checked`} style={undo}>
            {FIND_PRESSES.undo}
          </button>
        ) : (
          <>
            <button type="button" onClick={() => onSet('right')} aria-disabled={busy} aria-label={`Mark checked, ${value}`} style={{ ...press, background: '#2563eb', color: '#fff', borderColor: '#2563eb', fontWeight: 600 }}>
              {busy ? 'Saving…' : FIND_PRESSES.right}
            </button>
            <button type="button" onClick={() => onSet('wrong')} aria-disabled={busy} aria-label={`Not right, ${value}`} style={press}>
              {FIND_PRESSES.wrong}
            </button>
          </>
        )}
      </span>
    </span>
  )
}
