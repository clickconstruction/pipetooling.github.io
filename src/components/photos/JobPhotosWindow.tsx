/**
 * The Job photos window (punch list #244, PR 3): one window with two faces, four doors into it (the Pipeline row's
 * camera icon, the phone card's ⋯ sheet, and from PR 4 the Job Mode card's Photos line and the job window's Photos
 * section). It opens on what is there: the job's photos by day, newest first, the words under each, a search box and
 * the source chips when the job's photos came through more than one door; **Add a photo** is the first tile. A chosen
 * photo (several at a desk; the camera on a phone for the field roles) is a tile at the top in the report form's
 * shape with the one thing the report form does not ask under it, *What does this show?*, and the stage chips; the
 * press reads *Add 2 photos to the job* and writes the words, the stage and `added_at` on each row. A tile opens the
 * Documents page's viewer with the words as its title and *Edit the words* for the taker and the office.
 *
 * Drive is the list and our rows are the words: the grid reads the view's rows for the job (every source) and lays
 * them over the job's Drive photo folders as the job window's strip reads them (`job-photos` → list), so a file put
 * in the folder by hand shows too, read by its file name. A read that fails draws `OfflineRetryPanel` with the
 * reason; an empty job names the press. The rules are `lib/photos/jobPhotoNotes.ts`.
 *
 * A job won from a bid lists the bid's photos too, each marked *From the bid* (punch list #306, PR 9): the view's rows
 * for the job's bid, read under the bid's own gate, so a reader who cannot read the bid sees the job's photos alone.
 * A bid's photo is looked at here and changed on the bid (`lib/photos/jobPhotosFromBid.ts`).
 *
 * **Select** turns ticks on in the grid (punch list #501, step 4): a press on a tile picks it, and the window's foot
 * becomes the bar with the share press and the link press of the kept line, on the picked photos. A picked photo's
 * picture is read as its tick lands, so the share press hands over files already in hand. An open photo's
 * **Share this photo** turns the ticks on with that photo picked. The rules are `lib/photos/jobPhotoPick.ts`.
 *
 * The office team has a third press under the link press, on the kept line and on the bar alike (punch list #501,
 * step 6a): **Send 2 photos to a contact…** opens Messages' send window to the job's customer
 * (`JobPhotosSendPress` over `lib/photos/jobPhotoSend.ts`). Nobody else is offered it.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import ResponsiveModalShell from '../ResponsiveModalShell'
import * as S from '../jobMode/sheetStyles'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { EmptyState } from '../EmptyState'
import { CameraGlyph } from '../materials/PhotoPress'
import { UploadedPhotoTile } from '../documents/UploadedPhotoTile'
import { UploadedPhotoViewer } from '../documents/UploadedPhotoViewer'
import { useAuth } from '../../hooks/useAuth'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { useJobLineProgress } from '../../hooks/useJobLineProgress'
import { useShotTiles, type ShotStage } from '../../hooks/useShotTiles'
import { useToastContext } from '../../contexts/ToastContext'
import { canLeaveJobFieldReport } from '../../lib/canLeaveJobFieldReport'
import { driveFolderIdFromUrl } from '../../lib/jobs/jobDriveFolders'
import { jobShortLabel } from '../../lib/plans/planSets'
import { emptyWords, emptyWordsWithPress } from '../../lib/emptyWords'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { formatErrorMessage } from '../../utils/errorHandling'
import { openInExternalBrowser } from '../../lib/openInExternalBrowser'
import { PHOTO_FACTS_WORDS, photoHasNoTimeOfItsOwn } from '../../lib/photos/photoFacts'
import type { JobPhotosRead } from '../../lib/photos/jobPhotos'
import { captionWords, dayGroups, jobWindowPath, threadPath, timeWords, type SourcePick, type UploadedPhotoRow } from '../../lib/photos/uploadedPhotos'
import { pressThroughOutbox } from '../../lib/offline/pressThroughOutbox'
import { KeepSpotPress } from '../paintedMap/KeepSpotPress'
import { supabaseJobPhotosWindowIo, type JobPhotosWindowIo } from '../../lib/photos/jobPhotoNotesIo'
import {
  JOB_PHOTO_DESCRIPTION_MAX,
  JOB_PHOTO_WORDS,
  addPress,
  addWrites,
  addedWords,
  asTakenDoor,
  canEditJobPhotoWords,
  descriptionTrimmed,
  gridBySource,
  gridChips,
  gridFootWords,
  gridItems,
  gridNarrowed,
  gridSearch,
  gridTileName,
  gridTileWords,
  markedCopyOf,
  MARKED_TOLD_AT_ADD,
  newPhotosLine,
  offersWordsForTheRest,
  threadNotesOfAdd,
  tilesAsTaken,
  type JobPhotoGridItem,
} from '../../lib/photos/jobPhotoNotes'
import { MARK_WORDS } from '../../lib/photos/photoMarks'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { PhotoMarkSheet } from './PhotoMarkSheet'
import { withBidRows } from '../../lib/photos/jobPhotosFromBid'
import { browserJobPhotoShareIo, type JobPhotoShareIo } from '../../lib/photos/jobPhotoShareIo'
import { shareFileName, sharedThreadLine } from '../../lib/photos/jobPhotoShare'
import { JobPhotosAddedLine, type AddedShotFile } from './JobPhotosAddedLine'
import { JobPhotosLinkPress, type JobPhotoSite } from './JobPhotosLinkPress'
import { JobPhotosSendPress } from './JobPhotosSendPress'
import { JobPhotosSharedList } from './JobPhotosSharedList'
import { browserJobPhotoLinkIo, type JobPhotoLinkIo } from '../../lib/photos/jobPhotoLinkIo'
import { linkCutThreadLine, linkThreadLine } from '../../lib/photos/jobPhotoLink'
import type { JobPhotoSendIo } from '../../lib/photos/jobPhotoSendIo'
import type { ReplyIo } from '../../lib/messages/replyIo'
import { JOB_PHOTO_PICK_WORDS, PICK_FULL_WORDS, pickHead, pickHold, pickHoldWords, pickHolds, pickReadWords, pickStanding, pickTileLabel, pickToggle, pickedShots } from '../../lib/photos/jobPhotoPick'

export interface JobPhotosWindowJob {
  id: string
  hcp_number?: string | null
  click_number?: string | null
  job_name?: string | null
  job_address?: string | null
  google_drive_link?: string | null
  job_pictures_link?: string | null
}

export type { JobPhotosWindowIo } from '../../lib/photos/jobPhotoNotesIo'

const TILE = 104
const sub: CSSProperties = { margin: 0, fontSize: '0.875rem', color: 'var(--text-muted)' }
const search: CSSProperties = { width: '100%', minHeight: 44, padding: '0.5rem 0.75rem', borderRadius: 8, border: '1px solid var(--border-strong)', fontSize: '0.9375rem', boxSizing: 'border-box', background: 'var(--surface)', color: 'var(--text-base)' }
const chipRow: CSSProperties = { display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }
const chip: CSSProperties = { minHeight: 36, padding: '0 0.8rem', borderRadius: 999, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-700)', fontWeight: 600, fontSize: '0.8125rem', cursor: 'pointer', fontFamily: 'inherit' }
const chipOn: CSSProperties = { ...chip, border: '2px solid #2563eb', background: 'var(--bg-blue-tint)', color: 'var(--text-blue-700)' }
const dayLabel: CSSProperties = { margin: '0.25rem 0 0', fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--text-muted)' }
const grid: CSSProperties = { display: 'grid', gridTemplateColumns: `repeat(auto-fill, ${TILE}px)`, gap: '0.75rem 0.6rem' }
const tileBtn: CSSProperties = { display: 'grid', gap: 4, width: TILE, padding: 0, border: 'none', background: 'none', textAlign: 'left', cursor: 'pointer', font: 'inherit', color: 'var(--text-700)' }
const tileWordsStyle: CSSProperties = { fontSize: '0.75rem', lineHeight: 1.3, color: 'var(--text-strong)', fontWeight: 600, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }
const tileNone: CSSProperties = { ...tileWordsStyle, color: 'var(--text-muted)', fontWeight: 400, fontStyle: 'italic' }
// On a marked copy's tile (punch list #497, finding 1104), on a line of its own so long words never clip it. The chip of a marked photo's note.
const tileMarked: CSSProperties = { justifySelf: 'start', padding: '0.05rem 0.45rem', borderRadius: 999, background: 'var(--bg-blue-tint)', color: 'var(--text-blue-700)', fontWeight: 700, fontSize: '0.7rem' }
const tileWho: CSSProperties = { fontSize: '0.7rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
const addTile: CSSProperties = { width: TILE, height: TILE, borderRadius: 8, border: '2px dashed var(--border-strong)', background: 'var(--bg-subtle)', color: 'var(--text-link)', display: 'grid', placeItems: 'center', alignContent: 'center', gap: 4, fontSize: '0.8125rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', textAlign: 'center' }
const foot: CSSProperties = { margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }
const shotCard: CSSProperties = { display: 'grid', gridTemplateColumns: '112px 1fr', gap: '0.75rem', alignItems: 'start', padding: '0.75rem', border: '1px solid var(--border)', borderRadius: 10, background: 'var(--bg-subtle)' }
const shotCardPhone: CSSProperties = { ...shotCard, gridTemplateColumns: '1fr' }
const shotImg: CSSProperties = { width: 112, height: 112, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--border)', display: 'block', background: 'var(--bg-muted)' }
const shotImgPhone: CSSProperties = { ...shotImg, width: '100%', height: 180 }
const meta: CSSProperties = { fontSize: '0.72rem', lineHeight: 1.3, color: 'var(--text-muted)', marginTop: 4 }
/** **Mark it** (punch list #497), beside Keep this spot on the job: the same press, as wide as its words. */
const markPress: CSSProperties = { minHeight: 48, padding: '0 0.9rem', borderRadius: 10, border: '1.5px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-strong)', fontFamily: 'inherit', fontWeight: 700, fontSize: '0.9375rem', cursor: 'pointer', whiteSpace: 'nowrap' }
const markPressDead: CSSProperties = { ...markPress, border: '1.5px solid var(--border)', background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'default' }
const markedChip: CSSProperties = { display: 'inline-block', padding: '0.05rem 0.45rem', borderRadius: 999, background: 'var(--bg-blue-tint)', color: 'var(--text-blue-700)', fontWeight: 700 }
const quiet: CSSProperties = { padding: 0, border: 'none', background: 'transparent', color: 'var(--text-link)', cursor: 'pointer', font: 'inherit', fontSize: '0.78rem', fontWeight: 600, minHeight: 32, textAlign: 'left' }
const label: CSSProperties = { margin: 0, fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-strong)' }
const box: CSSProperties = { width: '100%', minHeight: 56, padding: '0.5rem 0.65rem', borderRadius: 6, border: '1px solid var(--border-strong)', fontSize: '0.9375rem', fontFamily: 'inherit', boxSizing: 'border-box', resize: 'vertical', background: 'var(--surface)', color: 'var(--text-base)' }
const ask: CSSProperties = { padding: '0.6rem 0.7rem', borderRadius: 10, background: 'var(--bg-blue-tint)', border: '1px solid var(--border-blue)', display: 'grid', gap: 6 }
const stageChip: CSSProperties = { minHeight: 48, padding: '0 0.9rem', borderRadius: 10, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-700)', fontWeight: 700, fontSize: '0.9375rem', cursor: 'pointer', fontFamily: 'inherit' }
const stageChipOn: CSSProperties = { ...stageChip, border: '2px solid #2563eb', background: 'var(--surface)', color: 'var(--text-blue-700)' }
const deadPress: CSSProperties = { ...S.hereBtn, background: 'var(--bg-200)', color: 'var(--text-muted)', cursor: 'not-allowed' }
/** While the ticks are on (#501, step 4): a tile that takes none, the frame that holds a tick, and the tick itself. */
const tileHeld: CSSProperties = { ...tileBtn, opacity: 0.4, cursor: 'not-allowed' }
const tileFrame: CSSProperties = { position: 'relative', display: 'block', width: TILE, borderRadius: 8 }
const tileFramePicked: CSSProperties = { ...tileFrame, outline: '3px solid #2563eb', outlineOffset: 1 }
const tickOff: CSSProperties = { position: 'absolute', top: 6, left: 6, width: 24, height: 24, borderRadius: 999, boxSizing: 'border-box', border: '2px solid var(--border-strong)', background: 'var(--surface)', display: 'grid', placeItems: 'center', fontSize: '0.875rem', fontWeight: 700, lineHeight: 1 }
const tickOn: CSSProperties = { ...tickOff, border: '2px solid white', background: '#2563eb', color: 'white' }
const findRow: CSSProperties = { display: 'flex', gap: '0.5rem', alignItems: 'center' }
const selectBtn: CSSProperties = { ...chip, minHeight: 44, flex: 'none' }
const selectBtnOn: CSSProperties = { ...chipOn, minHeight: 44, flex: 'none' }
const holdLine: CSSProperties = { margin: 0, fontSize: '0.8125rem', color: 'var(--text-amber-800)' }

