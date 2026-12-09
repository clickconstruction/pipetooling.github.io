/**
 * The office's press under the link press of the Job photos window (punch list #501, steps 6a and 6b): *Send 2 photos to a
 * contact…*. It opens the send window the office already uses in Messages (`SendWindow`), to the job's customer and
 * tied to the job. The rules and the words are `lib/photos/jobPhotoSend.ts`.
 *
 * Nothing goes in this press: the send window is the confirm. A text carries one link to the photos, and the link's
 * row is written inside that window's send press, never before. An email carries every photo by its row, under a plain
 * name: `messages-email` reads the picture where it is kept, so a photo added a moment ago goes too. A photo with no
 * picture the app can attach is left off with its reason. **Change it** in the window comes back here, where the words
 * can be changed before the press is used again.
 */
import { useMemo, useRef, useState, type CSSProperties } from 'react'
import * as S from '../jobMode/sheetStyles'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { formatErrorMessage } from '../../utils/errorHandling'
import type { UserRole } from '../../types/userRole'
import type { Contact } from '../../lib/contacts/kernel'
import type { BoxSettings } from '../../lib/messages/boxes'
import { jobBoxJobKey } from '../../lib/messages/jobBox'
import { replyCompany } from '../../lib/messages/replyBox'
import { audienceOf } from '../../lib/messages/replyFiles'
import { SENDS_FROM_BOXES, supabaseReplyIo, type ReplyIo } from '../../lib/messages/replyIo'
import type { JobPhotoLinkIo } from '../../lib/photos/jobPhotoLinkIo'
import { JOB_PHOTO_LINK_BYTES, linkHandUrl, linkHashHex, linkRow, linkToken } from '../../lib/photos/jobPhotoLink'
import type { AddedShot } from '../../lib/photos/jobPhotoShare'
import {
  JOB_PHOTO_SEND_WORDS,
  sendDoneWords,
  sendEmailHeldWords,
  sendEmailRefusalWords,
  sendEmailSet,
  sendEmailStop,
  sendOpensOn,
  sendPress,
  sendSet,
  sendShown,
  sendTextLink,
  sendTextNote,
  sendWords,
  type SendKeptRow,
  type SendSite,
} from '../../lib/photos/jobPhotoSend'
import { supabaseJobPhotoSendIo, type JobPhotoSendIo } from '../../lib/photos/jobPhotoSendIo'
import { SendWindow } from '../gc/messages/reply/SendWindow'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

const small: CSSProperties = { margin: 0, fontSize: '0.8125rem', color: 'var(--text-700)' }
const held: CSSProperties = { ...small, color: 'var(--text-amber-800)' }
const row: CSSProperties = { display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }
const dead: CSSProperties = { ...S.secondaryBtn, background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'not-allowed' }
const label: CSSProperties = { ...small, fontWeight: 600, color: 'var(--text-strong)' }
const box: CSSProperties = { width: '100%', minHeight: 56, padding: '0.5rem 0.65rem', borderRadius: 6, border: '1px solid var(--border-strong)', fontSize: '0.9375rem', fontFamily: 'inherit', boxSizing: 'border-box', resize: 'vertical', background: 'var(--surface)', color: 'var(--text-base)' }

/** The job's customer as the press last read them, with where each photo's picture was kept at that press. */
interface Opened {
  contact: Contact
  boxes: BoxSettings | null
  kept: SendKeptRow[]
}

