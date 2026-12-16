import { useState } from 'react'
import { messageParts, type ArchiveItem } from '../../../lib/legal/matterArchive'
import { readArchivePage } from '../../../lib/legal/matterArchiveIo'
import { btn, MUTED } from './legalDeskShared'

export function ArchiveSummary({ value }: { value: unknown }) {
  return (
    <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: 280, overflow: 'auto' }}>
      {JSON.stringify(value, (k, v) => (/base64|plan_hash/.test(k) ? undefined : v), 2)}
    </pre>
  )
}

export function ArchivePreview({ item, job, matterId, deny }: { item: ArchiveItem; job: string; matterId: string; deny: () => void }) {
  const [page, setPage] = useState<Record<string, unknown> | null>(null)
  const [busy, setBusy] = useState(false)
  const [body, history] = messageParts(item.body)
  async function open(part: string, number: number) {
    setBusy(true)
    try {
      const data = await readArchivePage(matterId, item.id, part, number)
      if (data.id !== item.id || data.part_id !== part || data.page !== number || data.digest !== item.digest) return deny()
      setPage(data)
    } catch {
      deny()
    } finally {
      setBusy(false)
    }
  }
  return (
    <article style={{ paddingBlock: 10, borderBottom: '1px solid var(--border)' }}>
      <h4>{item.subject || item.channel}</h4>
      <p>
        {item.sender} → {item.recipients.join(', ')} · {item.sent_at} · {item.channel} · {item.direction}
      </p>
      <p>
        {job} · {item.source} · {item.source_id} · Thread {item.thread_id}
      </p>
      <p>
        <strong>{item.fidelity}</strong> · Reviewer supplied · {item.original_base64 ? 'Original bytes preserved' : 'Message bytes unavailable'}
      </p>
      <small style={MUTED}>
        Version {item.id} · Digest {item.digest}
        {item.rfc_message_id && ' · Message-ID ' + item.rfc_message_id}
        {item.in_reply_to && ' · In reply to ' + item.in_reply_to}
      </small>
      <div style={{ whiteSpace: 'pre-wrap', marginBlock: 12 }}>{body}</div>
      {history && (
        <div style={{ borderLeft: '3px solid var(--border)', paddingLeft: 12, whiteSpace: 'pre-wrap' }}>
          <strong>Possible quote or forward</strong>
          {'\n'}
          {history}
        </div>
      )}
      {item.files?.map((file) => (
        <div key={file.part_id} style={{ paddingBlock: 8 }}>
          <strong>{file.name}</strong> · Part {file.part_id} · {file.mime_type} · {file.content_base64 ? 'Bytes preserved' : 'Bytes unavailable'}
          <div style={MUTED}>{file.sha256}</div>
          {file.text && (
            <details>
              <summary>Extracted text</summary>
              <div style={{ whiteSpace: 'pre-wrap' }}>{file.text}</div>
            </details>
          )}
          {file.pages?.map((_, i) => (
            <button key={i} style={btn} type="button" disabled={busy} onClick={() => void open(file.part_id, i + 1)}>
              Page {i + 1}
              {item.page_hits?.some((hit) => hit.part_id === file.part_id && hit.page === i + 1) ? ' · match' : ''}
            </button>
          ))}
          {page?.part_id === file.part_id && <ArchiveSummary value={page} />}
        </div>
      ))}
      {item.evidence?.map((e) => (
        <p key={e.id}>
          <strong>{e.title}</strong> · {e.dated_on} · {e.part_id ? 'Part ' + e.part_id : 'Whole record'} · {e.explanation}
          {e.event_id && ' · Timeline ' + e.event_id}
        </p>
      ))}
    </article>
  )
}
