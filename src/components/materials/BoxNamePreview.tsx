import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { isOfficeRole } from '../../lib/doorRoles'
import { useOnSiteStoreVersion } from '../../hooks/useOnSiteStore'
import type { PreviewBox } from '../../lib/materials/boxNamePreview'
import { readBoxNamePreview, type NamePreview } from '../../lib/materials/boxNamePreviewIo'
import { boxKindWords } from '../../lib/materials/editBox'
import { ON_SITE_REFRESH_AFTER_MS } from '../../lib/materials/onSiteFresh'
import { onSiteJobWords } from '../../lib/materials/onSiteJobWords'
import { formatErrorMessage } from '../../utils/errorHandling'

const press: CSSProperties = {
  border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-link)',
  minHeight: 44, padding: '0.5rem 0.8rem', borderRadius: 9, fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, cursor: 'pointer',
}
const muted: CSSProperties = { fontSize: '0.8125rem', color: 'var(--text-muted)' }
type Props = { jobId: string; knownSites: ReadonlyMap<string, string | null>; current: readonly PreviewBox[] }

export default function BoxNamePreview({ role, userId, ...props }: Props & { role: string | null; userId: string | null }) {
  const version = useOnSiteStoreVersion()
  if (!userId || !isOfficeRole(role)) return null
  // Reset synchronously, including an in-flight read, on navigation, account or store changes.
  return <Preview key={[userId, role, props.jobId, JSON.stringify([...props.knownSites]), version].join(':')} {...props} />
}

function Preview({ jobId, knownSites, current }: Props) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [plan, setPlan] = useState<NamePreview | null>(null)
  const request = useRef({ sequence: 0 })
  const expiry = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (!open) return
    const active = request.current
    const expire = () => {
      active.sequence++
      setPlan(null)
      setBusy(false)
      setError('This preview is out of date. Read the site again.')
    }
    window.addEventListener('offline', expire)
    window.addEventListener('pagehide', expire)
    document.addEventListener('visibilitychange', expire)
    return () => {
      active.sequence++
      window.clearTimeout(expiry.current)
      window.removeEventListener('offline', expire)
      window.removeEventListener('pagehide', expire)
      document.removeEventListener('visibilitychange', expire)
    }
  }, [open])

  async function read() {
    const token = ++request.current.sequence
    window.clearTimeout(expiry.current)
    setOpen(true)
    setBusy(true)
    setError('')
    setPlan(null)
    const start = Date.now()
    try {
      if (!navigator.onLine) throw new Error('Reconnect to check all the boxes on this site.')
      const result = await readBoxNamePreview(jobId, knownSites, current)
      if (token !== request.current.sequence) return
      const left = ON_SITE_REFRESH_AFTER_MS - (Date.now() - start)
      if (left <= 0 || !navigator.onLine) throw new Error('The read is out of date. Read the site again.')
      setPlan(result)
      expiry.current = window.setTimeout(() => {
        setPlan(null)
        setError('This preview is out of date. Read the site again.')
      }, left)
    } catch (cause) {
      if (token === request.current.sequence) setError(formatErrorMessage(cause, 'Could not check every box on this site.'))
    } finally {
      if (token === request.current.sequence) setBusy(false)
    }
  }

  return (
    <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
      <button type="button" style={press} aria-expanded={open} onClick={() => open ? setOpen(false) : void read()}>
        {open ? 'Close preview' : 'Preview tidy box names'}
      </button>
      {open && (
        <section aria-label="Box name preview" style={{ marginTop: 8, border: '1px solid var(--border)', borderRadius: 12, padding: '1rem', background: 'var(--surface)', display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div>
              <strong>Box names on this site</strong>
              <div style={muted}>Preview only. Names, descriptions and printed labels stay as they are.</div>
            </div>
            {!busy && <button type="button" style={press} onClick={() => void read()}>Read site again</button>}
          </div>
          {busy && <div role="status">Checking every job, retired box and reserved sticker…</div>}
          {error && <div role="alert" style={{ color: 'var(--text-red-700)' }}>Suggestions hidden. {error}</div>}
          {plan && <Suggestions plan={plan} />}
        </section>
      )}
    </div>
  )
}

function Suggestions({ plan: { jobs, rows } }: { plan: NamePreview }) {
  const held = rows.filter(row => row.reason).length
  const jobNames = new Map(jobs.map(job => [job.id, onSiteJobWords(job)]))
  return (
    <>
      <div role="status" style={muted}>
        {jobs.length} {jobs.length === 1 ? 'job' : 'jobs'} checked · {rows.length === 0 ? 'All active box names follow the rule.' : `${rows.length - held} suggested · ${held} held`}
      </div>
      {rows.map(({ box, name, description, reason, loose }) => (
        <div key={box.id} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 13rem), 1fr))', gap: 8, borderTop: '1px solid var(--border)', paddingTop: 10 }}>
          <div><div style={muted}>{jobNames.get(box.jobId)}</div><strong>{box.label}</strong></div>
          {reason ? <div style={{ color: 'var(--text-amber-800)' }}><strong>Needs review</strong><div>{reason}</div></div> : (
            <div>
              <div style={muted}>Suggested name · {boxKindWords(loose ? 'loose' : box.kind)}</div>
              <strong style={{ fontSize: '1.125rem' }}>{name}</strong>
            </div>
          )}
          <div>
            <div style={muted}>{box.said?.trim() ? 'Kept description' : reason ? 'Description' : 'Suggested description'}</div>
            {box.said?.trim() || !reason ? description || 'Use the parts list' : 'Unchanged'}
          </div>
        </div>
      ))}
    </>
  )
}