export function JobPhotosWindow({ job, onClose, onOpenJob, onChanged, io: ioProp, shareIo = browserJobPhotoShareIo, linkIo = browserJobPhotoLinkIo, sendIo, replyIo }: { job: JobPhotosWindowJob; onClose: () => void; onOpenJob?: () => void; /** An Add press landed photos on the job: a host that counts them reads again (finding 1071). */ onChanged?: () => void; io?: JobPhotosWindowIo; shareIo?: JobPhotoShareIo; linkIo?: JobPhotoLinkIo; /** For a smoke: the reads and the sends of the office's send press (step 6a). */ sendIo?: JobPhotoSendIo; replyIo?: ReplyIo }) {
  const io = useMemo(() => ioProp ?? supabaseJobPhotosWindowIo(), [ioProp])
  const navigate = useNavigate()
  const { showToast } = useToastContext()
  const { user, role, profileName } = useAuth()
  const authUserId = user?.id ?? null
  const phone = useNarrowViewport640()
  const cameraFirst = phone && canLeaveJobFieldReport(role)
  // A door without the job's row (the Job Mode card, PR 4) hands no links: the window reads them once.
  const linksKnown = job.google_drive_link !== undefined || job.job_pictures_link !== undefined
  const [readLinks, setReadLinks] = useState<{ drive: string | null; pictures: string | null } | null>(null)
  useEffect(() => {
    if (linksKnown) return
    let live = true
    setReadLinks(null)
    io.links(job.id).then(
      (l) => live && setReadLinks({ drive: l?.google_drive_link ?? null, pictures: l?.job_pictures_link ?? null }),
      () => live && setReadLinks({ drive: null, pictures: null }),
    )
    return () => {
      live = false
    }
  }, [io, job.id, linksKnown])
  const picturesLink = linksKnown ? job.job_pictures_link : readLinks?.pictures
  const driveLink = linksKnown ? job.google_drive_link : readLinks?.drive
  const linksSettled = linksKnown || readLinks != null
  const hasFolder = Boolean(driveFolderIdFromUrl(picturesLink) || driveFolderIdFromUrl(driveLink))
  const lineProgress = useJobLineProgress(job.id, true)
  const stages: ShotStage[] = useMemo(() => (lineProgress.lines ?? []).filter((r) => !r.drawPaid).map((r) => ({ fixtureId: r.fixtureId, name: r.name })), [lineProgress.lines])
  const host = useShotTiles({ open: true, jobId: job.id, authUserId, byName: profileName?.trim() || '', cameraFirst, io: io.shots, jobHasFolder: hasFolder })

  const [rows, setRows] = useState<UploadedPhotoRow[] | null>(null)
  // The job photos that are marked copies, each with the photo it was drawn on (punch list #497, finding 1104 and PR 3), read beside the rows.
  const [markedOf, setMarkedOf] = useState<ReadonlyMap<string, string> | null>(null)
  const [drive, setDrive] = useState<JobPhotosRead | null>(null)
  const [failure, setFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [tick, setTick] = useState(0)
  const [typed, setTyped] = useState('')
  const [source, setSource] = useState<SourcePick>('all')
  const [open, setOpen] = useState<number | null>(null)
  const [adding, setAdding] = useState(false)
  // Draw on a photo (punch list #497): the tile whose photo is on the drawing screen, and the tiles shown as taken.
  const [marking, setMarking] = useState<string | null>(null)
  const [shownAsTaken, setShownAsTaken] = useState<ReadonlySet<string>>(() => new Set())
  const [editing, setEditing] = useState<{ row: UploadedPhotoRow; words: string; saving: boolean; why: string | null } | null>(null)
  // The photos the last add press landed, with their pictures in hand for the Share press (punch list #501).
  const [justAdded, setJustAdded] = useState<{ added: number; shots: AddedShotFile[] } | null>(null)
  // Bumped when a link is made, so *Shared from this job* reads again.
  const [linkTick, setLinkTick] = useState(0)
  // Whether anything may leave this job's site (#439), read once the kept line shows. Until it is read, and when the
  // read fails, neither the share press nor the link press is offered.
  const [site, setSite] = useState<JobPhotoSite>('reading')
  // The ticks (#501, step 4): whether they are on, the photos picked in the order picked, whether the last tick was
  // refused for room, and each picked photo's picture once it is read (null when it did not read).
  const [selecting, setSelecting] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [pickFull, setPickFull] = useState(false)
  const [pickFiles, setPickFiles] = useState<Record<string, File | null>>({})
  const pickReading = useRef<Set<string>>(new Set())
  // The picks as the last press left them, so two quick presses each read the other's tick.
  const pickedNow = useRef<string[]>([])
  // The site is read for the kept line and for the bar of picked photos alike: both offer what leaves the job.
  const lineShown = justAdded != null || selecting
  useEffect(() => {
    if (!lineShown) return
    let live = true
    setSite('reading')
    linkIo.secret(job.id).then(
      (secret) => live && setSite(secret ? 'secret' : 'open'),
      () => live && setSite('unread'),
    )
    return () => {
      live = false
    }
  }, [lineShown, linkIo, job.id])

  useEffect(() => {
    if (!linksSettled) return
    let live = true
    setFailure(null)
    setRows(null)
    // The bid's photos are an extra: a read of them that fails leaves the job's own photos standing.
    const bidRows = io.bidRows ? io.bidRows(job.id).catch(() => []) : Promise.resolve([])
    // Which tiles are marked copies is an extra too: a read of them that fails draws the grid without the word.
    const noneMarked: ReadonlyMap<string, string> = new Map<string, string>()
    const marked = io.markedCopies ? io.markedCopies(job.id).catch(() => noneMarked) : Promise.resolve(noneMarked)
    Promise.all([io.rows(job.id), hasFolder ? io.drive.list(job.id).catch(() => null) : Promise.resolve(null), bidRows, marked]).then(
      ([r, d, b, m]) => {
        if (!live) return
        setRows(withBidRows(r, b))
        setDrive(d)
        setMarkedOf(m)
      },
      (e: unknown) => live && setFailure(recoveryFailureFromError(e, 'The photos did not read.')),
    )
    return () => {
      live = false
    }
  }, [io, job.id, hasFolder, linksSettled, tick])

  const items = useMemo(() => gridItems({ rows: rows ?? [], drive: drive?.photos ?? null, job, marked: markedOf }), [rows, drive, job, markedOf])
  const chips = useMemo(() => gridChips(items, role), [items, role])
  const bySource = useMemo(() => gridBySource(items, source), [items, source])
  const shown = useMemo(() => gridSearch(bySource, typed), [bySource, typed])
  const groups = useMemo(() => dayGroups(shown.map((it) => it.row), todayYmdInAppTz()), [shown])
  // From an opened marked copy, the photo it was drawn on (punch list #497, PR 3): where **See it as taken** goes.
  const takenDoor = useMemo(() => (open == null ? null : asTakenDoor({ shown, all: bySource, open: shown[open], takenOf: markedOf })), [open, shown, bySource, markedOf])
  const byId = useMemo(() => new Map(shown.map((it) => [it.row.id, it])), [shown])
  const narrowed = gridNarrowed({ typed, source })
  const press = addPress({ tiles: host.tiles, adding })
  const jobLabel = [jobShortLabel(job), (job.job_address ?? '').trim()].filter(Boolean).join(' · ')
  const markingTile = marking ? (host.tiles.find((t) => t.id === marking && !t.markedOf) ?? null) : null
  // What a shared photo is named by, outside the app: the job's name, never its address.
  const shareLabel = (job.job_name ?? '').trim() || jobShortLabel(job)

  // A pick stands while its photo is on the job's list and still takes a tick, whatever the search box shows.
  const standing = useMemo(() => (selecting ? pickStanding(picked, items) : []), [selecting, picked, items])
  const canPick = useMemo(() => pickHolds(items).pickable > 0, [items])
  // A picked photo's picture is read as its tick lands, so the share press has its file in hand before it is pressed.
  useEffect(() => {
    if (!selecting) return
    for (const id of standing) {
      if (id in pickFiles || pickReading.current.has(id)) continue
      const row = items.find((it) => it.row.id === id)?.row
      if (!row) continue
      pickReading.current.add(id)
      void (async () => {
        let file: File | null = null
        try {
          const url = await io.photos.full(row)
          if (url) {
            file = await shareIo.fileOf(url, 'photo.jpg')
            if (url.startsWith('blob:')) URL.revokeObjectURL(url)
          }
        } catch {
          file = null
        }
        pickReading.current.delete(id)
        setPickFiles((prev) => ({ ...prev, [id]: file }))
      })()
    }
  }, [selecting, standing, pickFiles, items, io, shareIo])
  const barShots: AddedShotFile[] = useMemo(() => {
    const shots = pickedShots(standing, items)
    return shots.map((s, i) => {
      const f = pickFiles[s.id]
      return { ...s, file: f ? new File([f], shareFileName(shareLabel, i, shots.length), { type: f.type || 'image/jpeg' }) : null }
    })
  }, [standing, items, pickFiles, shareLabel])

  function setPicks(next: string[]) {
    pickedNow.current = next
    setPicked(next)
  }
  function startPicking(first?: string) {
    setJustAdded(null)
    setPicks(first ? [first] : [])
    setPickFull(false)
    setSelecting(true)
  }
  function donePicking() {
    setSelecting(false)
    setPicks([])
    setPickFull(false)
    setPickFiles({})
  }
  function togglePick(id: string) {
    const next = pickToggle(pickStanding(pickedNow.current, items), id)
    setPicks(next.picked)
    setPickFull(next.full)
  }

  const close = useCallback(() => {
    if (host.tiles.length) host.drop()
    onClose()
  }, [host, onClose])

  async function add() {
    if (press.dead) return
    setAdding(true)
    try {
      // A shot kept on the phone with no signal (PR 5): the whole press goes through the outbox, and the replay sends
      // the kept shots first, then lands the words on every row, then writes the thread line.
      if (host.kept > 0) {
        if (!authUserId) {
          showToast('Sign in again to add the photos.', 'warning')
          return
        }
        const outcome = await pressThroughOutbox(
          { kind: 'job-photos', userId: authUserId, pressedAt: Date.now(), payload: { jobLedgerId: job.id, photos: host.queuedPhotos() }, about: jobLabel, door: jobWindowPath(job.id) },
          { forceQueue: true },
        )
        if (outcome.kind === 'queued') {
          host.markQueued()
          host.clear(host.tiles.map((t) => t.id))
          showToast(JOB_PHOTO_WORDS.queued, 'success')
        } else if (outcome.kind === 'landed') {
          host.clear(host.tiles.map((t) => t.id))
          setTick((t) => t + 1)
          onChanged?.()
        } else {
          showToast(outcome.kind === 'refused' ? outcome.message : formatErrorMessage(outcome.error, 'The photos did not add.'), 'warning')
        }
        return
      }
      const sent = host.tiles.filter((t) => t.status === 'sent')
      const writes = addWrites(sent)
      const out = await io.add(writes)
      const failed = new Set(out.failedIds)
      const landed = writes.filter((w) => !failed.has(w.id))
      // The pictures are read into files before the tiles are let go, since clearing them ends their object URLs and
      // the Share press must hand over files already in hand (#501).
      const tileOf = new Map(sent.map((t) => [t.id, t]))
      // A photo and its marked copy are one photo (punch list #497): counted once, and shared as the marked copy,
      // which is the picture that shows where.
      const landedPhotos = landed.filter((w) => !w.markedOf)
      const landedCopyOf = new Map(landed.filter((w) => w.markedOf).map((w) => [w.markedOf, tileOf.get(w.id)]))
      const shots: AddedShotFile[] = await Promise.all(
        landedPhotos.map(async (w, i) => {
          const t = landedCopyOf.get(w.id) ?? tileOf.get(w.id)
          return { id: t?.id ?? w.id, description: w.description, shrunk: t?.shrunk ?? false, file: t ? await shareIo.fileOf(t.previewUrl, shareFileName(shareLabel, i, landedPhotos.length)) : null }
        }),
      )
      host.clear(landed.map((w) => w.id))
      const photosAdded = landedPhotos.length
      const words = addedWords({ added: photosAdded, failed: out.failed })
      // The kept line says what was added, in the toast's own words; the toast is left for an add that missed some.
      if (photosAdded === 0 || words.tone !== 'success') showToast(words.text, words.tone)
      setJustAdded(photosAdded > 0 ? { added: photosAdded, shots } : null)
      if (out.added > 0) {
        setTick((t) => t + 1)
        onChanged?.()
        // The job's thread is told (call 5: a thread line, no push, no email), best-effort. A marked copy is a note of
        // its own under the copy's id, so the thread draws the picture on it (punch list #497, PR 2); the photos with
        // no drawing keep the one line.
        const told = threadNotesOfAdd(landed)
        if (authUserId) {
          void (async () => {
            for (const m of told.marked) await io.thread(job.id, authUserId, m.body, m.id)
            if (told.line) await io.thread(job.id, authUserId, told.line)
          })()
        }
      }
    } finally {
      setAdding(false)
    }
  }

  async function saveWords() {
    if (!editing || editing.saving) return
    setEditing({ ...editing, saving: true, why: null })
    try {
      const description = descriptionTrimmed(editing.words)
      await io.editWords(editing.row.id, { description, stageName: editing.row.stage_name || null })
      setRows((prev) => (prev ? prev.map((r) => (r.id === editing.row.id ? { ...r, caption: description || r.stage_name || JOB_PHOTO_WORDS.plainCaption } : r)) : prev))
      setEditing(null)
      showToast('The words are saved.', 'success')
    } catch (e) {
      setEditing((prev) => (prev ? { ...prev, saving: false, why: formatErrorMessage(e, 'The words did not save.') } : prev))
    }
  }

  /** A text's picture opens its thread; every other photo's one door is the job (`onJob` below), never a second here. */
  const openThread = (row: UploadedPhotoRow) => {
    const to = threadPath(row)
    if (!to) return
    setOpen(null)
    onClose()
    navigate(to)
  }

  /** A link was made, by the link press or by a text from the send press: the Shared list reads again, and the job's
   *  thread gets one line, best-effort. The link itself is never written there. */
  const linkMade = (carried: ReadonlyArray<{ description: string | null }>) => {
    setLinkTick((t) => t + 1)
    const line = linkThreadLine(carried)
    if (authUserId && line) void io.thread(job.id, authUserId, line)
  }

  const addTileWords = cameraFirst ? JOB_PHOTO_WORDS.take : JOB_PHOTO_WORDS.add
  const emptyMake = emptyWordsWithPress(emptyWords({ kind: 'make', noun: 'photos on this job', control: addTileWords }), { onPress: () => host.openCamera() })
  const folderUrl = drive?.folder.url ?? (hasFolder ? (picturesLink ?? driveLink ?? null) : null)
  const emptyFilter = emptyWordsWithPress(emptyWords({ kind: 'filter', noun: 'photos on this job', query: typed }), {
    onPress: () => {
      setTyped('')
      setSource('all')
    },
  })

  const pickBar = selecting ? (
    <JobPhotosAddedLine
      // A changed pick is a new set: what the last press said of the old one is let go.
      key={standing.join(' ')}
      added={standing.length}
      shots={barShots}
      jobLabel={shareLabel}
      io={shareIo}
      onShared={(way, went) => {
        const line = sharedThreadLine(way, went)
        if (authUserId && line) void io.thread(job.id, authUserId, line)
      }}
      onClose={donePicking}
      held={site !== 'open'}
      reasonFirst={site === 'secret' || site === 'unread'}
      picked={{
        head: pickHead(standing.length),
        notes: [...(pickFull ? [PICK_FULL_WORDS] : []), ...pickReadWords({ reading: standing.filter((id) => !(id in pickFiles)).length, notRead: standing.filter((id) => pickFiles[id] === null).length, link: site === 'open' && !!authUserId })],
        closeLabel: JOB_PHOTO_PICK_WORDS.done,
      }}
    >
      <JobPhotosLinkPress
        shots={barShots}
        jobId={job.id}
        jobLabel={shareLabel}
        userId={authUserId ?? null}
        site={site}
        io={linkIo}
        short
        onMade={linkMade}
      />
      <JobPhotosSendPress shots={barShots} jobId={job.id} jobLabel={shareLabel} userId={authUserId ?? null} role={role} site={site} linkIo={linkIo} io={sendIo} replyIo={replyIo} onMade={linkMade} />
    </JobPhotosAddedLine>
  ) : null

  const footer = pickBar ? (
    pickBar
  ) : host.tiles.length ? (
    <div style={{ ...S.footerRow, alignItems: 'center' }}>
      <button type="button" style={S.quietLink} onClick={() => host.openCamera()}>
        {cameraFirst ? JOB_PHOTO_WORDS.takeAnother : JOB_PHOTO_WORDS.another}
      </button>
      <span style={{ display: 'flex', gap: '0.5rem' }}>
        <button type="button" style={S.secondaryBtn} onClick={close}>
          {JOB_PHOTO_WORDS.cancel}
        </button>
        <button type="button" style={press.dead ? deadPress : S.hereBtn} disabled={press.dead} onClick={() => void add()} data-job-photos-add={press.dead ? 'dead' : 'live'}>
          {press.label}
        </button>
      </span>
    </div>
  ) : (
    <div style={{ ...S.footerRow, justifyContent: 'flex-end' }}>
      <button type="button" style={S.secondaryBtn} onClick={close}>
        Close
      </button>
    </div>
  )

  return (
    <ResponsiveModalShell title={JOB_PHOTO_WORDS.title} onRequestClose={close} footer={footer} maxWidthDesktop={720} fullScreenKey="job-photos">
      <div data-job-photos-window={job.id} style={{ display: 'grid', gap: '0.75rem' }}>
        <p style={sub}>{jobLabel}</p>
        <input {...host.inputProps} />

        {host.tiles.length ? (
          <section aria-label="New photos" style={{ display: 'grid', gap: '0.75rem' }}>
            <p style={{ ...sub, fontSize: '0.8125rem' }}>{newPhotosLine({ count: tilesAsTaken(host.tiles).length, longEdge: host.tiles[0]?.longEdge ?? 1600, jobHasFolder: host.jobHasFolder })}</p>
            {tilesAsTaken(host.tiles).map((t) => {
              // A photo's marked copy rides in its tile: the tile shows the copy, and the photo as taken is one press away.
              const copy = markedCopyOf(host.tiles, t.id)
              const asTaken = shownAsTaken.has(t.id)
              const canMark = t.status === 'sent' || t.status === 'kept'
              return (
              <div key={t.id} style={phone ? shotCardPhone : shotCard} data-shot-tile={t.status} data-shot-marked={copy ? copy.status : undefined}>
                <div>
                  <img src={copy && !asTaken ? copy.previewUrl : t.previewUrl} alt="" style={phone ? shotImgPhone : shotImg} />
                  {copy ? (
                    <div style={meta}>
                      <span style={markedChip}>{MARK_WORDS.marked}</span>{' '}
                      <button
                        type="button"
                        style={quiet}
                        onClick={() =>
                          setShownAsTaken((prev) => {
                            const next = new Set(prev)
                            if (!next.delete(t.id)) next.add(t.id)
                            return next
                          })
                        }
                      >
                        {asTaken ? MARK_WORDS.asMarked : MARK_WORDS.asTaken}
                      </button>
                      {copy.status === 'failed' ? (
                        <>
                          {' '}
                          <span style={{ color: 'var(--text-amber-800)', fontWeight: 600 }}>{copy.failWhy}</span>{' '}
                          <button type="button" style={quiet} onClick={() => host.retry(copy.id)}>
                            {JOB_PHOTO_WORDS.retry}
                          </button>
                        </>
                      ) : null}
                      {/* The press said tell the job: the tile says when (punch list #497, PR 2). */}
                      <span style={{ display: 'block' }} data-marked-told="">{MARKED_TOLD_AT_ADD}</span>
                    </div>
                  ) : null}
                  <div style={meta}>
                    {t.status === 'shrinking' ? (
                      <span>{JOB_PHOTO_WORDS.shrinking}</span>
                    ) : t.status === 'sending' ? (
                      <span style={{ color: 'var(--text-blue-700)', fontWeight: 600 }}>{JOB_PHOTO_WORDS.sending}</span>
                    ) : t.status === 'sent' ? (
                      <span style={{ color: 'var(--text-green-700)', fontWeight: 600 }}>{JOB_PHOTO_WORDS.sent}</span>
                    ) : t.status === 'kept' ? (
                      <span style={{ color: 'var(--text-amber-800)', fontWeight: 600 }}>{JOB_PHOTO_WORDS.kept}</span>
                    ) : (
                      <span style={{ color: 'var(--text-amber-800)', fontWeight: 600 }}>{t.failWhy}</span>
                    )}{' '}
                    {t.status === 'failed' ? (
                      <button type="button" style={quiet} onClick={() => host.retry(t.id)}>
                        {JOB_PHOTO_WORDS.retry}
                      </button>
                    ) : null}{' '}
                    <button type="button" style={quiet} onClick={() => host.remove(t.id)}>
                      {JOB_PHOTO_WORDS.remove}
                    </button>
                  </div>
                </div>
                <div style={{ display: 'grid', gap: '0.5rem', minWidth: 0 }}>
                  <label style={{ display: 'grid', gap: 4 }}>
                    <span style={label}>
                      {JOB_PHOTO_WORDS.what} <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>· {JOB_PHOTO_WORDS.optional}</span>
                    </span>
                    <textarea value={t.description} maxLength={JOB_PHOTO_DESCRIPTION_MAX} onChange={(e) => host.setDescription(t.id, e.target.value)} style={box} rows={2} data-shot-words={t.id} />
                  </label>
                  {/* One press keeps this photo's spot on the job (punch list #413). A plain photo skips it. */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '0.5rem', alignItems: 'start' }}>
                    <KeepSpotPress job={{ jobId: job.id, label: jobShortLabel(job), address: job.job_address ?? null }} previewUrl={t.previewUrl} takenAt={t.takenAt} waiting={t.status === 'shrinking'} />
                    {/* A finger draws on this photo (punch list #497). The photo as taken is kept beside the copy. */}
                    <button type="button" style={canMark ? markPress : markPressDead} disabled={!canMark} onClick={() => setMarking(t.id)} data-mark-it={t.id}>
                      {copy ? MARK_WORDS.markAgain : MARK_WORDS.markIt}
                    </button>
                  </div>
                  {offersWordsForTheRest(tilesAsTaken(host.tiles), t.id) ? (
                    <button type="button" style={quiet} onClick={() => host.useWordsForTheRest(t.id)}>
                      {JOB_PHOTO_WORDS.useForRest}
                    </button>
                  ) : null}
                  {stages.length >= 2 ? (
                    <div style={ask}>
                      <span style={{ fontSize: '0.8125rem', fontWeight: 600 }}>{JOB_PHOTO_WORDS.shows}</span>
                      <div style={chipRow}>
                        {stages.map((s) => (
                          <button key={s.fixtureId} type="button" style={t.fixtureId === s.fixtureId ? stageChipOn : stageChip} aria-pressed={t.fixtureId === s.fixtureId} onClick={() => host.putOnStage(t.id, t.fixtureId === s.fixtureId ? null : s)}>
                            {s.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
                {photoHasNoTimeOfItsOwn(t.takenAtFrom) ? (
                  <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
                    <p role="status" style={{ ...holdLine, flex: '1 1 16rem' }}>{PHOTO_FACTS_WORDS.shotNoTime}</p>
                    <button type="button" style={markPress} onClick={() => host.openCamera()}>
                      {PHOTO_FACTS_WORDS.takeAgain}
                    </button>
                  </div>
                ) : null}
              </div>
              )
            })}
          </section>
        ) : null}

        {justAdded && !host.tiles.length && !selecting ? (
          <JobPhotosAddedLine
            added={justAdded.added}
            shots={justAdded.shots}
            jobLabel={shareLabel}
            io={shareIo}
            onShared={(way, went) => {
              // One line on the job's thread, best-effort: the office reads that photos left and which ones.
              const line = sharedThreadLine(way, went)
              if (authUserId && line) void io.thread(job.id, authUserId, line)
            }}
            onClose={() => setJustAdded(null)}
            held={site !== 'open'}
            reasonFirst={site === 'secret' || site === 'unread'}
          >
            <JobPhotosLinkPress
              shots={justAdded.shots}
              jobId={job.id}
              jobLabel={shareLabel}
              userId={authUserId ?? null}
              site={site}
              io={linkIo}
              onMade={linkMade}
            />
            <JobPhotosSendPress shots={justAdded.shots} jobId={job.id} jobLabel={shareLabel} userId={authUserId ?? null} role={role} site={site} linkIo={linkIo} io={sendIo} replyIo={replyIo} onMade={linkMade} />
          </JobPhotosAddedLine>
        ) : null}

        {failure ? (
          <OfflineRetryPanel failure={failure} onRetry={() => setTick((t) => t + 1)} surface="job-photos" idempotent />
        ) : rows == null ? (
          <p style={sub}>Reading the photos…</p>
        ) : (
          <>
            {items.length > 0 ? (
              <div style={findRow}>
                <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Find a photo on this job: words, a person, a stage" aria-label="Find a photo on this job" style={search} />
                {canPick && !host.tiles.length ? (
                  <button type="button" style={selecting ? selectBtnOn : selectBtn} aria-pressed={selecting} onClick={() => (selecting ? donePicking() : startPicking())} data-job-photos-select={selecting ? 'on' : 'off'}>
                    {selecting ? JOB_PHOTO_PICK_WORDS.done : JOB_PHOTO_PICK_WORDS.select}
                  </button>
                ) : null}
              </div>
            ) : null}
            {chips.length > 0 ? (
              <div style={chipRow} role="group" aria-label="Which photos">
                {chips.map((c) => (
                  <button key={c.key} type="button" style={source === c.key ? chipOn : chip} aria-pressed={source === c.key} onClick={() => setSource(c.key)}>
                    {c.label}
                  </button>
                ))}
              </div>
            ) : null}
            {selecting
              ? pickHoldWords(pickHolds(shown)).map((w) => (
                  <p key={w} style={holdLine}>
                    {w}
                  </p>
                ))
              : null}
            {shown.length === 0 ? (
              narrowed ? (
                <EmptyState {...emptyFilter} compact />
              ) : (
                <div style={{ display: 'grid', gap: '0.5rem' }}>
                  <EmptyState {...emptyMake} compact />
                  {!hasFolder ? <p style={{ ...foot, textAlign: 'center' }}>This job has no Drive folder yet. The first photo makes one.</p> : null}
                </div>
              )
            ) : (
              groups.map((g, gi) => (
                <section key={g.ymd || `none-${gi}`} aria-label={g.label} style={{ display: 'grid', gap: '0.5rem' }}>
                  <p style={dayLabel}>{g.label}</p>
                  <div style={grid}>
                    {gi === 0 && !narrowed && !host.tiles.length && !selecting ? (
                      <button type="button" style={addTile} onClick={() => host.openCamera()} data-job-photos-add-tile="">
                        <CameraGlyph size={26} />
                        {addTileWords}
                      </button>
                    ) : null}
                    {g.rows.map((row) => {
                      const it = byId.get(row.id) as JobPhotoGridItem
                      const words = gridTileWords(it)
                      const index = shown.findIndex((x) => x.row.id === row.id)
                      // While the ticks are on, a press picks the photo in place of opening it, and a tile that takes
                      // no tick is dead with its reason over the grid.
                      const hold = selecting ? pickHold(it) : null
                      const isPicked = selecting && standing.includes(row.id)
                      return (
                        <button
                          key={row.id}
                          type="button"
                          style={hold ? tileHeld : tileBtn}
                          disabled={hold != null}
                          onClick={() => (selecting ? togglePick(row.id) : setOpen(index))}
                          aria-label={selecting ? pickTileLabel({ words: gridTileName(words), who: words.who, picked: isPicked, hold }) : `${gridTileName(words)} · ${words.who}: open the photo`}
                          aria-pressed={selecting && !hold ? isPicked : undefined}
                          data-job-photo-tile={row.id}
                        >
                          <span style={isPicked ? tileFramePicked : tileFrame}>
                            <UploadedPhotoTile row={row} io={io.photos} size={TILE} />
                            {selecting && !hold ? (
                              <span aria-hidden="true" style={isPicked ? tickOn : tickOff}>
                                {isPicked ? '✓' : ''}
                              </span>
                            ) : null}
                          </span>
                          <span style={words.none ? tileNone : tileWordsStyle}>{words.text}</span>
                          {words.marked ? (
                            <span style={tileMarked} data-job-photo-marked="">
                              {JOB_PHOTO_WORDS.marked}
                            </span>
                          ) : null}
                          <span style={tileWho}>{[words.who, timeWords(row.taken_at)].filter(Boolean).join(' · ')}</span>
                        </button>
                      )
                    })}
                  </div>
                </section>
              ))
            )}
            {items.length > 0 ? (
              <p style={foot}>
                {gridFootWords({ count: items.length, hand: items.filter((it) => it.hand).length, folderKind: drive?.folder.kind ?? null, fromBid: items.filter((it) => it.fromBid).length })}
                {folderUrl ? (
                  <>
                    {' · '}
                    <button type="button" style={{ ...quiet, fontSize: '0.8125rem' }} onClick={() => openInExternalBrowser(folderUrl)}>
                      Open the folder ↗
                    </button>
                  </>
                ) : null}
              </p>
            ) : null}
          </>
        )}

        <JobPhotosSharedList
          jobId={job.id}
          io={linkIo}
          tick={linkTick}
          onCut={(photos) => {
            if (authUserId) void io.thread(job.id, authUserId, linkCutThreadLine(photos))
          }}
        />
      </div>

      {open != null && shown[open] ? (
        <UploadedPhotoViewer
          rows={shown.map((it) => it.row)}
          index={open}
          io={io.photos}
          onIndex={setOpen}
          onClose={() => setOpen(null)}
          marked={Boolean(shown[open]?.marked)}
          onAsTaken={
            takenDoor
              ? () => {
                  // A search for *marked* shows the copies alone: the photo as taken is then one list back.
                  if (takenDoor.clearSearch) setTyped('')
                  setOpen(takenDoor.index)
                }
              : null
          }
          onJob={
            onOpenJob
              ? () => {
                  setOpen(null)
                  onOpenJob()
                }
              : null
          }
          onSource={shown[open]?.row.source === 'message' && threadPath(shown[open]!.row) ? openThread : null}
          onPerson={(name) => {
            setOpen(null)
            setTyped(name)
          }}
          titleOf={(row) => captionWords(row)}
          onShare={
            shown[open] && pickHold(shown[open]) === null && !host.tiles.length
              ? (row) => {
                  setOpen(null)
                  startPicking(row.id)
                }
              : null
          }
          onEditWords={
            shown[open]?.hand || !canEditJobPhotoWords({ role, byUserId: shown[open]?.row.by_user_id ?? null, authUserId })
              ? null
              : (row) => {
                  setOpen(null)
                  setEditing({ row, words: row.caption === row.stage_name || row.caption === JOB_PHOTO_WORDS.plainCaption ? '' : row.caption, saving: false, why: null })
                }
          }
        />
      ) : null}

      {markingTile ? (
        <PhotoMarkSheet
          photoUrl={markingTile.previewUrl}
          jobLabel={jobLabel}
          onSkip={() => setMarking(null)}
          onKeep={(copy) => {
            if (!host.addMarkedCopy(markingTile.id, copy)) throw new Error('The photo is no longer on this window.')
            // The tile shows the new copy, not the photo as taken.
            setShownAsTaken((prev) => {
              if (!prev.has(markingTile.id)) return prev
              const next = new Set(prev)
              next.delete(markingTile.id)
              return next
            })
            setMarking(null)
          }}
        />
      ) : null}

      {editing ? (
        <ResponsiveModalShell
          title="Edit the words"
          onRequestClose={() => setEditing(null)}
          maxWidthDesktop={520}
          zIndex={1300}
          footer={
            <div style={{ ...S.footerRow, justifyContent: 'flex-end' }}>
              <button type="button" style={S.secondaryBtn} onClick={() => setEditing(null)}>
                Cancel
              </button>
              <button type="button" style={editing.saving ? deadPress : S.hereBtn} disabled={editing.saving} onClick={() => void saveWords()}>
                {editing.saving ? 'Saving…' : 'Save the words'}
              </button>
            </div>
          }
        >
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={label}>{JOB_PHOTO_WORDS.what}</span>
            <textarea value={editing.words} maxLength={JOB_PHOTO_DESCRIPTION_MAX} onChange={(e) => setEditing({ ...editing, words: e.target.value })} style={box} rows={3} autoFocus data-edit-words="" />
            <span style={foot}>The Drive file takes the new words on the sweep’s next pass.</span>
            {editing.why ? <span style={{ ...foot, color: 'var(--text-amber-800)' }}>{editing.why}</span> : null}
          </label>
        </ResponsiveModalShell>
      ) : null}
    </ResponsiveModalShell>
  )
}

export default JobPhotosWindow
