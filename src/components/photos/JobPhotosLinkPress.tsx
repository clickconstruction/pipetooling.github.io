/**
 * The link press under the kept line of the Job photos window (punch list #501, step 3): *Make a link to 2 photos*,
 * then *Share the link* on a phone or *Copy the link* at a desk. The rules and the words are `lib/photos/jobPhotoLink.ts`.
 * Two presses, because a phone opens its share sheet only inside a press that has the link already in hand.
 */
import { useEffect, useState, type CSSProperties } from 'react'
import * as S from '../jobMode/sheetStyles'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { formatErrorMessage } from '../../utils/errorHandling'
import type { JobPhotoLinkIo } from '../../lib/photos/jobPhotoLinkIo'
import type { AddedShot, ShareWay } from '../../lib/photos/jobPhotoShare'
import {
  JOB_PHOTO_LINK_BYTES,
  JOB_PHOTO_LINK_SECRET_WORDS,
  JOB_PHOTO_LINK_WORDS,
  linkHandPress,
  linkHandedWords,
  linkHashHex,
  linkHeldWords,
  linkMakePress,
  linkRow,
  linkSet,
  linkShareText,
  linkToken,
  linkUrl,
  linkWayWords,
} from '../../lib/photos/jobPhotoLink'

const small: CSSProperties = { margin: 0, fontSize: '0.8125rem', color: 'var(--text-700)' }
const held: CSSProperties = { ...small, color: 'var(--text-amber-800)' }
const row: CSSProperties = { display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }
const dead: CSSProperties = { ...S.secondaryBtn, background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'not-allowed' }
const linkText: CSSProperties = { ...small, fontWeight: 600, overflowWrap: 'anywhere', userSelect: 'all' }

type Site = 'reading' | 'open' | 'secret' | 'unread'

export function JobPhotosLinkPress({ shots, jobId, jobLabel, userId, io, onMade }: { shots: ReadonlyArray<AddedShot>; jobId: string; jobLabel: string; userId: string | null; io: JobPhotoLinkIo; onMade: (shots: ReadonlyArray<AddedShot>) => void }) {
  const [site, setSite] = useState<Site>('reading')
  const [busy, setBusy] = useState(false)
  const [url, setUrl] = useState<string | null>(null)
  const [handed, setHanded] = useState<string | null>(null)
  const [why, setWhy] = useState<string | null>(null)

  // A photo the phone could not shrink may carry where it was taken, so it is left off the link as it is off the share.
  const clean = shots.filter((s) => s.shrunk)
  const set = linkSet(clean.map((s) => s.id))
  const carried = clean.filter((s) => set.ids.includes(s.id))
  const way: ShareWay = io.canShareText() ? 'share' : 'download'

  useEffect(() => {
    let gone = false
    setSite('reading')
    io.secret(jobId).then(
      (secret) => {
        if (!gone) setSite(secret ? 'secret' : 'open')
      },
      (e: unknown) => {
        if (gone) return
        setSite('unread')
        setWhy(formatErrorMessage(e, 'This site could not be checked, so no link is offered.'))
      },
    )
    return () => {
      gone = true
    }
  }, [io, jobId])

  const press = linkMakePress({ ready: set.ids.length, busy, held: site !== 'open' || !userId })

  async function make() {
    if (press.dead || !userId) return
    setBusy(true)
    setWhy(null)
    try {
      const token = linkToken(io.randomBytes(JOB_PHOTO_LINK_BYTES))
      const tokenHash = linkHashHex(await io.sha256(token))
      await io.make(linkRow({ tokenHash, jobId, photoIds: set.ids, userId }))
      setUrl(linkUrl(io.origin(), token))
      onMade(carried)
    } catch (e) {
      setWhy(formatErrorMessage(e, 'The link was not made.'))
    } finally {
      setBusy(false)
    }
  }

  // Nothing is awaited before the share sheet is asked for: the link is already in hand.
  function hand() {
    if (!url) return
    setWhy(null)
    if (way === 'share') {
      io.shareText(linkShareText({ jobLabel, count: set.ids.length, url })).then(
        (went) => {
          if (went) setHanded(linkHandedWords('share'))
        },
        (e: unknown) => setWhy(formatErrorMessage(e, JOB_PHOTO_LINK_WORDS.notCopied)),
      )
      return
    }
    io.copy(url).then(
      () => setHanded(linkHandedWords('download')),
      (e: unknown) => setWhy(formatErrorMessage(e, JOB_PHOTO_LINK_WORDS.notCopied)),
    )
  }

  if (set.ids.length === 0) return null

  return (
    <div style={{ display: 'grid', gap: '0.4rem' }} data-job-photos-link={url ? 'made' : site}>
      {site === 'secret' ? <p style={held}>{JOB_PHOTO_LINK_SECRET_WORDS}</p> : null}
      {url ? (
        <>
          <p style={linkText} data-job-photos-link-url>
            {url}
          </p>
          <p style={small}>{handed ?? JOB_PHOTO_LINK_WORDS.shownOnce}</p>
          <div style={row}>
            <button type="button" style={S.secondaryBtn} onClick={hand}>
              {linkHandPress(way)}
            </button>
          </div>
        </>
      ) : site === 'secret' ? null : (
        <>
          <p style={small}>{linkWayWords(set.ids.length)}</p>
          {linkHeldWords(set.heldOver).map((w) => (
            <p key={w} style={held}>
              {w}
            </p>
          ))}
          <div style={row}>
            <button type="button" style={press.dead ? dead : S.secondaryBtn} disabled={press.dead} onClick={() => void make()}>
              {press.label}
            </button>
          </div>
        </>
      )}
      {why ? <p style={held}>{why}</p> : null}
    </div>
  )
}
