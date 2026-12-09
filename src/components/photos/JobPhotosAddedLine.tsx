/**
 * The line the Job photos window keeps after its add press (punch list #501, step 1): *2 photos added to the job* and
 * one press that hands them on, **Share 2 photos** on a phone and **Download 2 photos** at a desk. The rules and every
 * word are `lib/photos/jobPhotoShare.ts`; the files are in hand before the press, read by the window as the add landed.
 */
import { useState, type CSSProperties, type ReactNode } from 'react'
import * as S from '../jobMode/sheetStyles'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import { formatErrorMessage } from '../../utils/errorHandling'
import type { JobPhotoShareIo } from '../../lib/photos/jobPhotoShareIo'
import { JOB_PHOTO_SHARE_WORDS, addedLineHead, shareHeldWords, sharePress, shareSet, shareText, shareWayWords, sharedDoneWords, type AddedShot, type ShareWay } from '../../lib/photos/jobPhotoShare'

/** A photo just added, with its picture as a file when its bytes could be read. */
export interface AddedShotFile extends AddedShot {
  file: File | null
}

const wrap: CSSProperties = { display: 'grid', gap: '0.5rem', padding: '0.65rem 0.75rem', borderRadius: 10, border: '1px solid var(--border-green)', background: 'var(--bg-green-tint)' }
const head: CSSProperties = { margin: 0, fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-green-700)' }
const small: CSSProperties = { margin: 0, fontSize: '0.8125rem', color: 'var(--text-700)' }
const held: CSSProperties = { ...small, color: 'var(--text-amber-800)' }
const row: CSSProperties = { display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }
const dead: CSSProperties = { ...S.hereBtn, background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'not-allowed' }
/** The second press, a fingertip tall: the shared quiet link alone drew 34 px at a phone's width (finding 1061). */
const quiet: CSSProperties = { ...S.quietLink, minHeight: PHONE_PRESS_MIN_HEIGHT, minWidth: PHONE_PRESS_MIN_HEIGHT }

export function JobPhotosAddedLine({ added, shots, jobLabel, io, onShared, onClose, held: siteHeld = false, reasonFirst = false, children }: { added: number; shots: ReadonlyArray<AddedShotFile>; jobLabel: string; io: JobPhotoShareIo; onShared: (way: ShareWay, shots: ReadonlyArray<AddedShot>) => void; onClose: () => void; /** True when nothing may leave this job's site: the share press is not drawn (step 3). */ held?: boolean; /** True when the children say why nothing leaves: they read first, over the one press that is left. */ reasonFirst?: boolean; /** The link press, under the share press (step 3). */ children?: ReactNode }) {
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const [why, setWhy] = useState<string | null>(null)
  // A shot whose bytes could not be read is not in hand, so it is not offered.
  const inHand = shots.filter((s) => s.file)
  const set = shareSet(inHand)
  const files = set.ready.map((s) => s.file as File)
  const way: ShareWay = files.length > 0 && io.canShare(files) ? 'share' : 'download'
  const press = sharePress({ ready: files.length, way, busy })
  const heldWords = shareHeldWords(set)

  // The share sheet opens only inside the press, so nothing is awaited before `io.share`.
  function go() {
    if (press.dead) return
    setWhy(null)
    if (way === 'download') {
      io.download(files)
      setDone(sharedDoneWords('download', files.length))
      onShared('download', set.ready)
      return
    }
    setBusy(true)
    io.share(files, shareText({ jobLabel, shots: set.ready })).then(
      (went) => {
        setBusy(false)
        if (!went) return
        setDone(sharedDoneWords('share', files.length))
        onShared('share', set.ready)
      },
      (e: unknown) => {
        setBusy(false)
        setWhy(formatErrorMessage(e, JOB_PHOTO_SHARE_WORDS.refused))
      },
    )
  }

  return (
    <section aria-label="Photos just added" style={wrap} data-job-photos-added={added}>
      <p style={head}>{addedLineHead(added)}</p>
      {siteHeld ? null : inHand.length === 0 ? <p style={small}>{JOB_PHOTO_SHARE_WORDS.noBytes}</p> : <p style={small}>{done ?? shareWayWords(way)}</p>}
      {heldWords.map((w) => (
        <p key={w} style={held}>
          {w}
        </p>
      ))}
      {why ? <p style={held}>{why}</p> : null}
      <div style={reasonFirst ? { ...row, order: 1 } : row}>
        {inHand.length > 0 && !siteHeld ? (
          <button type="button" style={press.dead ? dead : S.hereBtn} disabled={press.dead} onClick={go} data-job-photos-share={way}>
            {press.label}
          </button>
        ) : null}
        <button type="button" style={quiet} onClick={onClose}>
          {done ? 'Close' : JOB_PHOTO_SHARE_WORDS.notNow}
        </button>
      </div>
      {children}
    </section>
  )
}

export default JobPhotosAddedLine
