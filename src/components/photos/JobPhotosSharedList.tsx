/**
 * *Shared from this job*, under the Job photos grid (punch list #501, step 3): the links this job has given out, how
 * often each was opened, and **Turn the link off** on one that still opens. The rules and the words are
 * `lib/photos/jobPhotoLink.ts`. The list is not drawn on a job that has given out no link. A link itself is never
 * shown here: the table keeps its hash, so only the person who made it ever had it.
 */
import { useEffect, useState, type CSSProperties } from 'react'
import * as S from '../jobMode/sheetStyles'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { pluralNoun } from '../../lib/batchWords'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import { formatErrorMessage } from '../../utils/errorHandling'
import type { JobPhotoLinkIo } from '../../lib/photos/jobPhotoLinkIo'
import { JOB_PHOTO_LINK_WORDS, linkLines, type JobPhotoLinkRow } from '../../lib/photos/jobPhotoLink'

const wrap: CSSProperties = { display: 'grid', gap: '0.4rem' }
const title: CSSProperties = { margin: 0, fontSize: '0.8125rem', fontWeight: 700, color: 'var(--text-700)' }
const line: CSSProperties = { display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', padding: '0.35rem 0', borderTop: '1px solid var(--border)' }
const words: CSSProperties = { margin: 0, fontSize: '0.875rem', color: 'var(--text-700)' }
const off: CSSProperties = { ...words, color: 'var(--text-muted)' }
const press: CSSProperties = { ...S.quietLink, minHeight: PHONE_PRESS_MIN_HEIGHT }
const held: CSSProperties = { margin: 0, fontSize: '0.8125rem', color: 'var(--text-amber-800)' }

export function JobPhotosSharedList({ jobId, io, tick, onCut, now = new Date() }: { jobId: string; io: JobPhotoLinkIo; tick: number; onCut: (photos: number) => void; now?: Date }) {
  const confirmDialog = useConfirmDialog()
  const [rows, setRows] = useState<JobPhotoLinkRow[] | null>(null)
  const [failure, setFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [again, setAgain] = useState(0)
  const [cutting, setCutting] = useState<string | null>(null)
  const [why, setWhy] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    io.list(jobId).then(
      (r) => {
        if (!live) return
        setFailure(null)
        setRows(r)
      },
      (e: unknown) => live && setFailure(recoveryFailureFromError(e, JOB_PHOTO_LINK_WORDS.notRead)),
    )
    return () => {
      live = false
    }
  }, [io, jobId, tick, again])

  async function cut(id: string, photos: number) {
    setWhy(null)
    const ok = await confirmDialog({ title: JOB_PHOTO_LINK_WORDS.cutConfirmTitle, message: JOB_PHOTO_LINK_WORDS.cutConfirmBody, confirmLabel: JOB_PHOTO_LINK_WORDS.cutConfirmLabel, danger: true })
    if (!ok) return
    setCutting(id)
    try {
      await io.cut(id)
      onCut(photos)
      setAgain((n) => n + 1)
    } catch (e) {
      setWhy(formatErrorMessage(e, JOB_PHOTO_LINK_WORDS.notCut))
    } finally {
      setCutting(null)
    }
  }

  if (failure) return <OfflineRetryPanel failure={failure} onRetry={() => setAgain((n) => n + 1)} surface="job-photo-links" idempotent />
  if (!rows || rows.length === 0) return null

  return (
    <section aria-label={JOB_PHOTO_LINK_WORDS.listTitle} style={wrap} data-job-photo-links={rows.length}>
      <p style={title}>{JOB_PHOTO_LINK_WORDS.listTitle}</p>
      {linkLines(rows, now).map((l) => (
        <div key={l.id} style={line} data-job-photo-link={l.state}>
          <p style={l.state === 'live' ? words : off}>
            A link to <WorkedOutValue>{`${l.photos} ${pluralNoun('photo', l.photos)}`}</WorkedOutValue>, made <WorkedOutValue>{l.madeDay}</WorkedOutValue>. {l.opened}.{l.stateWords ? ` ${l.stateWords}.` : ''}
          </p>
          {l.canCut ? (
            <button type="button" style={press} disabled={cutting === l.id} onClick={() => void cut(l.id, l.photos)}>
              {JOB_PHOTO_LINK_WORDS.cut}
            </button>
          ) : null}
        </div>
      ))}
      {why ? <p style={held}>{why}</p> : null}
    </section>
  )
}