export function JobPhotosSendPress({
  shots,
  jobId,
  jobLabel,
  userId,
  role,
  site,
  linkIo,
  io = supabaseJobPhotoSendIo,
  replyIo: replyIoGiven,
  onMade,
}: {
  shots: ReadonlyArray<AddedShot>
  jobId: string
  /** The job's short name, never its address: it is in the words that go. */
  jobLabel: string
  userId: string | null
  role: UserRole | null | undefined
  site: SendSite
  /** The link press's own io: a text's link is the link that press makes. */
  linkIo: JobPhotoLinkIo
  io?: JobPhotoSendIo
  /** The send window's sends. A smoke hands a stand-in. */
  replyIo?: ReplyIo
  /** A text's link was made: the window writes the job's thread line and reads the Shared list again. */
  onMade: (shots: ReadonlyArray<AddedShot>) => void
}) {
  const replyIo = useMemo<ReplyIo>(() => {
    const io = replyIoGiven ?? supabaseReplyIo()
    return {
      ...io,
      // A refused email says the function's own words, but for the one that names a press this window does not have.
      sendEmail: async (input) => {
        try {
          return await io.sendEmail(input)
        } catch (e) {
          const said = formatErrorMessage(e, '')
          const ours = sendEmailRefusalWords(said)
          throw ours === said ? e : new Error(ours)
        }
      },
    }
  }, [replyIoGiven])
  const [busy, setBusy] = useState(false)
  const [why, setWhy] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [opened, setOpened] = useState<Opened | null>(null)
  const [sending, setSending] = useState<'text' | 'email' | null>(null)
  const [typed, setTyped] = useState<string | null>(null)
  // The link's letters are picked when the window first opens, so the phone in it shows the link as it will go. Its
  // row is written only inside the send press (`before`), once, however many times the send is pressed.
  const [token, setToken] = useState<string | null>(null)
  const made = useRef(false)

  const set = sendSet(shots)
  const ids = set.map((s) => s.id)
  const words = typed ?? sendWords({ jobLabel, shots: set })
  const blank = !words.trim()
  const press = sendPress({ ready: set.length, busy, held: site !== 'open' || !userId || blank })
  const email = sendEmailSet({ jobLabel, shots: set, kept: opened?.kept ?? [] })

  if (!sendShown({ role, site }) || set.length === 0) return null

  async function open() {
    if (press.dead) return
    setBusy(true)
    setWhy(null)
    setDone(null)
    try {
      let contact = opened?.contact ?? null
      let boxes = opened?.boxes ?? null
      if (!contact) {
        const customerId = await io.customer(jobId)
        if (!customerId) {
          setWhy(JOB_PHOTO_SEND_WORDS.noCustomer)
          return
        }
        // Unread, the from line keeps the words that name no box, as the reply box has it.
        ;[contact, boxes] = await Promise.all([io.contact(customerId), io.boxes().catch(() => null)])
      }
      // Read at every press. The function reads each picture again as the email goes, wherever the sweep has it by then.
      const kept = await io.kept(ids)
      setToken((t) => t ?? linkToken(linkIo.randomBytes(JOB_PHOTO_LINK_BYTES)))
      setOpened({ contact, boxes, kept })
      setSending(
        sendOpensOn({
          hasNumber: contact.channels.some((ch) => ch.kind === 'phone'),
          hasEmail: contact.channels.some((ch) => ch.kind === 'email'),
          emailReady: sendEmailSet({ jobLabel, shots: set, kept }).files.length,
        }),
      )
    } catch (e) {
      setWhy(formatErrorMessage(e, JOB_PHOTO_SEND_WORDS.notOpened))
    } finally {
      setBusy(false)
    }
  }

  /** Inside the send window's send press, for a text: the link's row, written once. A refusal stops the text. */
  async function before() {
    if (made.current) return
    if (!userId || !token) throw new Error('Sign in again to send the photos.')
    const tokenHash = linkHashHex(await linkIo.sha256(token))
    await linkIo.make(linkRow({ tokenHash, jobId, photoIds: ids, userId }))
    made.current = true
    onMade(set)
  }

  const jobKey = jobBoxJobKey(jobId)

  return (
    <div style={{ display: 'grid', gap: '0.4rem' }} data-job-photos-send={sending ?? (opened ? 'opened' : 'closed')}>
      {opened ? (
        <>
          <p style={small}>
            To <WorkedOutValue>{opened.contact.name}</WorkedOutValue>
          </p>
          <label style={{ display: 'grid', gap: 4 }}>
            <span style={label}>{JOB_PHOTO_SEND_WORDS.wordsLabel}</span>
            <textarea value={words} onChange={(e) => setTyped(e.target.value)} rows={2} style={box} data-job-photos-send-words="" />
          </label>
          {blank ? <p style={held}>{JOB_PHOTO_SEND_WORDS.blank}</p> : null}
        </>
      ) : null}
      {done ? <p style={small}>{done}</p> : null}
      <div style={row}>
        <button type="button" style={press.dead ? dead : S.secondaryBtn} disabled={press.dead} onClick={() => void open()}>
          {press.label}
        </button>
      </div>
      {why ? <p style={held}>{why}</p> : null}
      {opened && sending && token ? (
        <SendWindow
          contact={opened.contact}
          kind={sending}
          body={words.trim()}
          jobKey={jobKey}
          company={replyCompany(jobKey, SENDS_FROM_BOXES ? { settings: opened.boxes, kind: opened.contact.kind, wroteTo: null } : null)}
          io={replyIo}
          // A text carries the link, so the photos are on the window as files only for an email.
          files={sending === 'email' ? email.files : []}
          audience={audienceOf(opened.contact.kind)}
          textLinks={{ lines: [sendTextLink(linkHandUrl(linkIo.origin(), token), set.length)], note: sendTextNote(set.length), before }}
          holds={{ email: { left: sendEmailHeldWords(email), stop: sendEmailStop(email) } }}
          onKind={setSending}
          onClose={() => setSending(null)}
          onSent={(kind, more) => {
            setSending(null)
            setDone([sendDoneWords(kind, opened.contact.name, kind === 'text' ? set.length : email.files.length), more].filter(Boolean).join(' '))
          }}
        />
      ) : null}
    </div>
  )
}

export default JobPhotosSendPress
