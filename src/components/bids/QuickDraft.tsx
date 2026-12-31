import { useEffect, useRef, useState } from 'react'
import type { RfiRow } from '../../lib/bids/rfiFlow'
export type QuickCapture = {
  seed: string
  sheet: string
  dirty: (value: boolean) => void
  work: (busy: boolean) => void
  say: (value: string) => void
}

function Inspect({ row }: { row: RfiRow }) {
  const timer = useRef<number>()
  const modal = useRef<HTMLDialogElement>(null)
  const [peek, show] = useState(false)
  const clear = () => {
    window.clearTimeout(timer.current)
    show(false)
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const body = (
    <>
      <strong>
        RFI-{row.rfi_number} · {row.status}
      </strong>
      <p>{row.sheet_ref}</p>
      <p>{row.question}</p>
      {row.answer && (
        <p>
          <b>Reply</b> {row.answer}
        </p>
      )}
    </>
  )
  return (
    <div
      className="quick-row"
      onMouseLeave={clear}
      onMouseEnter={() => {
        timer.current = window.setTimeout(() => show(true), 1000)
      }}
    >
      <button
        type="button"
        className="aa-launch"
        aria-haspopup="dialog"
        onClick={() => {
          clear()
          modal.current?.showModal()
        }}
      >
        RFI-{row.rfi_number} · {row.question}
      </button>
      {peek && <div className="quick-peek">{body}</div>}
      <dialog
        className="quick-detail"
        aria-label={'RFI-' + row.rfi_number}
        ref={modal}
        onCancel={(e) => {
          e.stopPropagation()
          e.preventDefault()
          modal.current?.close()
        }}
      >
        {body}
        <button type="button" className="aa-launch" onClick={() => modal.current?.close()}>
          Back to Quick RFI
        </button>
      </dialog>
    </div>
  )
}

export function QuickDraft({
  quick,
  rows,
  busy,
  loading,
  save,
}: {
  quick: QuickCapture
  rows: RfiRow[]
  busy: boolean
  loading: boolean
  save: (question: string, sheet: string) => Promise<string>
}) {
  const [text, edit] = useState(quick.seed.slice(0, 2000))
  const [sheet, ref] = useState(quick.sheet.slice(0, 300))
  const [issue, fail] = useState('')
  const sending = useRef(false)
  const same = rows.find(
    (r) =>
      r.status !== 'withdrawn' &&
      r.question.trim().toLowerCase() === text.trim().toLowerCase() &&
      (r.sheet_ref ?? '').trim() === sheet.trim(),
  )
  function change() {
    fail('')
    quick.dirty(true)
    quick.say('')
  }
  async function keep() {
    if (sending.current || same || !text.trim() || busy || loading) return
    sending.current = true
    quick.work(true)
    try {
      const error = await save(text.trim(), sheet.trim())
      if (error) {
        fail(error)
        return
      }
      quick.dirty(false)
      quick.say('Draft saved in RFIs. Nothing sent.')
      edit('')
      ref('')
      fail('')
    } finally {
      sending.current = false
      quick.work(false)
    }
  }
  return (
    <div className="aa-steps">
      <b>Question for the project team</b>
      <small>
        Check existing replies or call first. Save unresolved design questions as drafts for the RFI packet.
      </small>
      <label className="aa-field">
        Drawing and location
        <input
          value={sheet}
          disabled={busy}
          maxLength={300}
          onChange={(e) => {
            change()
            ref(e.target.value)
          }}
        />
      </label>
      <label className="aa-field">
        RFI wording
        <textarea
          rows={5}
          value={text}
          maxLength={2000}
          disabled={busy}
          placeholder="What does the engineer need to confirm?"
          onChange={(e) => {
            change()
            edit(e.target.value)
          }}
        />
      </label>
      {same && (
        <small>
          Already in RFI-{same.rfi_number} · {same.status}. Check it below.
        </small>
      )}
      <button
        type="button"
        className="aa-launch"
        disabled={busy || loading || !!same || text.trim().length < 3}
        onClick={() => void keep()}
      >
        {busy ? 'Saving…' : 'Save draft in RFIs'}
      </button>
      <small>Check the wording before saving. Only these two fields go into the bid’s RFI queue.</small>
      {issue && <span role="alert">{issue}</span>}
      {loading ? <div>Checking existing RFIs…</div> : <DraftInspector rows={rows} />}
    </div>
  )
}

export function DraftInspector({ rows, exclude }: { rows: RfiRow[]; exclude?: string }) {
  const related = rows.filter((r) => r.status !== 'withdrawn' && r.id !== exclude)
  return related.length ? (
    <details open>
      <summary>Check drafts and replies · {related.length}</summary>
      {related.map((r) => <Inspect key={r.id} row={r} />)}
    </details>
  ) : null
}
