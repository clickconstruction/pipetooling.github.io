/**
 * Documents → Photos (punch list #232, v2.6270): every photo uploaded to the app, newest first, across every job the
 * reader may see. A search box and chips for source, storage and time are asked of the server;
 * the rows group by day, each with its thumbnail, its caption, its job and customer, its source and person and time,
 * and the Drive line in the row's own words with the press that goes with it. A thumbnail opens the viewer; the
 * job's name opens the job window; the source chip opens the report's card, the Tally's On site tab on that box, the
 * Messages thread, or Checklist → Today for a task card's shot (punch list #273, v2.6635), whose second line reads
 * where the card stood instead of a job. The rules are `lib/photos/uploadedPhotos.ts`; the reads `uploadedPhotosIo.ts`.
 *
 * A marked copy of a job photo says *marked* on its row and when opened, and the opened copy offers **See it as
 * taken** (punch list #497, PR 3). The ties are read by the rows shown (`lib/photos/markedOnPage.ts`). The photo as
 * taken is walked to when it is among those rows, and is read by its id and opened by itself when it is not.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { AddressSortControl, AddressSortSentence } from './DocumentsAddressSort'
import { useAddressSort } from '../../hooks/useAddressSort'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import { addressBands } from '../../lib/addresses/byAddress'
import { photoRowThings } from '../../lib/documents/ledgerRowAddresses'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useJobDetailModal } from '../../contexts/JobDetailModalContext'
import { supabase } from '../../lib/supabase'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import { newestAsk } from '../../lib/newestAsk'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { EmptyState } from '../EmptyState'
import { documentsQuietButton } from '../jobs/jobDocumentsStyles'
import { boxOnSiteLink } from '../../lib/materials/boxSearch'
import { openInExternalBrowser } from '../../lib/openInExternalBrowser'
import { driveFileUrl } from '../../lib/photos/reportPhotos'
import { reportForViewFromJobLedgerRow, type ReportForJobLedgerRow } from '../../lib/reportForViewFromJobLedgerRow'
import ReportViewModal, { type ReportForView } from '../ReportViewModal'
import {
  PHOTOS_FOOT,
  PHOTOS_PAGE,
  TASK_CHECKLIST_PATH,
  WHERE_FILES_GO_PATH,
  aboutWords,
  bidBoardPath,
  captionWords,
  dayGroups,
  jobWindowPath,
  photosEmptyWords,
  photosNarrowed,
  sizeWords,
  sourceChips,
  sourceWords,
  threadPath,
  timeWords,
  whereChips,
  whereWords,
  whoWords,
  type SourcePick,
  type UploadedPhotoRow,
  type WherePick,
} from '../../lib/photos/uploadedPhotos'
import { supabaseUploadedPhotosIo, type UploadedPhotosIo, type UploadedPhotosRead } from '../../lib/photos/uploadedPhotosIo'
import { UploadedPhotoTile } from './UploadedPhotoTile'
import { UploadedPhotoViewer } from './UploadedPhotoViewer'
import { asTakenOnPage, isMarkedOnPage } from '../../lib/photos/markedOnPage'
import type { MarkedOnPageIo } from '../../lib/photos/jobPhotoNotesIo'
import { useMarkedOnPage } from '../../hooks/useMarkedOnPage'
import { PHOTO_FACTS_WORDS } from '../../lib/photos/photoFacts'
import { MARK_WORDS } from '../../lib/photos/photoMarks'

/** Above the job window (1010) and the viewer (1100), so a report's card opened from the viewer reads on top. */
const REPORT_Z_INDEX = 1150

