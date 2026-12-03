import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { RELEASE_OVERRIDE_EMPTY, RELEASE_OVERRIDE_WORDS, releaseOverrideLeft, releaseOverrideNow, releaseOverrideReady, type ReleaseOverrideBoxes, type ReleaseOverrideDraft, type ReleaseOverrideRead, type ReleaseOverrideRecord } from '../../lib/jobs/lienReleaseOverride'
import { Money } from '../Money'
import { ValueLine, ValueLines, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

/**
 * The window behind **Release it anyway…** when money is still open on the job (punch list #477), as the owner's
 * drawing has it (`to-dos/lien-release-opens-when-funds-land/mockup.html`).
 *
 * The owner's words of 2026-12-02: "assistants likely won't be thinking when they decide what to do and will be
 * clicking so we need a strong enough prompt that they can't hurt them selves or the company". So:
 *
 *   - the facts sit on top, and the warning says to wait;
 *   - **Release it anyway** is dead until all three boxes are ticked and the reason and the note hold words, and one
 *     line over the presses counts what is left (`lienReleaseOverride.ts`);
 *   - **Keep waiting** is the filled blue press, and Escape and a press outside the window are **Keep waiting** too;
 *   - the cursor starts on the first box, so Enter presses nothing.
 *
 * The window writes nothing. **Release it anyway** hands back the record the job keeps, and the tab saves it with the
 * release (`fields.releaseOverride`), where the database asks for it whole.
 */
export default function LienReleaseOverrideWindow({ read, who, onKeep, onRelease, zIndex = 1300 }: { read: ReleaseOverrideRead; who: { id: string; name: string; role: string }; onKeep: () => void; onRelease: (record: ReleaseOverrideRecord) => void; zIndex?: number }) {
  const titleId = useId()
  const firstBox = useRef<HTMLInputElement>(null)
  const narrow = useNarrowViewport640()
  const [draft, setDraft] = useState<ReleaseOverrideDraft>(RELEASE_OVERRIDE_EMPTY)
  const ready = releaseOverrideReady(draft)

  useEffect(() => {
    firstBox.current?.focus()
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onKeep()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onKeep])

  const tick = (key: keyof ReleaseOverrideBoxes, on: boolean) => setDraft((d) => ({ ...d, boxes: { ...d.boxes, [key]: on } }))
  const release = () => {
    const record = releaseOverrideNow(who, draft, new Date().toISOString())
    if (record) onRelease(record)
  }

  const field: CSSProperties = { width: '100%', boxSizing: 'border-box', padding: '0.45rem 0.55rem', fontFamily: 'inherit', fontSize: '0.875rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', color: 'var(--text-base)' }
  const press: CSSProperties = { minHeight: narrow ? 44 : 36, padding: '0.5rem 1rem', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, borderRadius: 4, border: 'none', cursor: 'pointer' }
  const boxes: Array<{ key: keyof ReleaseOverrideBoxes; words: string }> = [
    { key: 'noReLien', words: RELEASE_OVERRIDE_WORDS.boxNoReLien },
    { key: 'fundsCleared', words: read.boxTwo },
    { key: 'chainAgrees', words: RELEASE_OVERRIDE_WORDS.boxChainAgrees },
  ]

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-lien-release-override
      onClick={onKeep}
      style={{ position: 'fixed', inset: 0, zIndex, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'calc(1rem + var(--app-top-chrome, 0px)) 1rem 1rem', boxSizing: 'border-box' }}
    >
      <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface)', color: 'var(--text-base)', borderRadius: 8, padding: '1.25rem', width: 'min(520px, 100%)', maxHeight: '100%', overflowY: 'auto', boxSizing: 'border-box', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', fontSize: '0.875rem', lineHeight: 1.45 }}>
        <h3 id={titleId} style={{ margin: '0 0 0.7rem', fontSize: '1.0625rem' }}>
          {RELEASE_OVERRIDE_WORDS.title}
        </h3>
        <div data-lien-release-override-facts style={{ margin: '0 0 0.8rem' }}>
          <ValueLines>
            {read.facts.map((f) => (
              <ValueLine key={f.key} label={f.label}>
                <span data-lien-release-override-fact={f.key}>
                  <WorkedOutValue>
                    {f.text}
                    {f.money != null ? <Money amount={f.money} /> : null}
                  </WorkedOutValue>
                </span>
              </ValueLine>
            ))}
          </ValueLines>
        </div>
        <div role="alert" data-lien-release-override-wait style={{ margin: '0 0 0.8rem', padding: '0.6rem 0.75rem', border: '1px solid var(--text-red-700)', borderRadius: 8, color: 'var(--text-red-700)' }}>
          <b style={{ display: 'block' }}>{RELEASE_OVERRIDE_WORDS.waitHead}</b>
          {RELEASE_OVERRIDE_WORDS.wait}
        </div>
        <ul style={{ listStyle: 'none', margin: '0 0 0.8rem', padding: 0, display: 'grid', gap: '0.5rem' }}>
          {boxes.map((b, i) => (
            <li key={b.key}>
              <label style={{ display: 'flex', gap: '0.55rem', alignItems: 'flex-start', minHeight: narrow ? 44 : undefined, cursor: 'pointer' }}>
                <input ref={i === 0 ? firstBox : undefined} type="checkbox" data-lien-release-override-box={b.key} checked={draft.boxes[b.key]} onChange={(e) => tick(b.key, e.target.checked)} style={{ marginTop: '0.2rem', width: 18, height: 18, flexShrink: 0 }} />
                <span>{b.words}</span>
              </label>
            </li>
          ))}
        </ul>
        <label style={{ display: 'grid', gap: '0.25rem', margin: '0 0 0.7rem' }}>
          <span>
            <b>{RELEASE_OVERRIDE_WORDS.reasonLabel}</b> <span style={{ color: 'var(--text-muted)' }}>{RELEASE_OVERRIDE_WORDS.reasonHint}</span>
          </span>
          <input type="text" data-lien-release-override-reason value={draft.reason} onChange={(e) => setDraft((d) => ({ ...d, reason: e.target.value }))} placeholder={RELEASE_OVERRIDE_WORDS.reasonPlaceholder} autoComplete="off" style={field} />
        </label>
        <label style={{ display: 'grid', gap: '0.25rem', margin: '0 0 0.7rem' }}>
          <span>
            <b>{RELEASE_OVERRIDE_WORDS.noteLabel}</b> <span style={{ color: 'var(--text-muted)' }}>{RELEASE_OVERRIDE_WORDS.noteHint}</span>
          </span>
          <textarea data-lien-release-override-note value={draft.note} onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))} placeholder={RELEASE_OVERRIDE_WORDS.notePlaceholder} rows={3} style={{ ...field, resize: 'vertical' }} />
        </label>
        <p data-lien-release-override-left aria-live="polite" style={{ margin: '0 0 0.6rem', fontWeight: 600 }}>
          {releaseOverrideLeft(draft)}
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', flexDirection: narrow ? 'column' : 'row' }}>
          <button type="button" data-lien-release-override-keep onClick={onKeep} style={{ ...press, background: '#2563eb', color: 'white' }}>
            {RELEASE_OVERRIDE_WORDS.keep}
          </button>
          <button type="button" data-lien-release-override-act onClick={release} disabled={!ready} style={{ ...press, ...(ready ? { background: '#dc2626', color: 'white' } : { background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'default' }) }}>
            {RELEASE_OVERRIDE_WORDS.act}
          </button>
        </div>
        <p style={{ margin: '0.6rem 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>{RELEASE_OVERRIDE_WORDS.saved}</p>
      </div>
    </div>
  )
}
