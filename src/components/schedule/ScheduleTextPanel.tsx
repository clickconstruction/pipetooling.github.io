import { useRef, useState, type CSSProperties } from 'react'
import { SAFETY_ORANGE_UNDER_WORDS, TEXT_ON_SAFETY_ORANGE } from '../../lib/bids/bidStyles'
import { scheduleTextDraft, type ScheduleTextView } from '../../lib/scheduleShareText'

const press: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  minHeight: 44, padding: '0.5rem 0.75rem', borderRadius: 6, boxSizing: 'border-box',
  background: 'var(--surface)', color: 'var(--text-strong)', border: '1px solid var(--border-strong)',
  cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem', textDecoration: 'none',
}

const options = [
  { value: 'personal', label: 'Their own schedule', detail: 'Each person signs in to see their own assignments.' },
  { value: 'dispatch', label: 'Dispatch board', detail: 'Only staff with Dispatch access can open this view.' },
] as const

/** A draft only. There is no background send, recipient lookup, or copy of the sender's board. */
export function ScheduleTextPanel({ initialDay, onClose }: { initialDay: string; onClose: () => void }) {
  const [day, setDay] = useState(initialDay)
  const [view, setView] = useState<ScheduleTextView>('personal')
  const [copy, setCopy] = useState<{ body: string; message: string } | null>(null)
  const preview = useRef<HTMLTextAreaElement>(null)
  const draft = scheduleTextDraft(window.location.origin, day, view)

  async function copyText(body: string) {
    try {
      await navigator.clipboard.writeText(body)
      setCopy({ body, message: 'Text copied. Paste it into your messaging app.' })
    } catch {
      if (preview.current?.value !== body) return
      preview.current.focus()
      preview.current.select()
      setCopy({ body, message: 'Copy the selected text and paste it into your messaging app.' })
    }
  }

  return (
    <div style={{ display: 'grid', gap: '0.85rem', fontSize: '0.875rem', lineHeight: 1.4 }}>
      <label style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10, fontWeight: 600 }}>
        Schedule date
        <input
          type="date"
          required
          value={day}
          onChange={(e) => { setDay(e.target.value); setCopy(null) }}
          style={{ ...press, fontWeight: 400, fontSize: '1rem', maxWidth: '100%' }}
        />
      </label>
      <fieldset style={{ border: 'none', padding: 0, margin: 0, minWidth: 0 }}>
        <legend style={{ padding: 0, fontWeight: 600 }}>What should the link open?</legend>
        {options.map((option) => (
          <label key={option.value} style={{ display: 'flex', alignItems: 'baseline', gap: 8, padding: '0.45rem 0 0', cursor: 'pointer' }}>
            <input
              type="radio"
              name="schedule-text-view"
              value={option.value}
              checked={view === option.value}
              onChange={() => { setView(option.value); setCopy(null) }}
            />
            <span>
              <strong>{option.label}</strong>
              <span style={{ display: 'block', color: 'var(--text-600)', fontSize: '0.8rem' }}>{option.detail}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {draft ? (
        <>
          <label style={{ display: 'grid', gap: 5, fontWeight: 600 }}>
            Text preview
            <textarea
              ref={preview}
              readOnly
              rows={4}
              value={draft.body}
              style={{
                width: '100%', padding: '0.65rem', borderRadius: 6, boxSizing: 'border-box', resize: 'vertical',
                color: 'var(--text-strong)', background: 'var(--bg-blue-tint)', border: '1px solid var(--border-blue)',
                fontFamily: 'inherit', fontWeight: 400, fontSize: '0.875rem', lineHeight: 1.4, overflowWrap: 'anywhere',
              }}
            />
          </label>
          <p style={{ margin: 0, color: 'var(--text-600)' }}>
            Choose a recipient and send from your messaging app. On a computer, you can copy the text instead.
          </p>
        </>
      ) : <p role="alert" style={{ margin: 0, color: 'var(--text-red-700)' }}>Choose a valid date to prepare the text.</p>}
      {copy && copy.body === draft?.body ? <div role="status">{copy.message}</div> : null}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <button type="button" onClick={onClose} style={{ ...press, marginRight: 'auto' }}>Close</button>
        {draft ? (
          <>
            <button type="button" style={press} onClick={() => void copyText(draft.body)}>Copy text</button>
            <a href={draft.href} style={{ ...press, background: SAFETY_ORANGE_UNDER_WORDS, color: TEXT_ON_SAFETY_ORANGE, border: 'none' }}>
              Open messages…
            </a>
          </>
        ) : null}
      </div>
    </div>
  )
}
