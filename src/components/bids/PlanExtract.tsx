import { useEffect, useRef, useState } from 'react'
import { prepareExtract, selectedPages, sourceLimit } from '../../lib/bids/planExtract'
import { saveBlobAs } from '../../lib/storageSave'

export function PlanExtract({ file }: { file: File }) {
  const [input, setInput] = useState('')
  const [busy, pending] = useState(false)
  const [error, fail] = useState('')
  const [approved, approve] = useState(false)
  const [output, show] = useState<Awaited<ReturnType<typeof prepareExtract>>>()
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  const pages = selectedPages(input)
  if (file.size > sourceLimit)
    return <p>For files above 64 MB, use a desktop PDF editor and keep a page map.</p>
  async function preview() {
    const run = new AbortController()
    active.current = run
    pending(true)
    try {
      const next = await prepareExtract(file, input, run.signal)
      if (!run.signal.aborted) show(next)
    } catch {
      if (!run.signal.aborted)
        fail('Could not prepare these pages. Check the original PDF and its permissions.')
    } finally {
      if (!run.signal.aborted) pending(false)
    }
  }
  return (
    <details>
      <summary>Make a working copy with a page map</summary>
      <p>
        Use original PDF page numbers in order, up to 16 pages. A copy can miss linked details, layers or
        markups. Keep the original.
      </p>
      <label>
        Pages to keep
        <input
          value={input}
          placeholder="1, 4-7, 12"
          maxLength={160}
          disabled={busy}
          onChange={(e) => {
            setInput(e.target.value)
            show(undefined)
            approve(false)
            fail('')
          }}
        />
      </label>
      {input && !pages.length && <p>Use increasing page numbers without repeats. Keep at most 16.</p>}
      <button type="button" disabled={busy || !pages.length} onClick={() => void preview()}>
        {busy ? 'Checking pages…' : 'Preview page map'}
      </button>
      {error && <p role="alert">{error}</p>}
      {output?.problem && <p role="alert">{output.problem}</p>}
      {output?.bytes && (
        <>
          <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{output.map}</p>
          <label>
            <input type="checkbox" checked={approved} onChange={(e) => approve(e.target.checked)} /> I checked
            the site, revision and omitted scope. Keep this selection for review.
          </label>
          <div className="rr-row">
            <button
              type="button"
              disabled={!approved}
              onClick={() => saveBlobAs(new Blob([output.map], { type: 'text/plain' }), output.name + '.txt')}
            >
              Download page map
            </button>
            <button
              type="button"
              disabled={!approved}
              onClick={() =>
                saveBlobAs(new Blob([output.bytes], { type: 'application/pdf' }), output.name + '.pdf')
              }
            >
              Download working PDF
            </button>
          </div>
          <small>
            Keep both files together. Open and compare the PDF before use. The bid still points to its
            original plans.
          </small>
        </>
      )}
    </details>
  )
}
