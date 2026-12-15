/**
 * A bid's photos, for a window to hold (punch list #306): the first row of the bid's Files window (`BidFilesModal`)
 * and the Photos window (`BidPhotosWindow`). It opens on what the bid has: its photos, newest first, with who added
 * each and the day. Photos are added by a pick or a drop at a desk and by the camera on a phone. A chosen photo is a
 * tile at the top with an optional name; the press says what it does with its count, and the first time on a bid it
 * names the folder it makes: *Make the folder and add 3 photos*. The photo is in the app the moment it is picked and
 * the sweep files it in Drive, so a bid folder the app cannot file into costs a delay and never a photo; the panel
 * says why when that is so.
 *
 * With no signal (PR 8) a shot is kept on the phone and its tile says so; the press then goes through the outbox as a
 * `bid-photos` press, the window counts what still waits on the phone, and it reads again when the press lands. A
 * window opened with no signal still offers the camera under the read that failed.
 *
 * The read is the `bid-photos` function's (`lib/bids/bidPhotosIo.ts`); a read that fails draws `OfflineRetryPanel`
 * with its reason. The rules are `lib/bids/bidPhotoWindow.ts`.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties, type DragEvent, type ReactNode } from 'react'
import * as S from '../jobMode/sheetStyles'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { EmptyState } from '../EmptyState'
import { CameraGlyph } from '../materials/PhotoPress'
import { useAuth } from '../../hooks/useAuth'
import { useOutbox } from '../../hooks/useOutbox'
import { OUTBOX_LANDED_EVENT, type OutboxLandedDetail } from '../../hooks/useOutboxReplay'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { useShotTileEngine } from '../../hooks/useShotTiles'
import { useToastContext } from '../../contexts/ToastContext'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { emptyWords, emptyWordsWithPress } from '../../lib/emptyWords'
import { isImpersonationSessionActive } from '../../lib/impersonationSession'
import { pressThroughOutbox } from '../../lib/offline/pressThroughOutbox'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import { openInExternalBrowser } from '../../lib/openInExternalBrowser'
import { drivePhotoUrl } from '../../lib/photos/jobPhotos'
import { fileTimeOrNow } from '../../lib/photos/shotTiles'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { formatErrorMessage } from '../../utils/errorHandling'
import { supabaseBidPhotosWindowIo, type BidPhotosRead, type BidPhotosWindowIo } from '../../lib/bids/bidPhotosIo'
import { BID_PHOTO_CHANGE_WORDS, bidPhotoMenu, selectRemovePress } from '../../lib/bids/bidPhotoChange'
import { BidPhotoFull } from './BidPhotoPictures'
import { BidPhotoGridTile } from './BidPhotoGridTile'
import { useBidPhotoChanges } from './useBidPhotoChanges'
import {
  BID_PHOTO_NAME_MAX,
  BID_PHOTO_WORDS,
  addPress,
  addWrites,
  addedWords,
  driveSilentWords,
  gridHeadWords,
  gridTileWords,
  heldFilesWords,
  keptCount,
  keptNextWords,
  landedBidPhotos,
  newestFirst,
  onThisPhoneWords,
  photosOnThisPhone,
  queuedBidPhotos,
  queuedWords,
  sortPickedFiles,
  tileStatusWords,
  whereWords,
  type BidPhotoTile,
  type HeldFile,
} from '../../lib/bids/bidPhotoWindow'

export interface BidPhotosWindowBid {
  id: string
  /** The bid as the board names it: *b598 Quarry Road Storage Bunker*. */
  label: string
}