/** `phone`: a Source or Where chip stands a fingertip tall, as the Sort presses under it do (finding 649: 28 px at 375). */
const chipStyle = (on: boolean, phone: boolean): CSSProperties => ({
  ...documentsQuietButton,
  borderRadius: 999,
  ...(on ? { background: 'var(--bg-blue-tint)', border: '1px solid #3b82f6', color: 'var(--text-blue-700)', fontWeight: 600 } : {}),
  ...(phone ? { minHeight: PHONE_PRESS_MIN_HEIGHT, boxSizing: 'border-box' as const } : null),
})
const chipLabel: CSSProperties = { fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-muted)', marginRight: '0.2rem' }
const dayHead: CSSProperties = { fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--text-muted)', padding: '0.6rem 0 0.15rem', borderBottom: '1px solid var(--border)', margin: 0 }
const rowStyle: CSSProperties = { display: 'grid', gridTemplateColumns: '72px minmax(0, 1fr) auto', gap: '0.75rem', alignItems: 'center', padding: '0.5rem 0.25rem', borderBottom: '1px solid var(--border)' }
const nameBtn: CSSProperties = { border: 'none', background: 'transparent', padding: 0, font: 'inherit', fontSize: '0.9375rem', fontWeight: 600, color: 'var(--text-link)', cursor: 'pointer', textAlign: 'left' }
const linkBtn: CSSProperties = { border: 'none', background: 'transparent', padding: 0, font: 'inherit', color: 'var(--text-link)', cursor: 'pointer', textAlign: 'left' }
const srcChip: CSSProperties = { display: 'inline-flex', alignItems: 'center', padding: '0 0.45rem', borderRadius: 999, fontSize: '0.72rem', fontWeight: 600, border: '1px solid var(--border-strong)', color: 'var(--text-700)', background: 'var(--surface)', lineHeight: '18px', cursor: 'pointer' }
const muted: CSSProperties = { fontSize: '0.8125rem', color: 'var(--text-muted)' }
// The chip of a marked copy, as its tile in the job's photos and the opened photo draw it.
const markedChip: CSSProperties = { display: 'inline-block', padding: '0.05rem 0.45rem', borderRadius: 999, background: 'var(--bg-blue-tint)', color: 'var(--text-blue-700)', fontWeight: 700, fontSize: '0.72rem' }

/** A report's card from the job's own list, found by its id; null when the read refuses or the report is gone. */
async function loadReportForView(jobId: string, reportId: string): Promise<ReportForView | null> {
  const { data, error } = await supabase.rpc('list_reports_for_job_ledger', { p_job_id: jobId })
  if (error) return null
  const row = ((data ?? []) as ReportForJobLedgerRow[]).find((r) => r.id === reportId)
  return row ? reportForViewFromJobLedgerRow(row) : null
}

/** A photo's key in the list, for the sort by address. */
const photoRowId = (row: UploadedPhotoRow): string => row.id

