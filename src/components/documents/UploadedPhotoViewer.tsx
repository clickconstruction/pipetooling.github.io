/**
 * The viewer on Documents → Photos (punch list #232): one picture at full size, streamed while it is on screen and
 * never kept, with its facts beside it (the photo, the job, who took it and when, where it is, and for a job photo
 * or a report photo its proof line, punch list #496) and the presses under it: Open in Drive, the source's own door (the report, the box, the thread), the job, and only this person's photos.
 * Previous and Next move through the list in the order shown.
 *
 * A marked copy of a job photo (punch list #497, PR 3) says *marked* beside its words, and **See it as taken** opens
 * the photo it was drawn on when the caller has it to open.
 */
import { useEffect, useState, type CSSProperties } from 'react'
import ResponsiveModalShell from '../ResponsiveModalShell'
import * as S from '../jobMode/sheetStyles'
import { formatDenverCalendarDayWithYear } from '../../utils/dateUtils'
import { driveFileUrl } from '../../lib/photos/reportPhotos'
import { aboutWords, captionWords, sizeWords, sourceDoorOpensJob, sourceDoorWords, sourceWords, timeWords, viewerTitle, whereWords, whoWords, firstName, type UploadedPhotoRow } from '../../lib/photos/uploadedPhotos'
import type { UploadedPhotosIo } from '../../lib/photos/uploadedPhotosIo'
import { openInExternalBrowser } from '../../lib/openInExternalBrowser'
import { PhotoTakenHere } from '../photos/PhotoTakenHere'
import { PhotoProofLine } from '../photos/PhotoProofLine'
import { JOB_PHOTO_PICK_WORDS } from '../../lib/photos/jobPhotoPick'
import { MARK_WORDS } from '../../lib/photos/photoMarks'

const facts: CSSProperties = { display: 'grid', gap: '0.5rem', fontSize: '0.875rem', color: 'var(--text-700)', margin: 0, padding: 0, listStyle: 'none' }
const k: CSSProperties = { display: 'block', fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--text-muted)' }
const v: CSSProperties = { color: 'var(--text-strong)' }
// The chip of a marked copy, as its tile in the job's photos and its note on the job's Activity draw it.
const markedChip: CSSProperties = { display: 'inline-block', marginLeft: '0.4rem', padding: '0.05rem 0.45rem', borderRadius: 999, background: 'var(--bg-blue-tint)', color: 'var(--text-blue-700)', fontWeight: 700, fontSize: '0.75rem' }