const TILE = 132
/** Where a kept press's Fix opens: the board the bid's camera is on. */
const BID_BOARD_PATH = '/bids?tab=bid-board'
const sub: CSSProperties = { margin: 0, fontSize: '0.875rem', color: 'var(--text-muted)' }
const headRow: CSSProperties = { display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }
const headCount: CSSProperties = { fontWeight: 700, color: 'var(--text-strong)', fontSize: '0.9375rem' }
const smallBtn: CSSProperties = { minHeight: 36, padding: '0 0.8rem', borderRadius: 8, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-strong)', fontWeight: 600, fontSize: '0.8125rem', cursor: 'pointer', fontFamily: 'inherit' }
const smallBlue: CSSProperties = { ...smallBtn, border: 'none', background: '#1d4ed8', color: 'white' }
const smallDead: CSSProperties = { ...smallBtn, border: 'none', background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'not-allowed' }
const smallRed: CSSProperties = { ...smallBtn, border: 'none', background: '#b91c1c', color: 'white' }
const heldBox: CSSProperties = { ...S.warn, margin: 0, display: 'grid', gap: 4 }
const bigBlue: CSSProperties = { ...S.hereBtn, width: '100%' }
const bigPlain: CSSProperties = { ...S.secondaryBtn, width: '100%' }
const deadPress: CSSProperties = { ...S.hereBtn, background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'not-allowed' }
const grid: CSSProperties = { display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${TILE}px, 1fr))`, gap: '0.75rem 0.6rem' }
const hold: CSSProperties = { ...S.warn, margin: 0, display: 'grid', gap: 4 }
const where: CSSProperties = { padding: '0.55rem 0.7rem', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-subtle)', fontSize: '0.8125rem', color: 'var(--text-700)', display: 'grid', gap: 3 }
const wherePath: CSSProperties = { fontFamily: 'ui-monospace, Menlo, monospace', fontSize: '0.78rem', color: 'var(--text-strong)', overflowWrap: 'anywhere' }
const shotCard: CSSProperties = { display: 'grid', gridTemplateColumns: '96px 1fr', gap: '0.7rem', alignItems: 'start', padding: '0.6rem', border: '1px solid var(--border)', borderRadius: 10, background: 'var(--bg-subtle)' }
const shotImg: CSSProperties = { width: 96, height: 72, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)', display: 'block', background: 'var(--bg-muted)' }
const nameBox: CSSProperties = { width: '100%', minHeight: 40, padding: '0.4rem 0.6rem', borderRadius: 6, border: '1px solid var(--border-strong)', fontSize: '0.9375rem', fontFamily: 'inherit', boxSizing: 'border-box', background: 'var(--surface)', color: 'var(--text-base)' }
const quiet: CSSProperties = { padding: 0, border: 'none', background: 'transparent', color: 'var(--text-link)', cursor: 'pointer', font: 'inherit', fontSize: '0.78rem', fontWeight: 600, minHeight: 32, textAlign: 'left' }
const dropZone: CSSProperties = { border: '2px dashed var(--border-strong)', borderRadius: 10, padding: '1rem 0.75rem', textAlign: 'center', color: 'var(--text-700)', background: 'var(--bg-subtle)', display: 'grid', gap: 8, justifyItems: 'center', fontSize: '0.875rem' }
const dropOver: CSSProperties = { ...dropZone, borderColor: '#2563eb', background: 'var(--bg-blue-tint)', color: 'var(--text-blue-700)' }
const dropVeil: CSSProperties = { position: 'absolute', inset: 0, zIndex: 2, borderRadius: 10, border: '2px dashed #2563eb', background: 'var(--bg-blue-tint)', color: 'var(--text-blue-700)', opacity: 0.94, display: 'grid', placeItems: 'center', alignContent: 'center', gap: 8, fontSize: '1rem', pointerEvents: 'none' }
const TONE: Record<'quiet' | 'busy' | 'good' | 'warn', CSSProperties> = {
  quiet: { color: 'var(--text-muted)' },
  busy: { color: 'var(--text-blue-700)', fontWeight: 600 },
  good: { color: 'var(--text-green-700)', fontWeight: 600 },
  warn: { color: 'var(--text-amber-800)', fontWeight: 600 },
}

export interface BidPhotosPanelInput {
  bid: BidPhotosWindowBid
  onClose: () => void
  onChanged?: () => void
  io?: BidPhotosWindowIo
  /** False while the photos are folded away in the bid's Files window: nothing is read and no camera is held. */
  enabled?: boolean
  /** The bid's name over the photos. A host that names the bid itself leaves it out. */
  showLabel?: boolean
}

/** The photos as a host window draws them: its title, what goes in it, and its foot. */
export interface BidPhotosPanel {
  title: string
  /** One photo is open at full size: the host shows it alone. */
  viewing: boolean
  body: ReactNode
  footer: ReactNode
  /** Close the window, dropping any photo picked and not added. */
  close: () => void
}

/** One set of rules and one read, whichever window draws the photos. */
export function useBidPhotosPanel({ bid, onClose, onChanged, io: ioProp, enabled = true, showLabel = true }: BidPhotosPanelInput): BidPhotosPanel {
  const io = useMemo(() => ioProp ?? supabaseBidPhotosWindowIo(), [ioProp])
  const { showToast } = useToastContext()
  const { user, profileName, readOnly, role } = useAuth()
  const authUserId = user?.id ?? null
  const phone = useNarrowViewport640()

  const [loaded, setRead] = useState<(BidPhotosRead & { bidId: string }) | null>(null)
  const read = enabled && loaded?.bidId === bid.id ? loaded : null
  const [failure, setFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [tick, setTick] = useState(0)
  const [adding, setAdding] = useState(false)
  const [held, setHeld] = useState<HeldFile[]>([])
  const [over, setOver] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const pickRef = useRef<HTMLInputElement>(null)
  const changedRef = useRef(onChanged)
  changedRef.current = onChanged

  const host = useShotTileEngine<BidPhotoTile>({
    open: enabled,
    jobId: bid.id,
    authUserId,
    byName: profileName?.trim() || '',
    cameraFirst: phone,
    io: io.shots,
    // The engine's own folder read is a job's; the bid's comes with the window's read.
    jobHasFolder: read?.folder ? read.folder.kind === 'ready' : null,
    tile: (base) => ({ ...base, name: '' }),
    multiple: true,
    // A send lost to the signal keeps the shot on the phone, to go with the press (PR 8). A session whose queue is
    // off (a view-as) keeps nothing: the tile fails with Retry, as before.
    sendErrorName: isImpersonationSessionActive() ? 'BidPhotoNotKept' : 'PhotoSendError',
    noJobWords: 'That bid is gone.',
    pickedAt: (file) => fileTimeOrNow(file),
    testId: 'bid-photos-camera',
  })

  useEffect(() => {
    if (!enabled) return
    let live = true
    setFailure(null)
    setRead((r) => r?.bidId === bid.id ? r : null)
    io.load(bid.id).then(
      (r) => {
        if (!live) return
        setRead({ ...r, bidId: bid.id })
        // The read took pictures on from the Drive folder: the board's count is behind until it reads again.
        if (r.adopted > 0) changedRef.current?.()
      },
      (e: unknown) => live && setFailure(recoveryFailureFromError(e, 'The bid’s photos did not read.')),
    )
    return () => {
      live = false
    }
  }, [io, bid.id, tick, enabled])

  // This bid's Add press landed from the phone's queue: the window reads again. The board counts again by itself.
  useEffect(() => {
    if (!enabled) return
    const onLanded = (e: Event) => {
      if (landedBidPhotos((e as CustomEvent<OutboxLandedDetail>).detail) === bid.id) setTick((t) => t + 1)
    }
    window.addEventListener(OUTBOX_LANDED_EVENT, onLanded)
    return () => window.removeEventListener(OUTBOX_LANDED_EVENT, onLanded)
  }, [bid.id, enabled])

  const presses = useOutbox()
  const onPhoneLine = onThisPhoneWords(photosOnThisPhone(presses, bid.id), phone)
  const photos = useMemo(() => newestFirst(read?.photos ?? []), [read])
  const today = todayYmdInAppTz()
  const press = addPress({ tiles: host.tiles, adding, folder: read?.folder ?? null })
  const whereLine = whereWords(read?.folder ?? null, host.tiles.length)
  const folderUrl = read?.folder?.photosUrl ?? read?.folder?.projectUrl ?? null
  const waiting = photos.filter((p) => !p.filed_at).length
  const holdWhy = read?.folder?.hold ?? null
  const heldLine = heldFilesWords(held)
  const canAdd = !readOnly
  const keptLine = keptNextWords({ tiles: host.tiles, pressLabel: press.label, phone })
  const caller = useMemo(() => ({ id: authUserId, role, readOnly: !!readOnly }), [authUserId, role, readOnly])
  const changes = useBidPhotoChanges({
    bidId: bid.id,
    io,
    photos,
    previews: read?.previews ?? {},
    caller,
    setPhotos: (next) => setRead((r) => (r?.bidId === bid.id ? { ...r, photos: next(r.photos) } : r)),
    reread: () => setTick((t) => t + 1),
    onChanged,
  })
  const removePress = selectRemovePress(changes.picked.size, changes.busy)

  /** Files from a pick or a drop: the pictures go to the engine through its own handler, the rest are named. */
  const hand = useCallback(
    (files: File[]) => {
      const sorted = sortPickedFiles(files)
      setHeld(sorted.held)
      if (sorted.photos.length === 0) return
      host.inputProps.onChange({ target: { files: sorted.photos, value: '' } } as unknown as ChangeEvent<HTMLInputElement>)
    },
    [host.inputProps],
  )

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    hand(files)
  }

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setOver(false)
    if (!canAdd) return
    hand(Array.from(e.dataTransfer?.files ?? []))
  }

  const close = useCallback(() => {
    if (host.tiles.length) host.drop()
    onClose()
  }, [host, onClose])

  async function add() {
    if (press.dead) return
    setAdding(true)
    try {
      // A shot kept on the phone with no signal (PR 8): the whole press goes through the outbox. The replay sends the
      // kept shots first, then writes each name and `added_at`, the same writes as the press below.
      if (keptCount(host.tiles) > 0) {
        if (!authUserId) {
          showToast('Sign in again to add the photos.', 'warning')
          return
        }
        const queued = queuedBidPhotos(host.tiles, profileName?.trim() || '')
        const outcome = await pressThroughOutbox({ kind: 'bid-photos', userId: authUserId, pressedAt: Date.now(), payload: { bidId: bid.id, photos: queued }, about: bid.label, door: BID_BOARD_PATH }, { forceQueue: true })
        if (outcome.kind === 'queued') {
          // The press owns these shots now: their tiles leave the form and nothing is discarded. A tile that failed stays.
          host.clear(queued.map((p) => p.id))
          setHeld([])
          showToast(queuedWords(queued.length, phone), 'success')
        } else if (outcome.kind === 'landed') {
          host.clear(queued.map((p) => p.id))
          setTick((t) => t + 1)
          onChanged?.()
        } else {
          showToast(outcome.kind === 'refused' ? outcome.message : formatErrorMessage(outcome.error, 'The photos did not add.'), 'warning')
        }
        return
      }
      const writes = addWrites(host.tiles)
      const out = await io.add(writes)
      const failed = new Set(out.failedIds)
      host.clear(writes.map((w) => w.id).filter((id) => !failed.has(id)))
      const words = addedWords(out)
      showToast(words.text, words.tone)
      if (out.added > 0) {
        setHeld([])
        setTick((t) => t + 1)
        onChanged?.()
      }
    } finally {
      setAdding(false)
    }
  }

  const pickFiles = () => pickRef.current?.click()
  // Outbox replay can insert photos ahead of the one being viewed.
  const index = openId === null ? -1 : photos.findIndex((row) => row.id === openId)
  const openRow = photos[index]
  const previous = photos[index - 1]
  const next = photos[index + 1]
  useEffect(() => {
    // A removed photo must stay closed even if a later read restores it.
    if (openId !== null && !openRow) setOpenId(null)
  }, [openId, openRow])

  const footer = openRow ? (
    <div style={S.footerRow}>
      <button type="button" style={S.secondaryBtn} onClick={() => setOpenId(null)}>
        Back to the photos
      </button>
      <span style={{ display: 'flex', gap: '0.5rem' }}>
        {previous ? (
          <button type="button" style={S.secondaryBtn} onClick={() => setOpenId(previous.id)} aria-label="The photo before">
            ‹
          </button>
        ) : null}
        {next ? (
          <button type="button" style={S.secondaryBtn} onClick={() => setOpenId(next.id)} aria-label="The next photo">
            ›
          </button>
        ) : null}
        {openRow.drive_file_id ? (
          <button type="button" style={S.secondaryBtn} onClick={() => openInExternalBrowser(drivePhotoUrl(openRow.drive_file_id as string))}>
            {BID_PHOTO_WORDS.openFolder}
          </button>
        ) : null}
      </span>
    </div>
  ) : host.tiles.length ? (
    <div style={{ ...S.footerRow, alignItems: 'center', flexWrap: 'wrap' }}>
      <button type="button" style={S.quietLink} onClick={() => (phone ? host.openCamera() : pickFiles())}>
        {phone ? BID_PHOTO_WORDS.takeAnother : BID_PHOTO_WORDS.pickMore}
      </button>
      <span style={{ display: 'flex', gap: '0.5rem' }}>
        <button type="button" style={S.secondaryBtn} onClick={close}>
          {BID_PHOTO_WORDS.cancel}
        </button>
        <button type="button" style={press.dead ? deadPress : S.hereBtn} disabled={press.dead} onClick={() => void add()} data-bid-photos-add={press.dead ? 'dead' : 'live'}>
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

  const addControls = !canAdd ? (
    <p style={sub}>{BID_PHOTO_WORDS.trainingWhy}</p>
  ) : phone ? (
    <div style={{ display: 'grid', gap: '0.5rem' }}>
      <button type="button" style={bigBlue} onClick={() => host.openCamera()}>
        {BID_PHOTO_WORDS.take}
      </button>
      <button type="button" style={bigPlain} onClick={pickFiles}>
        {BID_PHOTO_WORDS.pick}
      </button>
    </div>
  ) : (
    <div style={over ? dropOver : dropZone} data-bid-photos-drop={over ? 'over' : 'idle'}>
      <b>{BID_PHOTO_WORDS.drop}</b>
      <button type="button" style={smallBlue} onClick={pickFiles}>
        Pick files
      </button>
      <span style={{ ...sub, fontSize: '0.78rem' }}>Photos are made smaller before they go up.</span>
    </div>
  )

  const body = (
      <div
        data-bid-photos-window={bid.id}
        style={{ display: 'grid', gap: '0.75rem', position: 'relative' }}
        onDragOver={(e) => {
          if (!canAdd || phone) return
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
      >
        <input {...host.inputProps} />
        {over && canAdd && !openRow && photos.length > 0 ? (
          <div style={dropVeil} data-bid-photos-drop="over" aria-hidden>
            <CameraGlyph size={28} />
            <b>{BID_PHOTO_WORDS.drop}</b>
          </div>
        ) : null}
        <input ref={pickRef} type="file" accept="image/*" multiple onChange={onPick} tabIndex={-1} aria-hidden style={{ display: 'none' }} data-testid="bid-photos-pick" />

        {openRow ? (
          <div data-bid-photo-open={openRow.id} style={{ display: 'grid', gap: '0.5rem', justifyItems: 'center' }}>
            <BidPhotoFull key={openRow.id} bidId={bid.id} row={openRow} preview={read?.previews[openRow.id] ?? null} io={io} />
            <p style={sub}>{[gridTileWords(openRow, today).who, gridTileWords(openRow, today).waiting].filter(Boolean).join(' · ')}</p>
            {!openRow.filed_at && openRow.fail_why ? <p style={{ ...sub, color: 'var(--text-amber-800)' }}>{openRow.fail_why}</p> : null}
          </div>
        ) : (
          <>
            {showLabel ? <p style={sub}>{bid.label}</p> : null}

            {holdWhy && (waiting > 0 || host.tiles.length > 0) ? (
              <div style={hold} role="status" data-bid-photos-hold="">
                <b>{waiting > 0 ? 'The photos are safe in the app. They are not in Drive yet.' : 'New photos will wait in the app before they reach Drive.'}</b>
                <span>{holdWhy}</span>
              </div>
            ) : null}
            {read?.driveWhy ? (
              <p style={{ ...S.warn, margin: 0 }} role="status" data-bid-photos-drive-silent="">
                {driveSilentWords(read.driveWhy)}
              </p>
            ) : null}

            {host.tiles.length ? (
              <section aria-label="New photos" style={{ display: 'grid', gap: '0.6rem' }}>
                {host.tiles.map((t) => {
                  const words = tileStatusWords(t, phone)
                  return (
                    <div key={t.id} style={shotCard} data-shot-tile={t.status}>
                      <img src={t.previewUrl} alt="" style={shotImg} />
                      <div style={{ display: 'grid', gap: '0.35rem', minWidth: 0 }}>
                        <label style={{ display: 'grid', gap: 3 }}>
                          <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-strong)' }}>
                            {BID_PHOTO_WORDS.nameLabel} <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>· {BID_PHOTO_WORDS.optional}</span>
                          </span>
                          <input type="text" value={t.name} maxLength={BID_PHOTO_NAME_MAX} onChange={(e) => host.edit(t.id, (tile) => ({ ...tile, name: e.target.value }))} style={nameBox} data-shot-name={t.id} />
                        </label>
                        <div style={{ fontSize: '0.78rem', display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
                          <span style={TONE[words.tone]}>{words.text}</span>
                          {t.status === 'failed' ? (
                            <button type="button" style={quiet} onClick={() => host.retry(t.id)}>
                              {BID_PHOTO_WORDS.retry}
                            </button>
                          ) : null}
                          <button type="button" style={quiet} onClick={() => host.remove(t.id)}>
                            {BID_PHOTO_WORDS.remove}
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
                {keptLine ? (
                  <p style={{ ...S.warn, margin: 0 }} role="status" data-bid-photos-kept="">
                    {keptLine}
                  </p>
                ) : null}
                {whereLine ? (
                  <div style={where} data-bid-photos-where="">
                    <span>{whereLine.lead}</span>
                    <span style={wherePath}>{whereLine.path}</span>
                  </div>
                ) : null}
              </section>
            ) : null}
            {heldLine ? (
              <p style={{ ...S.warn, margin: 0 }} role="status" data-bid-photos-held="">
                {heldLine}
              </p>
            ) : null}

            {onPhoneLine ? (
              <p style={{ ...S.warn, margin: 0 }} role="status" data-bid-photos-on-phone="">
                {onPhoneLine}
              </p>
            ) : null}

            {failure ? (
              <div style={{ display: 'grid', gap: '0.6rem' }}>
                <OfflineRetryPanel failure={failure} onRetry={() => setTick((t) => t + 1)} surface="bid-photos" idempotent />
                {/* With no signal the photos cannot be read, and one can still be taken: it waits on the phone. */}
                {failure.kind === 'network' && canAdd && host.tiles.length === 0 ? addControls : null}
              </div>
            ) : read == null ? (
              <p style={sub}>{BID_PHOTO_WORDS.reading}</p>
            ) : photos.length === 0 ? (
              host.tiles.length ? null : (
                <div style={{ display: 'grid', gap: '0.6rem' }}>
                  {canAdd ? (
                    <EmptyState {...emptyWordsWithPress(emptyWords({ kind: 'make', noun: 'photos on this bid', control: phone ? BID_PHOTO_WORDS.take : BID_PHOTO_WORDS.add }), { onPress: () => (phone ? host.openCamera() : pickFiles()) })} compact />
                  ) : (
                    <EmptyState main="No photos on this bid yet." compact />
                  )}
                  {addControls}
                  {whereWords(read.folder, 2) && read.folder?.kind !== 'ready' ? <p style={{ ...sub, fontSize: '0.8125rem', textAlign: 'center' }}>The first photo makes the folder: {whereWords(read.folder, 2)?.path}</p> : null}
                </div>
              )
            ) : (
              <>
                {changes.selecting ? (
                  <div style={headRow} data-bid-photos-select="on">
                    <button type="button" style={phone ? { ...smallBtn, minHeight: 44 } : smallBtn} onClick={changes.cancelSelect}>
                      {BID_PHOTO_CHANGE_WORDS.cancel}
                    </button>
                    <span style={{ flex: 1 }} />
                    <button type="button" style={{ ...(removePress.dead ? smallDead : smallRed), ...(phone ? { minHeight: 44 } : null) }} disabled={removePress.dead} onClick={() => void changes.removePicked()} data-bid-photos-remove={removePress.dead ? 'dead' : 'live'}>
                      {removePress.label}
                    </button>
                  </div>
                ) : (
                  <div style={headRow}>
                    <span style={headCount}>{gridHeadWords(photos)}</span>
                    <span style={{ ...sub, fontSize: '0.8125rem' }}>newest first</span>
                    <span style={{ flex: 1 }} />
                    {changes.mine.size > 0 ? (
                      <button type="button" style={phone ? { ...smallBtn, minHeight: 44 } : smallBtn} onClick={changes.startSelect} data-bid-photos-select="off">
                        {BID_PHOTO_CHANGE_WORDS.select}
                      </button>
                    ) : null}
                    {folderUrl ? (
                      <button type="button" style={smallBtn} onClick={() => openInExternalBrowser(folderUrl)}>
                        {BID_PHOTO_WORDS.openFolder}
                      </button>
                    ) : null}
                    {host.tiles.length === 0 && !phone ? (
                      <button type="button" style={canAdd ? smallBlue : smallDead} disabled={!canAdd} title={canAdd ? undefined : BID_PHOTO_WORDS.trainingWhy} onClick={pickFiles} data-bid-photos-add-more="">
                        {BID_PHOTO_WORDS.add}
                      </button>
                    ) : null}
                  </div>
                )}
                {changes.held ? (
                  <div style={heldBox} role="status" data-bid-photos-change-held="">
                    <b>{changes.held.head}</b>
                    {changes.held.lines.map((h) => (
                      <span key={h.id}>
                        <b>{h.name}</b>: {h.why}
                      </span>
                    ))}
                    <button type="button" style={quiet} onClick={changes.clearHeld}>
                      Hide this
                    </button>
                  </div>
                ) : null}
                {host.tiles.length === 0 && phone && !changes.selecting ? addControls : null}
                <div style={grid}>
                  {photos.map((row) => {
                    const mayChange = changes.mine.has(row.id)
                    const preview = read.previews[row.id] ?? null
                    return (
                      <BidPhotoGridTile
                        key={row.id}
                        bidId={bid.id}
                        row={row}
                        preview={preview}
                        io={io}
                        today={today}
                        phone={phone}
                        mayChange={mayChange}
                        items={bidPhotoMenu(row, mayChange, Boolean(preview))}
                        selecting={changes.selecting}
                        picked={changes.picked.has(row.id)}
                        onOpen={() => setOpenId(row.id)}
                        onToggle={() => changes.toggle(row.id)}
                        onMenu={(item) => {
                          if (item === 'drive') openInExternalBrowser(drivePhotoUrl(row.drive_file_id as string))
                          else if (item === 'download') void changes.download(row)
                          else void changes.removeOne(row)
                        }}
                        onRename={(name) => changes.rename(row, name)}
                      />
                    )
                  })}
                </div>
              </>
            )}
          </>
        )}
      </div>
  )

  return { title: openRow ? openRow.name || BID_PHOTO_WORDS.plainName : BID_PHOTO_WORDS.title, viewing: Boolean(openRow), body, footer, close }
}