export function DocumentsPhotosTab({
  io: givenIo,
  loadReport = loadReportForView,
  marks,
}: {
  io?: UploadedPhotosIo
  loadReport?: (jobId: string, reportId: string) => Promise<ReportForView | null>
  /** The reads behind the *marked* chip and **See it as taken** (punch list #497, PR 3). */
  marks?: MarkedOnPageIo
}) {
  const phone = useNarrowViewport640()
  const io = useMemo(() => givenIo ?? supabaseUploadedPhotosIo(), [givenIo])
  const { role } = useAuth()
  const navigate = useNavigate()
  const jobDetail = useJobDetailModal()
  const [source, setSource] = useState<SourcePick>('all')
  const [where, setWhere] = useState<WherePick>('everywhere')
  const [noTime, setNoTime] = useState(false)
  const [typed, setTyped] = useState('')
  const [asked, setAsked] = useState('')
  const [limit, setLimit] = useState(PHOTOS_PAGE)
  // A different filter must never display the previous list or count, even for the
  // first paint before the new request starts. Show more keeps the same filters.
  const filters = useMemo(() => ({ source, where, typed: asked, noTime }), [source, where, asked, noTime])
  const [result, setResult] = useState<{ filters: typeof filters; read: UploadedPhotosRead | null; failure: OfflineRecoveryLastError | null } | null>(null)
  const [reading, setReading] = useState(false)
  const [count, setCount] = useState<{ filters: typeof filters; value: number | null } | null>(null)
  const current = result?.filters === filters ? result : null
  const read = current?.read ?? null
  const failure = current?.failure ?? null
  const waiting = count?.filters === filters ? count.value : null
  const [open, setOpen] = useState<number | null>(null)
  const [report, setReport] = useState<ReportForView | null>(null)
  // A photo as taken that is not among the rows, opened by itself from its marked copy.
  const [asTaken, setAsTaken] = useState<UploadedPhotoRow | null>(null)

  // What was typed is asked for once the typing rests, so each key is not a read.
  useEffect(() => {
    const t = window.setTimeout(() => setAsked(typed), 300)
    return () => window.clearTimeout(t)
  }, [typed])

  // Every chip and every typed word asks again, and the reads do not come back in the order they left. Only the
  // newest ask is drawn: an older read's rows and its failure are both dropped (v2.8304).
  const asks = useRef(newestAsk()).current
  const load = useCallback(async () => {
    const stillNewest = asks.next()
    setReading(true)
    try {
      const next = await io.list({ ...filters, limit })
      if (!stillNewest()) return
      setResult({ filters, read: next, failure: null })
    } catch (e) {
      if (!stillNewest()) return
      setResult({ filters, read: null, failure: recoveryFailureFromError(e, 'The photos did not read.') })
    } finally {
      if (stillNewest()) setReading(false)
    }
  }, [asks, io, filters, limit])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!read) return
    let live = true
    void io.waiting(filters).then((value) => {
      if (live) setCount({ filters, value })
    })
    return () => {
      live = false
    }
  }, [io, filters, read])

  const rows = useMemo(() => read?.rows ?? [], [read])
  // The marked copies among the rows shown, each with the photo it was drawn on, and those photos that are not
  // among the rows, read by id (punch list #497, PR 3).
  const { takenOf, offPage } = useMarkedOnPage(rows, marks)
  // Sort by address (punch list #456, step 8): a photo is at its job's or its bid's address.
  const addressSort = useAddressSort({ rows, thingsOf: photoRowThings, idOf: photoRowId, noun: 'photo' })
  const groups = useMemo(() => (addressSort.groups ? addressBands(addressSort.groups).map((b) => ({ ymd: b.key, label: b.label, rows: b.rows })) : dayGroups(rows, todayYmdInAppTz())), [addressSort.groups, rows])
  // From an opened marked copy, the photo it was drawn on: where **See it as taken** goes.
  const takenDoor = useMemo(() => (open == null ? null : asTakenOnPage({ rows, open: rows[open], takenOf, offPage })), [open, rows, takenOf, offPage])
  const narrowed = photosNarrowed(filters)
  const empty = photosEmptyWords(narrowed)
  const chips = sourceChips(role)

  const openJob = useCallback(
    (row: UploadedPhotoRow) => {
      if (!row.job_id) return
      setOpen(null)
      setAsTaken(null)
      if (jobDetail) jobDetail.openJobDetail({ jobId: row.job_id })
      else navigate(jobWindowPath(row.job_id))
    },
    [jobDetail, navigate],
  )

  const sourceDoor = useCallback(
    (row: UploadedPhotoRow): (() => void) | null => {
      if (row.source === 'report' && row.job_id && row.report_id) {
        const jobId = row.job_id
        const reportId = row.report_id
        return () => {
          void loadReport(jobId, reportId).then((r) => setReport(r))
        }
      }
      if (row.source === 'box' && row.job_id && row.container_id) {
        const to = boxOnSiteLink(row.job_id, row.container_id)
        return () => navigate(to)
      }
      if ((row.source === 'checklist' || row.source === 'job') && row.job_id) return () => openJob(row)
      if (row.source === 'task') return () => navigate(TASK_CHECKLIST_PATH)
      if (row.source === 'bid' && row.bid_id) {
        const to = bidBoardPath(row.bid_id)
        return () => navigate(to)
      }
      if (row.source === 'message') {
        const to = threadPath(row)
        return to ? () => navigate(to) : null
      }
      return null
    },
    [loadReport, navigate, openJob],
  )

  const wherePress = (row: UploadedPhotoRow) => {
    const w = whereWords(row)
    if (w.press === 'drive' && row.drive_file_id) {
      return (
        <button type="button" style={linkBtn} onClick={() => openInExternalBrowser(driveFileUrl(row.drive_file_id!))}>
          Open ↗
        </button>
      )
    }
    if (w.press === 'folders' && row.job_id) {
      return (
        <button type="button" style={linkBtn} onClick={() => openJob(row)} title="The job window’s Documents tab makes the folders">
          Make the job’s Drive folders
        </button>
      )
    }
    if (w.press === 'thread') {
      const to = threadPath(row)
      return to ? (
        <Link to={to} style={{ color: 'var(--text-link)' }}>
          the thread
        </Link>
      ) : null
    }
    if (w.press === 'tasks-folder') {
      return (
        <Link to={WHERE_FILES_GO_PATH} style={{ color: 'var(--text-link)' }}>
          Set the Tasks folder
        </Link>
      )
    }
    return null
  }

  return (
    <section aria-label="Photos" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
      <input
        type="search"
        value={typed}
        onChange={(ev) => {
          setTyped(ev.target.value)
          setLimit(PHOTOS_PAGE)
        }}
        placeholder="Find a photo: a job, a customer, a person, a stage"
        aria-label="Find a photo"
        style={{ width: '100%', padding: '0.5rem 0.7rem', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text-strong)', font: 'inherit', boxSizing: 'border-box' }}
      />
      <div role="group" aria-label="Source" style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={chipLabel}>Source</span>
        {chips.map((c) => (
          <button
            key={c.key}
            type="button"
            aria-pressed={source === c.key}
            onClick={() => {
              setSource(c.key)
              setLimit(PHOTOS_PAGE)
            }}
            style={chipStyle(source === c.key, phone)}
          >
            {c.label}
          </button>
        ))}
      </div>
      <div role="group" aria-label="Where" style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={chipLabel}>Where</span>
        {whereChips(waiting).map((c) => (
          <button
            key={c.key}
            type="button"
            aria-pressed={where === c.key}
            onClick={() => {
              setWhere(c.key)
              setLimit(PHOTOS_PAGE)
            }}
            style={{ ...chipStyle(where === c.key, phone), ...(c.key === 'waiting' && where !== 'waiting' && (waiting ?? 0) > 0 ? { color: 'var(--text-amber-800)', borderColor: 'var(--text-amber-800)', background: 'var(--bg-amber-100)' } : {}) }}
          >
            {c.label}
          </button>
        ))}
      </div>
      <div role="group" aria-label="Time" style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={chipLabel}>Time</span>
        <button
          type="button"
          aria-pressed={noTime}
          onClick={() => {
            setNoTime(!noTime)
            setLimit(PHOTOS_PAGE)
          }}
          style={chipStyle(noTime, phone)}
        >
          {PHOTO_FACTS_WORDS.filterNoTime}
        </button>
        {narrowed || typed ? (
          <button
            type="button"
            onClick={() => {
              setNoTime(false)
              setSource('all')
              setWhere('everywhere')
              setTyped('')
              setAsked('')
              setLimit(PHOTOS_PAGE)
            }}
            style={chipStyle(false, phone)}
          >
            Clear filters
          </button>
        ) : null}
      </div>
      <AddressSortControl on={addressSort.on} onChange={addressSort.setOn} />
      <AddressSortSentence text={addressSort.sentence} failure={addressSort.failure} />

      {failure ? <OfflineRetryPanel failure={failure} onRetry={load} surface="documents-photos" idempotent busy={reading} /> : null}
      {read == null && !failure ? (
        <p style={{ ...muted, margin: 0 }}>Loading…</p>
      ) : read && rows.length === 0 ? (
        <div data-testid="documents-photos-empty">
          <EmptyState main={empty.main} tail={empty.tail} compact />
        </div>
      ) : read ? (
        <>
          {groups.map((g) => (
            <div key={g.ymd || 'none'}>
              <h3 style={dayHead}>{g.label}</h3>
              {g.rows.map((row) => {
                const w = whereWords(row)
                const tone = w.tone === 'filed' ? 'var(--text-green-800)' : w.tone === 'held' ? 'var(--text-amber-800)' : 'var(--text-muted)'
                const index = rows.indexOf(row)
                const door = sourceDoor(row)
                return (
                  <div key={`${row.source}-${row.id}`} data-testid="documents-photos-row" style={rowStyle}>
                    <button type="button" aria-label={`Open ${captionWords(row)}`} onClick={() => setOpen(index)} style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer' }}>
                      <UploadedPhotoTile row={row} io={io} />
                    </button>
                    <div style={{ minWidth: 0, display: 'grid', gap: '0.1rem' }}>
                      <button type="button" style={nameBtn} onClick={() => setOpen(index)}>
                        {captionWords(row)}
                      </button>
                      <div style={{ fontSize: '0.8125rem', color: 'var(--text-700)' }}>
                        {row.job_id ? (
                          <button type="button" style={{ ...linkBtn, fontSize: '0.8125rem', color: 'var(--text-700)', textDecoration: 'underline', textDecorationColor: 'var(--border-strong)' }} onClick={() => openJob(row)}>
                            {aboutWords(row)}
                          </button>
                        ) : (
                          aboutWords(row)
                        )}
                      </div>
                      <div style={{ ...muted, display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap' }}>
                        {door ? (
                          <button type="button" style={srcChip} onClick={door} title="Open what the photo came with">
                            {sourceWords(row)}
                          </button>
                        ) : (
                          <span style={{ ...srcChip, cursor: 'default' }}>{sourceWords(row)}</span>
                        )}
                        {isMarkedOnPage(row, takenOf) ? (
                          <span style={markedChip} data-documents-photo-marked="">
                            {MARK_WORDS.marked}
                          </span>
                        ) : null}
                        <span>{[whoWords(row), timeWords(row.taken_at), sizeWords(row)].filter(Boolean).join(' · ')}</span>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', fontSize: '0.8125rem', display: 'grid', gap: '0.1rem', justifyItems: 'end' }}>
                      <span style={{ color: tone, fontWeight: 600 }}>
                        {w.text}
                        {w.press === 'drive' ? <> · {wherePress(row)}</> : null}
                      </span>
                      {w.sub ? (
                        <span style={{ ...muted, maxWidth: 280 }}>
                          {w.sub}
                          {w.press && w.press !== 'drive' ? <> · {wherePress(row)}</> : null}
                        </span>
                      ) : w.press && w.press !== 'drive' ? (
                        <span style={muted}>{wherePress(row)}</span>
                      ) : null}
                    </div>
                  </div>
                )
              })}
            </div>
          ))}
          {read.more ? (
            <div>
              <button type="button" style={documentsQuietButton} disabled={reading} onClick={() => setLimit((n) => n + PHOTOS_PAGE)}>
                {reading ? 'Reading…' : 'Show more'}
              </button>
            </div>
          ) : null}
          <p style={{ ...muted, margin: 0 }}>{PHOTOS_FOOT}</p>
        </>
      ) : null}

      {asTaken ? (
        // The photo as taken, read from off the page: it is no row of the list, so there is none to walk to.
        <UploadedPhotoViewer
          rows={[asTaken]}
          index={0}
          io={io}
          onIndex={() => {}}
          onClose={() => setAsTaken(null)}
          onJob={openJob}
          onSource={sourceDoor(asTaken)}
          onPerson={(name) => {
            setTyped(name)
            setAsTaken(null)
          }}
        />
      ) : open != null && rows[open] ? (
        <UploadedPhotoViewer
          rows={rows}
          index={open}
          io={io}
          onIndex={setOpen}
          onClose={() => setOpen(null)}
          onJob={openJob}
          onSource={sourceDoor(rows[open]!)}
          onPerson={(name) => {
            setTyped(name)
            setOpen(null)
          }}
          marked={isMarkedOnPage(rows[open], takenOf)}
          onAsTaken={
            takenDoor == null
              ? null
              : () => {
                  if (takenDoor.kind === 'onPage') {
                    setOpen(takenDoor.index)
                    return
                  }
                  // The photo is not among the rows shown. It opens by itself, and a search that hid it is cleared
                  // behind it, as the Job photos window clears its own.
                  setAsTaken(takenDoor.row)
                  setOpen(null)
                  if (typed !== '') {
                    setTyped('')
                    setLimit(PHOTOS_PAGE)
                  }
                }
          }
        />
      ) : null}
      <ReportViewModal open={report != null} report={report} onClose={() => setReport(null)} viewerRole={role} zIndex={REPORT_Z_INDEX} />
    </section>
  )
}

export default DocumentsPhotosTab