export function UploadedPhotoViewer({
  rows,
  index,
  io,
  onIndex,
  onClose,
  onJob,
  onSource,
  onPerson,
  titleOf,
  onEditWords,
  onShare,
  marked,
  onAsTaken,
}: {
  rows: ReadonlyArray<UploadedPhotoRow>
  index: number
  io: UploadedPhotosIo
  onIndex: (i: number) => void
  onClose: () => void
  /** The job press; null when the caller has no job to open (a Job photos window opened inside the job, or on the Job Mode card). */
  onJob: ((row: UploadedPhotoRow) => void) | null
  /** The source's door; null when the row has none to offer. */
  onSource: ((row: UploadedPhotoRow) => void) | null
  /** Only this person's photos; null when the caller has no list to narrow (a photo opened from a note of the job's thread). */
  onPerson: ((name: string) => void) | null
  /** The title bar's words, when the caller's list is one job's (punch list #244): the caption alone, never the job again. */
  titleOf?: (row: UploadedPhotoRow) => string
  /** Edit the words on a job photo (punch list #244): offered on a `job` row when the caller allows it. */
  onEditWords?: ((row: UploadedPhotoRow) => void) | null
  /** Share this photo (punch list #501, step 4): offered when the caller can hand this photo on, null when it cannot. */
  onShare?: ((row: UploadedPhotoRow) => void) | null
  /** The opened photo is a marked copy (punch list #497, PR 3): it says *marked* beside its words. */
  marked?: boolean
  /** See it as taken: opens the photo the copy was drawn on. Null when the caller cannot open that photo, and the chip stands alone. */
  onAsTaken?: (() => void) | null
}) {
  const row = rows[index]
  const [full, setFull] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    let made: string | null = null
    setFull(null)
    if (!row) return
    io.full(row).then(
      (u) => {
        if (!live) {
          if (u && u.startsWith('blob:')) URL.revokeObjectURL(u)
          return
        }
        made = u
        setFull(u)
      },
      () => live && setFull(null),
    )
    return () => {
      live = false
      if (made && made.startsWith('blob:')) URL.revokeObjectURL(made)
    }
  }, [io, row])
  if (!row) return null

  const where = whereWords(row)
  const tone = where.tone === 'filed' ? 'var(--text-green-800)' : where.tone === 'held' ? 'var(--text-amber-800)' : 'var(--text-muted)'
  const takenMs = Date.parse(row.taken_at)
  const taken = [sourceWords(row), whoWords(row), Number.isFinite(takenMs) ? `${formatDenverCalendarDayWithYear(takenMs)} · ${timeWords(row.taken_at)}` : ''].filter(Boolean).join(' · ')
  const person = row.source === 'message' ? '' : firstName(row.by_name)

  const footer = (
    <div style={{ ...S.footerRow, flexWrap: 'wrap', justifyContent: 'flex-start' }}>
      {row.drive_file_id ? (
        <button type="button" style={S.hereBtn} onClick={() => openInExternalBrowser(driveFileUrl(row.drive_file_id!))}>
          Open in Drive
        </button>
      ) : null}
      {/* Where the phone was when the photo was taken (punch list #413): only a job photo and a report photo keep one. */}
      <PhotoTakenHere source={row.source} id={row.id} />
      {onSource ? (
        <button type="button" style={S.secondaryBtn} onClick={() => onSource(row)}>
          {sourceDoorWords(row)}
        </button>
      ) : null}
      {row.job_id && onJob && !(onSource && sourceDoorOpensJob(row)) ? (
        <button type="button" style={S.secondaryBtn} onClick={() => onJob(row)}>
          Open the job
        </button>
      ) : null}
      {marked && onAsTaken ? (
        <button type="button" style={S.secondaryBtn} onClick={onAsTaken} data-uploaded-photo-as-taken="">
          {MARK_WORDS.asTaken}
        </button>
      ) : null}
      {onShare ? (
        <button type="button" style={S.secondaryBtn} onClick={() => onShare(row)}>
          {JOB_PHOTO_PICK_WORDS.shareOne}
        </button>
      ) : null}
      {onEditWords && row.source === 'job' ? (
        <button type="button" style={S.secondaryBtn} onClick={() => onEditWords(row)}>
          Edit the words
        </button>
      ) : null}
      {person && onPerson ? (
        <button type="button" style={S.secondaryBtn} onClick={() => onPerson(row.by_name)}>
          Only {person}’s photos
        </button>
      ) : null}
      <button type="button" style={{ ...S.secondaryBtn, marginLeft: 'auto' }} onClick={onClose}>
        Close
      </button>
    </div>
  )

  return (
    <ResponsiveModalShell title={titleOf ? titleOf(row) : viewerTitle(row)} onRequestClose={onClose} footer={footer} maxWidthDesktop={900} fullScreenKey="uploaded-photos">
      <div data-uploaded-photo-open={row.id} style={{ display: 'grid', gap: '0.75rem' }}>
        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'space-between', alignItems: 'center' }}>
          <button type="button" style={{ ...S.secondaryBtn, minHeight: 40, ...(index <= 0 ? S.disabled : {}) }} disabled={index <= 0} onClick={() => onIndex(index - 1)}>
            ‹ Previous
          </button>
          <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
            {index + 1} of {rows.length}
          </span>
          <button type="button" style={{ ...S.secondaryBtn, minHeight: 40, ...(index >= rows.length - 1 ? S.disabled : {}) }} disabled={index >= rows.length - 1} onClick={() => onIndex(index + 1)}>
            Next ›
          </button>
        </div>
        <div style={{ display: 'grid', gap: '0.5rem', justifyItems: 'center' }}>
          {full ? (
            <img src={full} alt={captionWords(row)} style={{ maxWidth: '100%', maxHeight: '60vh', borderRadius: 8, border: '1px solid var(--border)' }} />
          ) : (
            <p style={{ ...S.muted, margin: '1rem 0' }}>{where.tone === 'held' && !row.storage_path && !row.drive_file_id ? 'There is no copy of this photo to show.' : 'Reading the photo…'}</p>
          )}
        </div>
        <ul style={facts}>
          <li>
            <span style={k}>Photo</span>
            <span style={v}>{[captionWords(row), sizeWords(row)].filter(Boolean).join(' · ')}</span>
            {marked ? (
              <span style={markedChip} data-uploaded-photo-marked="">
                {MARK_WORDS.marked}
              </span>
            ) : null}
          </li>
          <li>
            <span style={k}>{row.source === 'task' ? 'Card' : row.source === 'bid' ? 'Bid' : 'Job'}</span>
            <span style={v}>{aboutWords(row)}</span>
          </li>
          <li>
            <span style={k}>Taken</span>
            <span style={v}>{taken}</span>
          </li>
          <li>
            <span style={k}>Where</span>
            <span style={{ color: tone, fontWeight: 600 }}>{where.text}</span>
            {where.sub ? <span style={{ display: 'block', color: 'var(--text-muted)', fontSize: '0.8125rem' }}>{where.sub}</span> : null}
          </li>
          {/* One sentence of when and where, and where those facts came from (punch list #496): only a job photo and a report photo keep them. */}
          <PhotoProofLine source={row.source} id={row.id} jobId={row.job_id} takenAt={row.taken_at} byName={row.by_name} labelStyle={k} />
        </ul>
      </div>
    </ResponsiveModalShell>
  )
}

export default UploadedPhotoViewer
